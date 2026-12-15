// Claves que se calculan (HMAC) a partir de un secreto que ya vive en la base: no hay que guardarlas aparte
// y quien organiza puede volver a verlas cuando quiera.
import { createHmac, timingSafeEqual } from 'node:crypto';

const derive = (secret: string, what: string, length: number) =>
  createHmac('sha256', secret).update(what).digest('base64url').slice(0, length);

const same = (a: unknown, b: string): boolean => {
  if (typeof a !== 'string') return false;
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Código de la liga personal de un roomie: /v/<cobro>#i=<participante>.<código> */
export const inviteCode = (adminToken: string, participantId: string) => derive(adminToken, `invite:${participantId}`, 22);
export const isInviteCode = (adminToken: string, participantId: string, code: unknown) => same(code, inviteCode(adminToken, participantId));

/** Clave del QR de una mesa: /mesa/<slug>/<mesa>?k=<clave> */
export const tableKey = (tableSecret: string, table: string) => derive(tableSecret, `mesa:${table}`, 12);
export const isTableKey = (tableSecret: string, table: string, key: unknown) => same(key, tableKey(tableSecret, table));
