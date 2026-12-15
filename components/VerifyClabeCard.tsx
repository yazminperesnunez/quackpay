'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { post } from '@/lib/client';
import Icon from './Icon';
import Duck3D from './Duck3D';
import SaveImageButton from './SaveImageButton';
import HelpTip from './HelpTip';

type State =
  | { status: 'verified'; clabeLast4: string; matched: boolean }
  | { status: 'mismatch'; clabeLast4: string; paidLast4: string | null }
  | { status: 'unreadable'; clabeLast4: string }
  | { status: 'pending' };

/**
 * Restaurantes: "la prueba del centavo". Escriben la CLABE donde quieren recibir, les mostramos un QR CoDi de $0.01 y
 * lo pagan con la app de ese banco. Si el centavo sale de esa misma CLABE, la cuenta es suya. No depende del celular.
 */
export default function VerifyClabeCard({ onVerified, optional }: {
  onVerified: (clabe: string) => void;
  optional?: boolean; // ya recibe pagos: verificar solo se pide para cambiar la CLABE
}) {
  const [step, setStep] = useState<'idle' | 'qr' | 'done'>('idle');
  const [clabe, setClabe] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const last4 = clabe.slice(-4);

  const stop = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };

  const apply = (r: State) => {
    if (r.status === 'verified') {
      stop(); setStep('done'); setTimeout(() => onVerified(clabe), 1800);
    } else if (r.status === 'mismatch') {
      stop(); setStep('idle'); setQr(null);
      setError(`El centavo se pagó desde otra cuenta${r.paidLast4 ? ` (terminada en ${r.paidLast4})` : ''}, no desde la ···${r.clabeLast4}. Págalo desde la app del banco de la cuenta donde quieres recibir, o escribe esa otra CLABE.`);
    } else if (r.status === 'unreadable') {
      stop(); setStep('idle'); setQr(null);
      setError('Recibimos tu centavo, pero tu banco no nos dijo desde qué cuenta salió, así que no pudimos comprobar que es tuya. Intenta otra vez; si vuelve a pasar, escríbenos.');
    }
  };

  const check = async () => {
    try { apply(await post<State>('/api/host/verify-clabe/check', {})); } catch { /* se reintenta en el siguiente ciclo */ }
  };

  useEffect(() => {
    if (step !== 'qr' || demo) return;
    timer.current = setInterval(check, 4000);
    const t = setTimeout(stop, 16 * 60 * 1000); // el QR vence a los 15 min
    return () => { stop(); clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, demo]);

  async function start() {
    setBusy(true); setError(null);
    try {
      const r = await post<{ demo: boolean; qrImage: string | null; qrString: string }>('/api/host/verify-clabe', { clabe });
      const src = r.qrImage ? `data:image/png;base64,${r.qrImage}`
        : await QRCode.toDataURL(r.qrString, { errorCorrectionLevel: 'M', margin: 4, width: 560 });
      setQr(src); setDemo(r.demo); setStep('qr');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  async function simulate() {
    setBusy(true);
    try { apply(await post<State>('/api/host/verify-clabe/simulate', {})); }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="card stack rise" style={optional ? undefined : { border: '2px solid var(--accent)' }}>
      <p className="steps-label" style={{ margin: 0 }}>{optional ? 'Recomendado · Protege tu cuenta' : 'Paso 2 de 3 · Comprueba que la cuenta es tuya'}</p>
      {step === 'done' ? (
        <div className="center stack">
          <Duck3D mood="celebrate" size={150} />
          <h2 style={{ margin: 0 }}>¡Cuenta verificada!</h2>
          <p className="small muted" style={{ margin: 0 }}>
            El centavo salió de la CLABE ···{last4}: la cuenta es del restaurante.
          </p>
        </div>
      ) : step === 'qr' && qr ? (
        <>
          <h2 style={{ margin: 0 }}>Paga $0.01 con la app de tu banco</h2>
          <p className="small muted" style={{ margin: 0 }}>Desde la cuenta terminada en <b>···{last4}</b>: abre la app de ese banco → <b>CoDi</b> o <b>Pagar con QR</b> → escanea.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR CoDi de un centavo para verificar la cuenta" width={260} height={260} style={{ margin: '0 auto', borderRadius: 16, background: '#fff' }} />
          <SaveImageButton src={qr} filename="QuackPay-verificar-cuenta.png" label="Guardar imagen (si estás en el mismo celular)" className="btn ghost small" style={{ margin: '0 auto' }} />
          <ol className="timeline" aria-label="Estado de la verificación">
            <li className="done"><span className="dot"><Icon name="check" size={16} stroke={3} /></span><span><span className="tt">QR de $0.01 listo</span><span className="td">Aparece como «QuackPay verificar cuenta»</span></span></li>
            <li className="now"><span className="dot"><Icon name="bank" size={15} /></span><span><span className="tt">Págalo desde la cuenta ···{last4}</span><span className="td">Tiene que ser esa misma cuenta</span></span></li>
            <li><span className="dot"><Icon name="shield" size={15} /></span><span><span className="tt">Cuenta verificada</span><span className="td">Esta pantalla cambia sola</span></span></li>
          </ol>
          {demo
            ? <button className="btn" disabled={busy} onClick={simulate}><Icon name="check" /> Simular que se pagó el centavo</button>
            : <button className="btn secondary" disabled={busy} onClick={check}>Ya lo pagué</button>}
          <button className="btn ghost small" disabled={busy} onClick={() => { stop(); setStep('idle'); setQr(null); }} style={{ margin: '0 auto' }}>Usar otra CLABE</button>
        </>
      ) : (
        <>
          <h2 style={{ margin: 0 }}>Comprueba que la cuenta es del restaurante</h2>
          <p className="small muted" style={{ margin: 0 }}>
            Escribe la CLABE donde quieres recibir el dinero de tus mesas. Te mostramos un QR de <b>$0.01</b> y lo pagas con la app de ese banco.
            Si el centavo sale de esa misma cuenta, sabemos que es tuya y nadie más puede desviar tus cobros. <b>No necesitas tu celular para esto.</b>
          </p>
          <label htmlFor="vclabe" className="small" style={{ fontWeight: 600 }}>CLABE (18 dígitos)</label>
          <input id="vclabe" inputMode="numeric" autoComplete="off" placeholder="000000000000000000" value={clabe}
            onChange={(e) => setClabe(e.target.value.replace(/\D/g, '').slice(0, 18))} />
          <button className={optional ? 'btn secondary' : 'btn'} disabled={busy || clabe.length !== 18} onClick={start}>
            {busy ? 'Generando QR…' : <>Generar QR de $0.01 <Icon name="arrow" /></>}
          </button>
          <HelpTip q="Si yo soy quien cobra, ¿por qué pago un centavo?">
            Es la forma más segura de comprobar que la cuenta es tuya: el centavo trae, de parte del banco, la CLABE desde la que se pagó.
            No es una comisión ni un pago por usar QuackPay: es un centavo simbólico, una sola vez. Los pagos de tus mesas siempre llegan a tu cuenta.
          </HelpTip>
        </>
      )}
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
