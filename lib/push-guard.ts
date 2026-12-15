import 'server-only';
import { db } from './supabase-server';
import { HttpError } from './http';
import { DAY, enforce } from './rate-limit';

const MAX_PHONES = 3;

/**
 * Un cobro push le suena a alguien en su banco: una persona de la mesa no puede mandarlos a muchos celulares distintos.
 * Se cuentan los números a los que ESTA persona ya mandó cobros (su parte o la de alguien más). El QR no tiene este límite.
 */
export async function enforcePushTarget(payerId: string, phone: string) {
  await enforce([{ key: `charge:payer-day:${payerId}`, max: 12, windowSec: DAY }], 'Ya se enviaron muchos cobros hoy. Paga con el QR.');
  const { data, error } = await db().from('charges').select('phone_last4')
    .or(`and(participant_id.eq.${payerId},covered_by.is.null),covered_by.eq.${payerId}`).not('phone_last4', 'is', null).limit(200);
  if (error) throw error;
  const used = new Set((data ?? []).map((c) => c.phone_last4 as string));
  if (used.size >= MAX_PHONES && !used.has(phone.slice(-4))) {
    throw new HttpError(429, `Ya intentaste con ${MAX_PHONES} celulares distintos. Usa uno de esos o paga con el QR.`);
  }
}
