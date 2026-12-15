import 'server-only';
import { createHash } from 'node:crypto';
import { db } from './supabase-server';
import { HttpError } from './http';
import { clientIp } from './client-ip';

/** IP del cliente (ver lib/client-ip.ts). Se guarda con hash, nunca en claro. */
export function clientIpHash(req: Request): string {
  const raw = clientIp(req.headers, { vercel: Boolean(process.env.VERCEL), trustedHops: Number(process.env.TRUSTED_PROXY_HOPS ?? 1) });
  return createHash('sha256').update(`quackpay:${raw}`).digest('base64url').slice(0, 22);
}

export interface Rule { key: string; max: number; windowSec: number }

/**
 * Cuenta un intento en cada regla (de forma atómica en SQL) y corta con 429 si alguna se pasa.
 * Se cuentan todas las reglas aunque una ya se haya pasado, para que el atacante no "ahorre" intentos.
 */
export async function enforce(rules: Rule[], message = 'Demasiados intentos. Espera unos minutos e intenta de nuevo.') {
  let ok = true;
  for (const r of rules) {
    const { data, error } = await db().rpc('hit_rate_limit', { p_key: r.key, p_limit: r.max, p_window_seconds: r.windowSec });
    if (error) throw error;
    if (data === false) ok = false;
  }
  if (!ok) throw new HttpError(429, message);
}

export const MIN = 60;
export const HOUR = 3600;
export const DAY = 86400;
