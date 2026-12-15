import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';

const URL = 'https://quackpay.vercel.app/videos';

type Video = { id: string; modo: string; titulo: string; desc: string; file: string; href: string; cta: string };

const VIDEOS: Video[] = [
  { id: 'promo', modo: 'Qué es', titulo: 'QuackPay en 47 segundos', desc: 'Divide la cuenta y cada quien paga su parte con CoDi desde su banco. Sin comisiones y sin hacerse pato.', file: 'promo', href: '/nueva', cta: 'Dividir una cuenta' },
  { id: 'roomies', modo: 'Modo Roomies', titulo: 'El roomie', desc: 'Renta, luz, internet o el súper: cada roomie paga su parte directo a quien cobra.', file: 'roomies', href: '/nueva', cta: 'Dividir entre roomies' },
  { id: 'anfitrion', modo: 'Modo Anfitrión', titulo: 'La cena', desc: 'Tú pagas la cuenta como quieras y tus amigos te pagan su parte con CoDi, directo a tu CLABE.', file: 'anfitrion', href: '/anfitrion', cta: 'Crear mi cuenta de anfitrión' },
  { id: 'siempre-paga', modo: 'Modo Anfitrión', titulo: 'El que siempre paga', desc: 'Si siempre terminas poniendo de más, QuackPay le cobra a cada quien lo suyo.', file: 'siempre-paga', href: '/anfitrion', cta: 'Crear mi cuenta de anfitrión' },
  { id: 'restaurante', modo: 'Modo Restaurante', titulo: 'Cobra cada mesa con CoDi', desc: 'Un QR por mesa: cada comensal marca lo suyo y paga desde su banco. Sin terminal y sin comisión por transacción.', file: 'restaurantes', href: '/restaurantes', cta: 'Ver QuackPay para restaurantes' },
];

export const metadata: Metadata = {
  title: 'Videos de QuackPay · Roomies, Anfitrión y Restaurante',
  description: 'Mira cómo funciona QuackPay en cada modo: roomies, anfitrión y restaurante. Divide la cuenta y paga con CoDi, sin comisiones.',
  alternates: { canonical: URL },
  openGraph: {
    type: 'website',
    url: URL,
    title: 'Videos de QuackPay · Roomies, Anfitrión y Restaurante',
    description: 'Divide la cuenta y paga con CoDi. Mira cómo funciona cada modo.',
    images: [{ url: '/videos/quackpay-promo.jpg', width: 1280, height: 720, alt: 'QuackPay' }],
  },
  twitter: { card: 'summary_large_image', images: ['/videos/quackpay-promo.jpg'] },
};

export default function Videos() {
  return (
    <main className="manual">
      <section className="hero-band">
        <h1 style={{ fontSize: '1.9rem', margin: '4px 0 6px' }}>Videos de QuackPay</h1>
        <p style={{ margin: '0 auto', maxWidth: 380 }}>Cómo funciona cada modo: roomies, anfitrión y restaurante. ¡No te hagas pato!</p>
      </section>

      <nav className="center small" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', margin: '4px 0 8px' }}>
        <a href="#roomies">Roomies</a>
        <a href="#anfitrion">Anfitrión</a>
        <a href="#restaurante">Restaurante</a>
      </nav>

      {VIDEOS.map((v) => {
        const src = `/videos/quackpay-${v.file}.mp4`;
        const poster = `/videos/quackpay-${v.file}.jpg`;
        return (
          <section key={v.id} id={v.id} style={{ marginTop: 20, scrollMarginTop: 16 }}>
            <p className="section-title" style={{ marginBottom: 4 }}>{v.modo}</p>
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <video controls playsInline preload="none" poster={poster} style={{ width: '100%', display: 'block', aspectRatio: '16 / 9', background: '#141E46' }}>
                <source src={src} type="video/mp4" />
                Tu navegador no reproduce video. <a href={src}>Descárgalo aquí</a>.
              </video>
              <div style={{ padding: '12px 14px' }}>
                <b>{v.titulo}</b>
                <p className="small muted" style={{ margin: '4px 0 10px' }}>{v.desc}</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link className="btn secondary" href={v.href} style={{ flex: '1 1 auto' }}>{v.cta}</Link>
                  <a className="btn ghost" href={src} download={`QuackPay - ${v.titulo}.mp4`}><Icon name="share" size={16} /> Descargar</a>
                </div>
              </div>
            </div>
          </section>
        );
      })}

      <p className="small muted center" style={{ marginTop: 20 }}>¿Dudas? Escríbenos a <a href="mailto:nousars.group@gmail.com">nousars.group@gmail.com</a></p>
    </main>
  );
}
