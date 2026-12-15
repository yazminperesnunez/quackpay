// Credenciales del anfitrión: celular + PIN de 6 dígitos (hash scrypt) y sesión con token aleatorio
// guardado solo como hash. Sin dependencias: node:crypto.
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const HOST_COOKIE = 'quackpay_host';
export const SESSION_DAYS = 30; // también vence del lado del servidor (host_sessions.expires_at)
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export const isValidPhone = (s: string) => /^[0-9]{10}$/.test(s);

/** PIN nuevo: 6 dígitos que no sigan un patrón (111111, 123456, 246802, 112233, 121212, 123123, 111222, 123321…). */
export function isValidPin(s: string): boolean {
  if (!/^[0-9]{6}$/.test(s)) return false;
  const d = [...s].map(Number);
  const step = (d[1] - d[0] + 10) % 10;
  if (d.every((x, i) => i === 0 || (x - d[i - 1] + 10) % 10 === step)) return false; // mismo salto: iguales, escaleras
  if (/^(\d\d)\1\1$/.test(s) || /^(\d{3})\1$/.test(s)) return false;              // 121212, 123123
  if (/^(\d)\1(\d)\2(\d)\3$/.test(s) || /^(\d)\1\1(\d)\2\2$/.test(s)) return false; // 112233, 111222
  if (s === [...s].reverse().join('')) return false;                                // 123321
  return new Set(d).size > 2;                                                       // 100000, 112112
}

/** Hash fijo para comparar aunque el celular no exista (mismo tiempo de respuesta: no revela cuentas). */
export const DUMMY_PIN_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  const [alg, saltB64, hashB64] = stored.split('$');
  if (alg !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const got = scryptSync(pin, Buffer.from(saltB64, 'base64url'), expected.length, { N: 16384, r: 8, p: 1 });
  return got.length === expected.length && timingSafeEqual(got, expected);
}

export const newSessionToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');

/** Lee la cookie de sesión del header Cookie. */
export function readCookie(header: string | null, name = HOST_COOKIE): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean): string {
  return `${HOST_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

export const clearSessionCookie = (secure: boolean) => `${HOST_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;

// ───────── Celulares conocidos ─────────
// Al entrar se deja una cookie firmada que dice "este celular ya entró a esta cuenta". No da acceso (sigue pidiendo el PIN o
// la contraseña): solo evita que los intentos fallidos de un extraño bloqueen a su dueño.
// La firma usa el hash del PIN/contraseña como llave: al cambiarlos, las cookies viejas dejan de valer.
export const DEVICE_COOKIE = 'quackpay_device';
const DEVICE_DAYS = 180;
interface DeviceHost { id: string; pin_hash: string; password_hash: string | null }
const signDevice = (h: DeviceHost, nonce: string) =>
  createHmac('sha256', `device:${h.pin_hash}:${h.password_hash ?? ''}`).update(`${h.id}.${nonce}`).digest('base64url');

export function deviceCookie(h: DeviceHost, secure: boolean): string {
  const nonce = randomBytes(12).toString('base64url');
  return `${DEVICE_COOKIE}=${h.id}.${nonce}.${signDevice(h, nonce)}; Path=/api/host; HttpOnly; SameSite=Lax; Max-Age=${DEVICE_DAYS * 86400}${secure ? '; Secure' : ''}`;
}

/** Identificador del celular si la cookie es válida para esa cuenta; si no, null. */
export function trustedDevice(value: string | null, h: DeviceHost): string | null {
  const [hostId, nonce, sig] = (value ?? '').split('.');
  if (!nonce || !sig || hostId !== h.id) return null;
  const a = Buffer.from(sig); const b = Buffer.from(signDevice(h, nonce));
  return a.length === b.length && timingSafeEqual(a, b) ? nonce : null;
}

// ───────── Restaurantes: usuario + contraseña ─────────
// scrypt con costo alto (N=2^15, r=8): ~100 ms por intento en el servidor, con sal aleatoria por cuenta.
// Formato guardado: scrypt2$N$sal$hash (permite subir el costo después sin romper las cuentas viejas).
const PW_N = 32768;
const PW_OPTS = (N: number) => ({ N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 });

export const normalizeUsername = (s: string) => s.trim().toLowerCase();
// Usuario: nombre corto o un correo (letras, números, . _ - @), de 4 a 60 caracteres.
export const isValidUsername = (s: string) => /^[a-z0-9][a-z0-9._@-]{3,59}$/.test(s);

const COMMON = ['password', 'contrasena', 'contraseña', 'qwerty', '12345678', '123456789', '1234567890', 'restaurante', 'quackpay', 'admin123'];

/** Contraseña fuerte: 10+ caracteres, con letras y números, que no sea común ni contenga el usuario. Devuelve el problema o null. */
export function passwordProblem(pw: string, username = '', name = ''): string | null {
  if (pw.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (pw.length > 128) return 'La contraseña es demasiado larga.';
  if (!/[a-zA-ZÀ-ÿ]/.test(pw) || !/[0-9]/.test(pw)) return 'La contraseña debe tener letras y números.';
  const low = pw.toLowerCase();
  if (COMMON.some((c) => low.includes(c))) return 'Esa contraseña es muy fácil de adivinar. Usa otra.';
  if (username && low.includes(username.toLowerCase())) return 'La contraseña no debe incluir tu usuario.';
  const n = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (n.length >= 4 && low.replace(/[^a-z0-9]/g, '').includes(n)) return 'La contraseña no debe incluir el nombre del restaurante.';
  if (/^(.)\1+$/.test(pw)) return 'Esa contraseña es muy fácil de adivinar. Usa otra.';
  return null;
}

export function hashPassword(pw: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pw.normalize('NFKC'), salt, 32, PW_OPTS(PW_N));
  return `scrypt2$${PW_N}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

/** Hash fijo para comparar aunque el usuario no exista (mismo tiempo de respuesta: no revela cuentas). */
export const DUMMY_PASSWORD_HASH = `scrypt2$${PW_N}$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;

export function verifyPassword(pw: string, stored: string | null | undefined): boolean {
  const [alg, nStr, saltB64, hashB64] = (stored ?? DUMMY_PASSWORD_HASH).split('$');
  const N = Number(nStr);
  if (alg !== 'scrypt2' || !saltB64 || !hashB64 || !Number.isInteger(N) || N < 16384 || N > 1048576) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const got = scryptSync(String(pw).normalize('NFKC'), Buffer.from(saltB64, 'base64url'), expected.length, PW_OPTS(N));
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Valor que nunca coincide con ningún PIN: al pasar a usuario y contraseña, el PIN deja de servir. */
export const DISABLED_PIN = 'disabled';
