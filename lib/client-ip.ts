/**
 * IP real de quien llama. Solo se usan encabezados que el cliente NO puede falsificar:
 *  - En Vercel: x-vercel-forwarded-for / x-real-ip, que escribe su red (y sobrescribe lo que mande el cliente).
 *  - Fuera de Vercel: x-forwarded-for contando desde la DERECHA. Cada proxy agrega al final la IP que vio, así que lo
 *    de la izquierda lo pudo inventar el cliente. TRUSTED_PROXY_HOPS = cuántos proxies propios hay enfrente (1 por defecto).
 */
export function clientIp(headers: Pick<Headers, 'get'>, opts: { vercel: boolean; trustedHops?: number }): string {
  const list = (name: string) => (headers.get(name) ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (opts.vercel) {
    return list('x-vercel-forwarded-for')[0] ?? list('x-real-ip')[0] ?? list('x-forwarded-for')[0] ?? 'desconocida';
  }
  const hops = Math.max(1, Math.floor(opts.trustedHops ?? 1) || 1);
  const xff = list('x-forwarded-for');
  return xff[Math.max(0, xff.length - hops)] ?? 'desconocida';
}
