import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp } from '@/lib/csp';

/** Pone la CSP con un nonce nuevo en cada página. Next lee el nonce del encabezado y lo copia a sus scripts. */
export function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, process.env.NODE_ENV !== 'production');
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

// Páginas solamente: la API y los archivos estáticos llevan la CSP fija de next.config.ts.
export const config = { matcher: ['/((?!api/|_next/|vendor/|.*\\.[a-zA-Z0-9]+$).*)'] };
