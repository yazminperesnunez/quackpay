'use client';

// Sonido corto de "cobro recibido" generado con Web Audio (sin archivos) + vibración.
// Los navegadores bloquean el audio hasta que el usuario toca la pantalla: unlockAudio() se llama
// en el primer toque para que los avisos posteriores sí suenen.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const a = audio();
  if (a && a.state === 'suspended') a.resume().catch(() => {});
}

/** Dos notas ascendentes cortas (~0.3 s). */
export function playCoin() {
  const a = audio();
  if (!a) return;
  if (a.state === 'suspended') a.resume().catch(() => {});
  const now = a.currentTime;
  [[988, 0], [1319, 0.11]].forEach(([freq, delay]) => {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.25, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.2);
    osc.connect(gain).connect(a.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.22);
  });
}

export function vibrate(ms = 100) {
  try { if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms); } catch { /* no soportado */ }
}

export interface PaidChange { id: string; name: string; amountCents: number }

/**
 * Compara participantes antes/después de una recarga y devuelve quién pasó a 'paid'.
 * Con `prev` null (primera carga) no devuelve nada: los avisos son solo para cambios.
 */
export function newlyPaid(
  prev: Array<{ id: string; status: string }> | null,
  next: Array<{ id: string; name: string; status: string; amount_cents: number | null; is_organizer: boolean }>,
): PaidChange[] {
  if (!prev) return [];
  const before = new Map(prev.map((p) => [p.id, p.status]));
  return next
    .filter((p) => !p.is_organizer && p.status === 'paid' && before.get(p.id) !== 'paid' && before.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, amountCents: p.amount_cents ?? 0 }));
}

/** "Quack" sutil (~0.25 s): dos graznidos cortos con onda cuadrada filtrada. Se puede apagar. */
export function playQuack() {
  const a = audio();
  if (!a) return;
  try { if (window.localStorage.getItem('quackpay:sound') === 'off') return; } catch { /* sin almacenamiento */ }
  if (a.state === 'suspended') a.resume().catch(() => {});
  const now = a.currentTime;
  [0, 0.14].forEach((delay) => {
    const osc = a.createOscillator();
    const filter = a.createBiquadFilter();
    const gain = a.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now + delay);
    osc.frequency.exponentialRampToValueAtTime(330, now + delay + 0.1);
    filter.type = 'bandpass'; filter.frequency.value = 1100; filter.Q.value = 3;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.18, now + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.11);
    osc.connect(filter).connect(gain).connect(a.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.12);
  });
}

/**
 * «¡Cha-ching!» de caja registradora (~0.7 s) para cuando llega un pago: el golpe del cajón (ruido corto)
 * y dos campanitas brillantes. Generado con Web Audio, sin archivos. Se puede apagar como el cuac.
 */
export function playKaching() {
  const a = audio();
  if (!a) return;
  try { if (window.localStorage.getItem('quackpay:sound') === 'off') return; } catch { /* sin almacenamiento */ }
  if (a.state === 'suspended') a.resume().catch(() => {});
  const now = a.currentTime;
  // «Ka»: golpe metálico corto
  const len = Math.floor(a.sampleRate * 0.06);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const noise = a.createBufferSource(); noise.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 1.2;
  const ng = a.createGain(); ng.gain.value = 0.5;
  noise.connect(bp).connect(ng).connect(a.destination);
  noise.start(now);
  // «Ching»: dos campanitas con brillo
  [[2093, 0.07, 0.6], [2637, 0.13, 0.75], [4186, 0.13, 0.35]].forEach(([freq, delay, dur]) => {
    const osc = a.createOscillator(); const g = a.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, now + delay);
    g.gain.exponentialRampToValueAtTime(freq > 4000 ? 0.06 : 0.2, now + delay + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
    osc.connect(g).connect(a.destination);
    osc.start(now + delay); osc.stop(now + delay + dur + 0.02);
  });
}

const soundOff = () => { try { return window.localStorage.getItem('quackpay:sound') === 'off'; } catch { return false; } };

/**
 * Para sonidos que el pato hace por su cuenta (no por un toque): solo si el audio YA está activo.
 * Si se programaran con el audio suspendido, se acumularían y sonarían todos juntos en el primer toque.
 */
function runningAudio(): AudioContext | null {
  return ctx && ctx.state === 'running' && !soundOff() ? ctx : null;
}

/** Arrullo suave (~0.35 s) al acariciar al pato. */
export function playCoo() {
  const a = runningAudio();
  if (!a) return;
  const now = a.currentTime;
  [[440, 0], [520, 0.16]].forEach(([base, delay]) => {
    const osc = a.createOscillator();
    const filter = a.createBiquadFilter();
    const gain = a.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now + delay);
    osc.frequency.exponentialRampToValueAtTime(base * 1.18, now + delay + 0.12);
    filter.type = 'lowpass'; filter.frequency.value = 1200;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.14, now + delay + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.15);
    osc.connect(filter).connect(gain).connect(a.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.16);
  });
}

/** Arpegio cálido (~0.6 s) para el «pato enamorado». */
export function playLoveChime() {
  const a = runningAudio();
  if (!a) return;
  const now = a.currentTime;
  [[523.25, 0], [659.25, 0.08], [783.99, 0.16], [987.77, 0.24]].forEach(([freq, delay]) => {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.13, now + delay + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.42);
    osc.connect(gain).connect(a.destination);
    osc.start(now + delay);
    osc.stop(now + delay + 0.44);
  });
}

/** Aleteo suave (~0.12 s) para la pirueta del doble toque. */
export function playFlap() {
  const a = audio();
  if (!a || soundOff()) return;
  if (a.state === 'suspended') a.resume().catch(() => {});
  const len = Math.floor(a.sampleRate * 0.12);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
  const noise = a.createBufferSource(); noise.buffer = buf;
  const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 1.5;
  const gain = a.createGain(); gain.gain.value = 0.18;
  noise.connect(bp).connect(gain).connect(a.destination);
  noise.start(a.currentTime);
}

/** Pasito sutil (~0.05 s) cuando el pato camina. */
export function playStep() {
  const a = runningAudio();
  if (!a) return;
  const now = a.currentTime;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(190, now);
  osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  osc.connect(gain).connect(a.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}
