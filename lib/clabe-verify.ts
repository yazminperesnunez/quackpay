import 'server-only';
import { db } from './supabase-server';
import { env } from './env';
import { HttpError } from './http';
import { numRef } from './ids';
import { pey } from './pey';
import { HOUR, enforce } from './rate-limit';
import { clabeLast4, isValidClabe } from './clabe';
import { clabeHash, type Host } from './hosts';
import { platformAccount, VERIFY_AMOUNT_CENTS } from './phone-verify';
import type { Transaction } from './pey/types';

/**
 * Verificación de restaurantes con "la prueba del centavo": les mostramos un QR CoDi de $0.01 y lo pagan con la app
 * de su banco. pey nos dice desde qué CLABE se pagó; si es la misma que van a registrar, demostraron que la cuenta es
 * suya (más fuerte que verificar un celular, que en un restaurante muchas veces es del encargado).
 * El centavo cae en la cuenta principal de la plataforma.
 */
const QR_EXPIRATION_SEC = 900;

export interface ClabeVerifyStart { verificationId: string; demo: boolean; clabeLast4: string; qrImage: string | null; qrString: string }
export type ClabeVerifyState =
  | { status: 'verified'; clabeLast4: string; matched: boolean }
  | { status: 'mismatch'; clabeLast4: string; paidLast4: string | null }
  | { status: 'unreadable'; clabeLast4: string } // se pagó, pero el banco no dijo desde qué CLABE
  | { status: 'pending' };

export async function startClabeVerification(host: Host, rawClabe: string): Promise<ClabeVerifyStart> {
  if (host.kind !== 'restaurant') throw new HttpError(400, 'Esta verificación es para restaurantes.');
  const clabe = String(rawClabe ?? '').replace(/\D/g, '');
  if (!isValidClabe(clabe)) throw new HttpError(400, 'La CLABE no es válida. Revisa los 18 dígitos.');
  await enforce([{ key: `verify-clabe:host:${host.id}`, max: 6, windowSec: HOUR }],
    'Ya generaste varios QR de verificación. Espera un rato e intenta de nuevo.');

  await db().from('clabe_verifications').update({ status: 'failed' }).eq('host_id', host.id).eq('status', 'pending');
  const { data: ver, error } = await db().from('clabe_verifications')
    .insert({ host_id: host.id, clabe_hash: clabeHash(clabe), clabe_last4: clabeLast4(clabe) }).select('id').single();
  if (error) throw error;

  if (env.demoMode) return { verificationId: ver.id, demo: true, clabeLast4: clabeLast4(clabe), qrImage: null, qrString: `DEMO-QUACKPAY-VERIFICA-${ver.id}` };

  const bankAccountId = await platformAccount();
  if (!bankAccountId) throw new HttpError(503, 'La verificación con CoDi no está disponible en este momento.');
  const r = await pey().createQr({
    amount: VERIFY_AMOUNT_CENTS / 100, concept: 'QuackPay verificar cuenta', numRef: numRef(), bankAccountId,
    expiration: QR_EXPIRATION_SEC, generateImage: true,
    metadata: { kind: 'clabe_verify', verificationId: ver.id, hostId: host.id },
  });
  await db().from('clabe_verifications').update({ pey_id: r.id }).eq('id', ver.id);
  return { verificationId: ver.id, demo: false, clabeLast4: clabeLast4(clabe), qrImage: r.qrImage, qrString: r.qrString };
}

/** Compara la CLABE desde la que se pagó con la que se quiere registrar y marca el resultado (idempotente). */
async function settle(verificationId: string, payerClabe: string | undefined): Promise<boolean> {
  const { data: ver } = await db().from('clabe_verifications').select('id, host_id, clabe_hash, clabe_last4, status').eq('id', verificationId).maybeSingle();
  if (!ver || ver.status !== 'pending') return false;
  const payer = (payerClabe ?? '').replace(/\D/g, '');
  // Sin la CLABE de quien paga no hay nada que comprobar: NO se verifica (null → 'failed').
  // pey la incluye en todos los pagos CoDi que hemos recibido; esto es por si algún día no llega.
  const match: boolean | null = payer.length === 18 ? clabeHash(payer) === ver.clabe_hash : null;
  const { data, error } = await db().rpc('confirm_clabe_verification', { p_id: ver.id, p_match: match, p_paid_last4: match === null ? null : payer.slice(-4) });
  if (error) throw error;
  await db().from('host_events').insert({
    host_id: ver.host_id, kind: data === true ? 'clabe_verified' : match === null ? 'clabe_verify_unreadable' : 'clabe_verify_mismatch',
    detail: data === true || match === null ? `···${ver.clabe_last4}` : `pagó desde ···${payer.slice(-4)}`,
  });
  return data === true;
}

/** Webhook (o consulta manual): transacción PAID con metadata kind=clabe_verify. */
export async function applyClabeVerificationTx(tx: Transaction, meta: Record<string, string>): Promise<boolean> {
  if (tx.status !== 'PAID' || Math.round((tx.amount ?? 0) * 100) < VERIFY_AMOUNT_CENTS || !meta.verificationId) return false;
  return settle(meta.verificationId, tx.metadata?.clabe);
}

async function latest(host: Host) {
  const { data } = await db().from('clabe_verifications').select('id, pey_id, status, clabe_last4, paid_last4')
    .eq('host_id', host.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data;
}

function stateOf(v: { status: string; clabe_last4: string; paid_last4: string | null } | null, host: Host): ClabeVerifyState {
  if (v?.status === 'verified') return { status: 'verified', clabeLast4: v.clabe_last4, matched: Boolean(host.verified_clabe_hash) };
  if (v?.status === 'mismatch') return { status: 'mismatch', clabeLast4: v.clabe_last4, paidLast4: v.paid_last4 };
  if (v?.status === 'failed') return { status: 'unreadable', clabeLast4: v.clabe_last4 };
  return { status: 'pending' };
}

/** Respaldo del webhook: la pantalla consulta cada pocos segundos. */
export async function checkClabeVerification(host: Host): Promise<ClabeVerifyState> {
  const v = await latest(host);
  if (!v) return { status: 'pending' };
  if (v.status === 'pending' && v.pey_id) {
    for await (const tx of pey().paginate(`/transaction/codi/qr/${encodeURIComponent(v.pey_id)}`)) {
      if (tx.status === 'PAID') { await applyClabeVerificationTx(tx, { verificationId: v.id }); break; }
    }
  }
  const { data: fresh } = await db().from('hosts').select('verified_clabe_hash').eq('id', host.id).single();
  return stateOf(await latest(host), { ...host, verified_clabe_hash: fresh?.verified_clabe_hash ?? null });
}

/** Modo demo: simula que el centavo se pagó desde la misma CLABE. */
export async function simulateClabeVerification(host: Host): Promise<ClabeVerifyState> {
  if (!env.demoMode) throw new HttpError(403, 'Solo en modo demo.');
  const v = await latest(host);
  if (!v || v.status !== 'pending') throw new HttpError(404, 'No hay verificación pendiente.');
  await db().rpc('confirm_clabe_verification', { p_id: v.id, p_match: true, p_paid_last4: v.clabe_last4 });
  return { status: 'verified', clabeLast4: v.clabe_last4, matched: true };
}
