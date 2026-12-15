import { db } from '@/lib/supabase-server';
import { handle, HttpError, json, readJson } from '@/lib/http';
import { getBill, isUuid } from '@/lib/bills';
import { requireAdmin, requireParticipant } from '@/lib/participant-auth';
import { MIN, clientIpHash, enforce } from '@/lib/rate-limit';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

const CLAIM_ERRORS: Array<[string, number, string]> = [
  ['NOT_SELECTING', 409, 'La cuenta ya se cerró.'],
  ['ALREADY_LOCKED', 409, 'Ya congelaste tu parte: ya no puedes cambiar tus platillos.'],
  ['ITEM_NOT_FOUND', 404, 'Ese platillo no está en la cuenta.'],
  ['PARTICIPANT_NOT_FOUND', 404, 'No encontramos a esa persona en este cobro.'],
  ['BAD_WEIGHT', 400, 'No puedes marcar más porciones de las que trae el ticket.'],
  ['CLAIM_COMMITTED', 409, 'Alguien ya apartó su parte de este platillo contando contigo. Si lo marcaste por error, pide a quien organiza que te lo quite.'],
];

/**
 * Marca o desmarca un platillo. weight 0 = desmarcar.
 * Las reglas viven en la función SQL set_claim (mismo lock que congelar y cerrar): tope = cantidad del ticket, y no se
 * pueden bajar las porciones con las que otra persona ya congeló su parte.
 * release: quien organiza (x-admin-token) le quita a alguien un platillo marcado por error.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { participantId, itemId, weight, release } = await readJson<{ participantId?: string; itemId?: string; weight?: number; release?: boolean }>(req);

  if (!isUuid(itemId)) throw new HttpError(404, 'No encontramos ese platillo.');
  const bill = await getBill(id);
  if (bill.status !== 'selecting') throw new HttpError(409, 'La cuenta ya se cerró.');
  await enforce([{ key: `claims:ip:${clientIpHash(req)}`, max: 120, windowSec: MIN }], 'Vas muy rápido. Espera un momento.');
  const organizer = release === true;
  if (organizer) await requireAdmin(req, id);
  const participant = await requireParticipant(req, id, participantId, { allowAdmin: organizer });

  const w = organizer ? 0 : Number(weight ?? 1);
  if (!Number.isInteger(w) || w < 0 || w > 20) throw new HttpError(400, 'Cantidad inválida: usa porciones enteras (1, 2, 3…).');

  const { error } = await db().rpc('set_claim', { p_participant_id: participant.id, p_item_id: itemId, p_weight: w, p_release: organizer });
  if (error) {
    const known = CLAIM_ERRORS.find(([code]) => String(error.message ?? '').includes(code));
    if (known) throw new HttpError(known[1], known[2]);
    throw error;
  }
  return json({ ok: true });
});
