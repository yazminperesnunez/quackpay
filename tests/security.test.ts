// Pruebas de las protecciones de la app (lógica pura). Correr con: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_COOKIE, deviceCookie, isValidPin, readCookie, trustedDevice } from '../lib/host-auth.ts';
import { clientIp } from '../lib/client-ip.ts';
import { inviteCode, isInviteCode, isTableKey, tableKey } from '../lib/derived-keys.ts';
import { buildCsp } from '../lib/csp.ts';

test('PIN: rechaza patrones predecibles y acepta los demás', () => {
  for (const bad of ['112233', '121212', '123123', '111222', '123321', '987654', '246802', '100000', '567890']) assert.equal(isValidPin(bad), false, bad);
  for (const ok of ['739204', '581937', '120689', '402817']) assert.equal(isValidPin(ok), true, ok);
});

test('IP del cliente: lo que el cliente escribe en x-forwarded-for no cuenta', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  assert.equal(clientIp(h({ 'x-vercel-forwarded-for': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' }), { vercel: true }), '9.9.9.9');
  assert.equal(clientIp(h({ 'x-forwarded-for': '9.9.9.9' }), { vercel: true }), '9.9.9.9');
  // Fuera de Vercel: el proxy agrega la IP real al final; los encabezados de Vercel los pudo inventar cualquiera.
  assert.equal(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9', 'x-vercel-forwarded-for': '2.2.2.2' }), { vercel: false }), '9.9.9.9');
  assert.equal(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9, 10.0.0.1' }), { vercel: false, trustedHops: 2 }), '9.9.9.9');
  assert.equal(clientIp(h({}), { vercel: false }), 'desconocida');
});

test('ligas personales y claves de mesa: cada una sirve solo para lo suyo', () => {
  const code = inviteCode('token-admin', 'ana');
  assert.equal(isInviteCode('token-admin', 'ana', code), true);
  assert.equal(isInviteCode('token-admin', 'beto', code), false);
  assert.equal(isInviteCode('otro-admin', 'ana', code), false);
  assert.equal(isInviteCode('token-admin', 'ana', undefined), false);
  const k = tableKey('secreto', '4');
  assert.equal(isTableKey('secreto', '4', k), true);
  assert.equal(isTableKey('secreto', '5', k), false);
  assert.equal(isTableKey('secreto', '4', [k]), false);
});

test('celular conocido: la cookie vale solo para esa cuenta y muere al cambiar el PIN', () => {
  const host = { id: 'h1', pin_hash: 'hash-a', password_hash: null };
  const value = readCookie(deviceCookie(host, true).split(';')[0], DEVICE_COOKIE);
  assert.ok(trustedDevice(value, host));
  assert.equal(trustedDevice(value, { ...host, id: 'h2' }), null);
  assert.equal(trustedDevice(value, { ...host, pin_hash: 'hash-b' }), null);
  assert.equal(trustedDevice('h1.inventado.firma', host), null);
  assert.equal(trustedDevice(null, host), null);
});

test('CSP: sin scripts en línea ni dominios externos', () => {
  const script = buildCsp('abc').split('; ').find((d) => d.startsWith('script-src'))!;
  assert.match(script, /'nonce-abc'/);
  assert.doesNotMatch(buildCsp('abc'), /https?:/);
  assert.doesNotMatch(script, /'unsafe-inline'|'unsafe-eval'/);
});
