import type { Metadata } from 'next';
import Link from 'next/link';
import Icon from '@/components/Icon';

const URL = 'https://quackpay.vercel.app/restaurantes';
const VIDEO = '/videos/quackpay-restaurantes.mp4';
const POSTER = '/videos/quackpay-restaurantes.jpg';

export const metadata: Metadata = {
  title: 'QuackPay para restaurantes · cobra cada mesa con CoDi',
  description: 'Un QR fijo por mesa: cada comensal marca lo suyo y paga con CoDi desde su banco. Sin terminal, sin comisión por transacción y el dinero directo a tu CLABE. Video de 1 minuto.',
  alternates: { canonical: URL },
  openGraph: {
    type: 'video.other',
    url: URL,
    title: 'QuackPay para restaurantes · cobra cada mesa con CoDi',
    description: 'Mira en 1 minuto cómo una mesa se divide y se paga sola con CoDi.',
    images: [{ url: POSTER, width: 1280, height: 720, alt: 'QuackPay para restaurantes' }],
    videos: [{ url: VIDEO, type: 'video/mp4', width: 1280, height: 720 }],
  },
  twitter: { card: 'summary_large_image', images: [POSTER] },
};

const STEPS = [
  { t: 'Una sola vez', d: 'Creas la cuenta del restaurante, la verificas pagando $0.01 por QR desde tu banco, guardas tu CLABE e imprimes un QR por mesa.' },
  { t: 'Piden la cuenta', d: 'El mesero toma foto del ticket (impreso o comanda escrita a mano) o pega la lista, y abre la mesa.' },
  { t: 'Escanean y pagan', d: 'Cada comensal escanea el QR de su mesa, toca lo que comió, elige su propina y paga con CoDi desde su banco.' },
  { t: 'Todo en vivo', d: 'En el panel ves qué mesa ya pagó, cuánto falta y lo cobrado hoy. Lo pagado en efectivo o tarjeta se marca «por fuera».' },
];

export default function Restaurantes() {
  return (
    <main className="manual">
      <section className="hero-band">
        <h1 style={{ fontSize: '1.9rem', margin: '4px 0 6px' }}>QuackPay para restaurantes</h1>
        <p style={{ margin: '0 auto', maxWidth: 380 }}>Cobra cada mesa con CoDi. Sin terminal y sin comisión por transacción: el dinero llega directo a tu CLABE.</p>
      </section>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <video controls playsInline preload="metadata" poster={POSTER} style={{ width: '100%', display: 'block', aspectRatio: '16 / 9', background: '#141E46' }}>
          <source src={VIDEO} type="video/mp4" />
          Tu navegador no reproduce video. <a href={VIDEO}>Descárgalo aquí</a>.
        </video>
      </div>
      <p className="small muted center" style={{ marginTop: 8 }}>Así funciona en una mesa real, paso a paso (1 minuto, con audio).</p>

      <p className="section-title">Cómo funciona</p>
      <ol className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {STEPS.map((s, i) => (
          <li key={s.t} className="card" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span className="ico-chip" aria-hidden="true" style={{ fontWeight: 800 }}>{i + 1}</span>
            <span><b>{s.t}</b><br /><span className="small muted">{s.d}</span></span>
          </li>
        ))}
      </ol>

      <div className="stack" style={{ marginTop: 20 }}>
        <Link className="btn" href="/anfitrion?tipo=restaurante">Crear la cuenta de mi restaurante <Icon name="arrow" /></Link>
        <Link className="btn secondary" href="/manual#restaurante">Ver el manual para restaurantes</Link>
        <Link className="btn ghost" href="/videos" style={{ margin: "0 auto" }}><Icon name="play" size={16} /> Ver todos los videos</Link>
        <a className="btn ghost" href={VIDEO} download="QuackPay para restaurantes.mp4" style={{ margin: '0 auto' }}><Icon name="share" size={16} /> Descargar el video</a>
      </div>
      <p className="small muted center" style={{ marginTop: 16 }}>¿Quieres probarlo en tu restaurante? Escríbenos a <a href="mailto:nousars.group@gmail.com">nousars.group@gmail.com</a></p>
    </main>
  );
}
