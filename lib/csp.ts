/**
 * Política de contenido (CSP). Sin CDN externos y sin scripts en línea: solo corren los nuestros, marcados con un
 * nonce distinto en cada visita (lo pone middleware.ts y Next lo copia a sus <script>).
 */
export function buildCsp(nonce: string | null, dev = false): string {
  return [
    "default-src 'self'",
    // 'wasm-unsafe-eval': el lector de tickets usa WebAssembly. 'unsafe-eval' solo lo necesita Next en desarrollo.
    `script-src 'self'${nonce ? ` 'nonce-${nonce}'` : ''} 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ''}`,
    "worker-src 'self'",
    "connect-src 'self' data:",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'", // React escribe atributos style=""
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
