import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'QuackPay · Para el jurado del Hackatón México',
  description: 'Cómo probar QuackPay: un cobro CoDi real en 2 minutos, credenciales de prueba, video de demostración y componentes usados.',
  alternates: { canonical: 'https://quackpay.vercel.app/jurado' },
};

// Se llenan antes del cierre de entregas.
const DEMO_VIDEO = '';
const TEST_LOGIN: { user: string; pass: string } | null = null;

const card = { marginTop: 12 } as const;

export default function Jurado() {
  return (
    <main className="manual">
      <section className="hero-band">
        <h1 style={{ fontSize: '1.8rem', margin: '4px 0 6px' }}>QuackPay para el jurado</h1>
        <p style={{ margin: '0 auto', maxWidth: 420 }}>Divide la cuenta y paga con CoDi. Todo lo necesario para probarlo, en una página.</p>
      </section>

      <p className="section-title">Enlaces</p>
      <div className="card stack" style={card}>
        <span><b>Demo pública:</b> <a href="https://quackpay.vercel.app">quackpay.vercel.app</a></span>
        <span><b>Video de demostración (cobro CoDi de principio a fin):</b> {DEMO_VIDEO ? <a href={DEMO_VIDEO}>ver video</a> : <span className="muted">se publica antes del cierre</span>}</span>
        <span><b>Videos de cada modo:</b> <Link href="/videos">/videos</Link> · <b>Restaurantes:</b> <Link href="/restaurantes">/restaurantes</Link></span>
        <span><b>Código:</b> <a href="https://github.com/yazminperesnunez/quackpay">github.com/yazminperesnunez/quackpay</a> (público)</span>
        <span><b>Manual:</b> <Link href="/manual">/manual</Link></span>
      </div>

      <p className="section-title">Cómo probarlo</p>
      <p className="small muted">Necesitas un celular con CoDi activo en la app de tu banco (sección CoDi o Cobros digitales).</p>

      <div className="card" style={card}>
        <b>A) Un cobro CoDi real en 2 minutos (sin credenciales)</b>
        <ol className="small" style={{ paddingLeft: 20, margin: '8px 0 0' }}>
          <li>Abre <Link href="/anfitrion">quackpay.vercel.app/anfitrion</Link> y crea una cuenta de <b>Persona</b> con tu celular y un PIN de 6 dígitos.</li>
          <li>Toca <b>«Confirmar mi celular»</b>. QuackPay crea con el API de pey un Mensaje de Cobro CoDi de $0.01 y te llega a la app de tu banco.</li>
          <li>Apruébalo. Sin recargar, la app detecta el pago (webhook de pey) y marca tu celular como verificado.</li>
        </ol>
      </div>

      <div className="card" style={card}>
        <b>B) Dividir y cobrar una cuenta completa</b>
        <ol className="small" style={{ paddingLeft: 20, margin: '8px 0 0' }}>
          <li>Entra en <Link href="/anfitrion">/anfitrion</Link> con la cuenta de prueba (ya puede recibir pagos):{' '}
            {TEST_LOGIN ? <><br />usuario <code>{TEST_LOGIN.user}</code> · contraseña <code>{TEST_LOGIN.pass}</code></> : <span className="muted">se publica antes del cierre</span>}</li>
          <li>Toca <b>«Dividir una cuenta»</b> y usa «Usar ticket de ejemplo», toma foto a un ticket (impreso o escrito a mano) o «Pegar lista».</li>
          <li>Comparte el QR o la liga. Desde otro celular abre la cuenta, toca lo que consumiste y <b>«Pagar con CoDi»</b> (push a tu celular o QR).</li>
          <li>Aprueba el cobro en tu banco: la barra se llena sola, llega el aviso «te pagó» y se genera el comprobante con clave de rastreo (verificable en el CEP de Banxico).</li>
        </ol>
      </div>

      <div className="card" style={card}>
        <b>C) Modo restaurante</b>
        <ol className="small" style={{ paddingLeft: 20, margin: '8px 0 0' }}>
          <li>Cómo funciona en 1 minuto: <Link href="/restaurantes">/restaurantes</Link>.</li>
          <li>Con la cuenta de prueba, en «Mesas y QR fijos» se imprime el QR fijo de cada mesa. Cada comensal lo escanea, marca lo suyo, elige propina y paga con CoDi directo a la CLABE del restaurante; el panel muestra la mesa en tiempo real y se cierra sola.</li>
        </ol>
      </div>

      <p className="section-title">Componentes previos y de terceros</p>
      <div className="card small" style={card}>
        Todo QuackPay se construyó durante el hackatón (repositorio creado el 14 de noviembre de 2026); no hay código ni producto previo propio.
        Usamos Next.js y React, Supabase (base de datos y tiempo real), Vercel (hosting y tareas programadas), Tesseract.js (lectura de tickets en el celular),
        Google Gemini (lectura de comandas escritas a mano), Three.js (pato animado) y el cliente/verificador de webhooks de pey adaptado de
        {' '}<a href="https://github.com/danterobles/pey-skill-codi">pey-skill-codi</a> de Dante Robles (MIT). CoDi® es marca de Banco de México.
      </div>

      <p className="section-title">Integrantes</p>
      <div className="card small" style={card}>Equipo NOUSARS GROUP: Yazmin Nuñez Peres (representante) y Gloria Gabriela Banda.</div>

      <p className="small muted center" style={{ marginTop: 16 }}>Contacto: <a href="mailto:nousars.group@gmail.com">nousars.group@gmail.com</a></p>
    </main>
  );
}
