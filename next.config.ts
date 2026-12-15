import type { NextConfig } from 'next';
import { buildCsp } from './lib/csp';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // La cámara se usa para la foto del ticket (input type=file con capture); nada de micrófono ni ubicación.
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // La dirección vieja (vaquita-codi) manda a la nueva (quackpay). Las rutas /api se quedan donde están:
  // el webhook de pey sigue llegando sin redirecciones.
  async redirects() {
    return [{
      source: '/:path((?!api/).*)',
      has: [{ type: 'host', value: 'vaquita-codi.vercel.app' }],
      destination: 'https://quackpay.vercel.app/:path',
      permanent: true,
    }];
  },
  async headers() {
    // La CSP de las páginas la pone middleware.ts (lleva un nonce por visita); aquí, la de la API y las librerías.
    const fixedCsp = [{ key: 'Content-Security-Policy', value: buildCsp(null) }];
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/api/:path*', headers: fixedCsp },
      { source: '/vendor/:path*', headers: [...fixedCsp, { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
};

export default nextConfig;
