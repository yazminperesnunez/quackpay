'use client';

import { useEffect, useRef, useState } from 'react';
import { DuckMark } from './Logo';
import { playCoo, playFlap, playLoveChime, playQuack, playStep, unlockAudio } from '@/lib/notify';
import { THREE_URL } from '@/lib/vendor';

/**
 * Pato 3D de QuackPay: guía la experiencia y reacciona a lo que pasa.
 *  - idle:      flota y respira, parpadea, te sigue con los ojos y de vez en cuando hace algo solo
 *               (mira alrededor, se acicala, mueve la cola, da un brinquito)
 *  - waiting:   esperando al banco: ladea la cabeza y chapotea con las patas
 *  - happy:     brinquito con cuac (algo salió bien)
 *  - love:      ojos de corazón, se mece y suelta corazones (también al acariciarlo)
 *  - celebrate: salto con vuelta, aleteo, ojos felices y lluvia de monedas (pago confirmado)
 * Interacción: tócalo y reacciona (cuac, brinco, giro, aleteo… cada vez algo distinto; muchas veces seguidas
 * y se marea), tócalo dos veces para una pirueta, acarícialo (frótalo de un lado a otro) y se enamora, arrástralo de lado para girarlo y se acomoda solo. Todo con resortes, sin saltos bruscos.
 * Hecho con formas simples (esferas, conos) y material "toon". Three.js se carga solo en el navegador, desde /vendor;
 * si no hay WebGL o falla la carga, se queda el logo plano. Respeta "reducir movimiento".
 */
export type DuckMood = 'idle' | 'waiting' | 'happy' | 'celebrate' | 'money' | 'proud' | 'love';

/** Lo que dice el pato cuando lo tocas (uno distinto cada vez). */
export const DUCK_JOKES = [
  '¿Pato yo? Pato el que no paga.',
  'Cuac. Traducción: «págame lo de los tacos».',
  'No soy cualquier pato: soy un pato con CoDi.',
  'Nado en agua, no en deudas.',
  '¿Quién pidió el guacamole extra? Te estoy viendo.',
  'Si me sigues picando, te cobro propina.',
  'Yo no me hago pato: me hago comprobante.',
  'Cuac cuac = «el que pide postre, paga postre».',
  'Al centavo, como debe ser.',
  'Tengo plumas, no piedra: sí me dan cosquillas.',
  'Dividir es fácil. Lo difícil es que el primo pague.',
  'Mi deporte favorito: saldar cuentas.',
];
const DIZZY_LINES = ['¡Ya! ¡No te hagas pato! Me mareaste…', '¡No te hagas pato! Veo doble la cuenta…', 'Mareado… pero no endeudado. ¡No te hagas pato!'];
const ANNOYED_LINES = ['Oye, oye… con calma.', 'Me vas a despeinar las plumas.', '¿Me estás picando o me estás cobrando?'];
const STILL_DIZZY = ['Espérame tantito… todo da vueltas.', 'Cuac… ¿cuántos dedos son?'];
const PROUD_LINES = ['Puntualidad: mi segundo idioma.', 'Pagado y planchado.', 'Un pato con clase no deja pendientes.'];
const LOVE_LINES = [
  '¡Cuac! Me tienes loquito de amor 💕',
  'Contigo divido hasta el último taco 💚',
  'Eres mi persona favorita para saldar cuentas 🦆💘',
  '¿Propina? Para ti, el 100% de mi cariño.',
];
const WALK_LINES = [
  '¡Paseando! ¿Ya viste quién falta por pagar?',
  'Aquí estoy, por si se ofrece otro cuac.',
  'Caminando ando… ¿me das unas caricias?',
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let threePromise: Promise<Any> | null = null;
const loadThree = () => (threePromise ??= import(/* webpackIgnore: true */ THREE_URL as string));

export default function Duck3D({ mood = 'idle', size = 220, onTap, className, talk = true, say, onSay, sound = true, roam = false }: {
  mood?: DuckMood; size?: number; onTap?: () => void; className?: string;
  talk?: boolean;   // muestra un chiste en un globito al tocarlo
  say?: string;     // algo que decir ahora (p. ej. «¡Cha-ching!»): aparece unos segundos cada vez que cambia
  onSay?: (text: string) => void; // si la página tiene su propio globito: recibe la frase en vez de mostrarla sobre el pato
  sound?: boolean;  // cuac al tocarlo
  roam?: boolean;   // pasea solo de vez en cuando (y regresa a su lugar)
}) {
  const host = useRef<HTMLDivElement>(null);
  const moodRef = useRef<DuckMood>(mood);
  const kick = useRef<number>(0); // momento en que empezó la última reacción
  const onTapRef = useRef(onTap); // sin recrear la escena cada vez que cambia la función
  onTapRef.current = onTap;
  const onSayRef = useRef(onSay); onSayRef.current = onSay;
  const roamRef = useRef(roam); roamRef.current = roam;
  const [ready, setReady] = useState(false);
  const [quip, setQuip] = useState<{ text: string; key: number } | null>(null);
  const talkRef = useRef({ talk, sound, n: Math.floor(Math.random() * DUCK_JOKES.length) });
  talkRef.current.talk = talk; talkRef.current.sound = sound;
  const quipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showQuip = (text: string, ms = 2800) => {
    if (onSayRef.current) { onSayRef.current(text); return; }
    if (quipTimer.current) clearTimeout(quipTimer.current);
    setQuip({ text, key: Date.now() });
    quipTimer.current = setTimeout(() => setQuip(null), ms);
  };
  const showQuipRef = useRef(showQuip); showQuipRef.current = showQuip;
  useEffect(() => { if (say) showQuip(say, 3600); }, [say]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (quipTimer.current) clearTimeout(quipTimer.current); }, []);

  useEffect(() => { moodRef.current = mood; kick.current = performance.now(); }, [mood]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    loadThree().then((THREE: Any) => {
      if (disposed) return;
      let renderer: Any;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      } catch { return; } // sin WebGL: se queda el logo plano
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      // El lienzo es más grande que el cuadro del pato para que brincos, pico y corazones no salgan cortados.
      const view = { l: Math.round(size * 0.2), t: Math.round(size * 0.35), w: Math.round(size * 1.4), h: Math.round(size * 1.45) };
      renderer.setSize(view.w, view.h);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      el.appendChild(renderer.domElement);
      Object.assign(renderer.domElement.style, { display: 'block', position: 'absolute', left: `${-view.l}px`, top: `${-view.t}px`, pointerEvents: 'none' });

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
      camera.position.set(0, 0.55, 6.2);
      camera.lookAt(0, 0.35, 0);
      camera.setViewOffset(size, size, -view.l, -view.t, view.w, view.h);

      // Material "toon" con 3 tonos: se ve ilustrado y limpio, no plástico.
      const ramp = new Uint8Array([90, 180, 255]);
      const grad = new THREE.DataTexture(ramp, 3, 1, THREE.RedFormat);
      grad.minFilter = grad.magFilter = THREE.NearestFilter;
      grad.needsUpdate = true;
      const toon = (color: string) => new THREE.MeshToonMaterial({ color, gradientMap: grad });
      const amber = toon('#FFB800');
      const orange = toon('#FF8F0A');
      const ink = new THREE.MeshBasicMaterial({ color: '#141E46' });
      const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
      const mint = toon('#00C48C');

      scene.add(new THREE.HemisphereLight('#ffffff', '#5b6aa8', 1.4));
      const key = new THREE.DirectionalLight('#ffffff', 2.2);
      key.position.set(3, 5, 4);
      scene.add(key);

      const sphere = new THREE.SphereGeometry(1, 48, 32);
      const duck = new THREE.Group();
      scene.add(duck);

      // Cuerpo
      const body = new THREE.Mesh(sphere, amber);
      body.scale.set(1.25, 0.95, 1.05);
      duck.add(body);
      // Cola
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 32), amber);
      tail.position.set(-1.15, 0.35, 0);
      tail.rotation.z = Math.PI / 2.6;
      duck.add(tail);
      // Alas
      const wingGeo = sphere;
      const wingL = new THREE.Mesh(wingGeo, amber); wingL.scale.set(0.62, 0.36, 0.16); wingL.position.set(-0.1, 0.05, 1.0); wingL.rotation.z = -0.25;
      const wingR = wingL.clone(); wingR.position.z = -1.0;
      duck.add(wingL, wingR);

      // Cabeza (grupo para voltear y ladear)
      const head = new THREE.Group();
      head.position.set(0.55, 1.15, 0);
      duck.add(head);
      const skull = new THREE.Mesh(sphere, amber); skull.scale.setScalar(0.72);
      head.add(skull);
      // Pico: dos piezas aplanadas
      const beakTop = new THREE.Mesh(sphere, orange); beakTop.scale.set(0.42, 0.11, 0.3); beakTop.position.set(0.78, -0.05, 0);
      const beakBot = new THREE.Mesh(sphere, orange); beakBot.scale.set(0.34, 0.08, 0.25); beakBot.position.set(0.72, -0.16, 0);
      head.add(beakTop, beakBot);
      // Ojos con brillo
      const eyes: Any[] = [];
      for (const z of [0.36, -0.36]) {
        const eye = new THREE.Group();
        // Ojo grande y expresivo: blanco + pupila + brillo
        const sclera = new THREE.Mesh(sphere, white); sclera.scale.set(0.13, 0.17, 0.13);
        const pupil = new THREE.Mesh(sphere, ink); pupil.scale.set(0.085, 0.115, 0.085); pupil.position.set(0.06, -0.01, z > 0 ? 0.02 : -0.02);
        const shine = new THREE.Mesh(sphere, white); shine.scale.setScalar(0.03); shine.position.set(0.12, 0.05, z > 0 ? 0.05 : -0.05);
        eye.add(sclera, pupil, shine);
        eye.position.set(0.5, 0.2, z * 1.05);
        head.add(eye);
        eyes.push(eye);
      }
      // Moño menta: el toque de "pagado"
      const bow = new THREE.Group();
      const knot = new THREE.Mesh(sphere, mint); knot.scale.setScalar(0.1);
      const lobeA = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 24), mint); lobeA.rotation.x = Math.PI / 2; lobeA.position.z = 0.17;
      const lobeB = lobeA.clone(); lobeB.rotation.x = -Math.PI / 2; lobeB.position.z = -0.17;
      bow.add(knot, lobeA, lobeB);
      bow.position.set(0.98, 0.68, 0);
      duck.add(bow);

      // Sombra suave
      const sh = document.createElement('canvas'); sh.width = sh.height = 128;
      const g = sh.getContext('2d')!; const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      rg.addColorStop(0, 'rgba(20,30,70,0.35)'); rg.addColorStop(1, 'rgba(20,30,70,0)'); g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.05;
      scene.add(shadow);

      // Patitas (chapotean al esperar)
      const footGeo = new THREE.SphereGeometry(1, 24, 12);
      const feet = [0.38, -0.38].map((z) => { const f = new THREE.Mesh(footGeo, orange); f.scale.set(0.32, 0.07, 0.2); f.position.set(0.15, -0.95, z); duck.add(f); return f; });
      // Chapitas (salen al tocarlo)
      const blushMat = new THREE.MeshBasicMaterial({ color: '#FF8FA3', transparent: true, opacity: 0 });
      for (const z of [0.5, -0.5]) { const b = new THREE.Mesh(sphere, blushMat); b.scale.set(0.11, 0.07, 0.04); b.position.set(0.42, -0.1, z); head.add(b); }
      // Onda en el agua al caer de un salto
      const ringMat = new THREE.MeshBasicMaterial({ color: '#7FA2FF', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 48), ringMat);
      ring.rotation.x = -Math.PI / 2; ring.position.y = -1.04; scene.add(ring);
      let ringT = -1;
      // Estrellitas de mareo
      const starMat = toon('#FFD54A');
      const stars = Array.from({ length: 3 }, () => { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), starMat); st.visible = false; head.add(st); return st; });
      // Ojos de dinero: un «$» verde en cada ojo
      const dc = document.createElement('canvas'); dc.width = dc.height = 128;
      const dg = dc.getContext('2d')!;
      dg.font = '900 112px Arial, sans-serif'; dg.textAlign = 'center'; dg.textBaseline = 'middle';
      dg.lineWidth = 14; dg.strokeStyle = '#0B5E3B'; dg.strokeText('$', 64, 68);
      dg.fillStyle = '#19C37D'; dg.fillText('$', 64, 68);
      const dollarMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false });
      const dollars = eyes.map((e) => {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), dollarMat);
        d.position.copy(e.position); d.position.x += 0.1; d.rotation.y = Math.PI / 2; d.visible = false; head.add(d); return d;
      });
      // Ojos de espiral para el mareo
      const sc = document.createElement('canvas'); sc.width = sc.height = 128;
      const sg = sc.getContext('2d')!;
      sg.fillStyle = '#ffffff'; sg.beginPath(); sg.arc(64, 64, 62, 0, Math.PI * 2); sg.fill();
      sg.strokeStyle = '#141E46'; sg.lineWidth = 9; sg.lineCap = 'round'; sg.beginPath();
      for (let a = 0; a < Math.PI * 6; a += 0.15) { const r = 3 + a * 3; const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r; if (a === 0) sg.moveTo(x, y); else sg.lineTo(x, y); }
      sg.stroke();
      const spiralMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false });
      const spirals = eyes.map((e) => {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.36), spiralMat);
        d.position.copy(e.position); d.position.x += 0.1; d.rotation.y = Math.PI / 2; d.visible = false; head.add(d); return d;
      });
      // Pato Puntual: sombrero de copa y monóculo
      const black = toon('#1B1F33');
      const gold = toon('#E8B84A');
      const hat = new THREE.Group();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 40), black);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.29, 0.46, 40), black); crown.position.y = 0.24;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.295, 0.08, 40), mint); band.position.y = 0.06;
      hat.add(brim, crown, band); hat.position.set(-0.05, 0.68, 0); hat.rotation.z = 0.18; hat.visible = false; head.add(hat);
      const monocle = new THREE.Group();
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 12, 40), gold); lens.rotation.y = Math.PI / 2;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), gold); chain.position.set(0, -0.3, 0.06); chain.rotation.x = 0.25;
      monocle.add(lens, chain); monocle.position.copy(eyes[0].position); monocle.position.x += 0.09; monocle.visible = false; head.add(monocle);

      // Monedas para celebrar
      const coinGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.04, 32);
      const coinMat = toon('#FFC933');
      const coins = Array.from({ length: 14 }, () => { const c = new THREE.Mesh(coinGeo, coinMat); c.visible = false; scene.add(c); return { m: c, v: new THREE.Vector3(), spin: 0 }; });
      let coinsLive = 0;
      const burst = () => {
        coinsLive = 1;
        coins.forEach((c, i) => {
          const a = (i / coins.length) * Math.PI * 2;
          c.m.position.set(0, 0.9, 0); c.m.visible = true;
          c.v.set(Math.cos(a) * (1.2 + Math.random()), 3 + Math.random() * 1.8, Math.sin(a) * (1.2 + Math.random()));
          c.spin = 6 + Math.random() * 8;
        });
      };

      // Cejas: suben si está contento, bajan si espera
      const browMat = toon('#B85C00');
      const brows = eyes.map((e, i) => {
        const b = new THREE.Mesh(sphere, browMat);
        b.scale.set(0.05, 0.03, 0.14); b.position.set(e.position.x + 0.04, e.position.y + 0.22, e.position.z); b.rotation.x = i === 0 ? 0.08 : -0.08;
        head.add(b); return b;
      });
      // Ojos de corazón
      const hc = document.createElement('canvas'); hc.width = hc.height = 128;
      const hg = hc.getContext('2d')!;
      hg.fillStyle = '#FF4D6D'; hg.beginPath(); hg.moveTo(64, 106);
      hg.bezierCurveTo(16, 74, 12, 34, 38, 24); hg.bezierCurveTo(54, 18, 64, 34, 64, 42);
      hg.bezierCurveTo(64, 34, 74, 18, 90, 24); hg.bezierCurveTo(116, 34, 112, 74, 64, 106); hg.fill();
      const heartTex = new THREE.CanvasTexture(hc); heartTex.colorSpace = THREE.SRGBColorSpace;
      const heartEyeMat = new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false });
      const heartEyes = eyes.map((e) => { // sprites: siempre de frente a quien mira
        const d = new THREE.Sprite(heartEyeMat);
        d.position.copy(e.position).multiplyScalar(1.35); d.visible = false; head.add(d); return d;
      });
      // Corazones que flotan
      const hs = new THREE.Shape();
      hs.moveTo(0, -0.1);
      hs.bezierCurveTo(-0.18, 0.04, -0.16, 0.22, -0.06, 0.22); hs.bezierCurveTo(-0.01, 0.22, 0, 0.15, 0, 0.12);
      hs.bezierCurveTo(0, 0.15, 0.01, 0.22, 0.06, 0.22); hs.bezierCurveTo(0.16, 0.22, 0.18, 0.04, 0, -0.1);
      const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015 });
      const heartMat = toon('#FF4D6D');
      const hearts = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(heartGeo, heartMat); m.visible = false; scene.add(m); return { m, vx: 0, vy: 0, phase: 0, life: 0, size: 1 }; });
      let heartsLive = false;
      const burstHearts = () => {
        heartsLive = true;
        hearts.forEach((h, i) => {
          const a = (i / hearts.length) * Math.PI * 2;
          h.m.position.set(Math.cos(a) * 0.9, 0.4 + Math.random() * 0.4, Math.sin(a) * 0.9);
          h.m.visible = true; h.size = 0.8 + Math.random() * 0.5;
          h.vx = Math.cos(a) * 0.35; h.vy = 0.5 + Math.random() * 0.5; h.phase = Math.random() * 6; h.life = 1;
        });
      };

      duck.rotation.y = -0.55; // tres cuartos, mirando a la derecha
      // Resorte amortiguado: todo se mueve suave hacia su objetivo
      const spring = (st: { x: number; v: number }, target: number, k: number, damp: number, dt: number) => {
        st.v += (target - st.x) * k * dt; st.v *= Math.exp(-damp * dt); st.x += st.v * dt; return st.x;
      };
      const S = { yaw: { x: 0, v: 0 }, hx: { x: 0, v: 0 }, hy: { x: 0, v: 0 }, hz: { x: 0, v: 0 }, px: { x: 0, v: 0 }, py: { x: 0, v: 0 } };

      const look = { x: 0, y: 0 };
      let near = 0; // 0..1: qué tan cerca anda el puntero
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        look.x = Math.max(-1, Math.min(1, (e.clientX - cx) / (window.innerWidth / 2)));
        look.y = Math.max(-1, Math.min(1, (e.clientY - cy) / (window.innerHeight / 2)));
        near = Math.max(0, 1 - Math.hypot(e.clientX - cx, e.clientY - cy) / (r.width * 0.9));
        // Caricia: frotarlo de un lado a otro, con el mouse encima o con el dedo. Cuentan los cambios de dirección:
        // pasar el mouse de largo o arrastrarlo para girarlo no es una caricia.
        const now = performance.now();
        if (near <= 0.2 || now - pet.at > 700) { pet.dist = 0; pet.turns = 0; pet.dir = 0; }
        else if (near > 0.45) {
          const dx = e.clientX - pet.x;
          pet.dist += Math.hypot(dx, e.clientY - pet.y);
          if (Math.abs(dx) > 1) { const dir = Math.sign(dx); if (pet.dir && dir !== pet.dir) pet.turns++; pet.dir = dir; }
          if (pet.dist > 160 && pet.turns >= 3 && now - pet.last > 1800) {
            pet.dist = 0; pet.turns = 0; pet.last = now;
            loveUntil = now + 4500; blush = 1; squash = 0.6;
            stopWalk(now); burstHearts();
            const tk = talkRef.current;
            if (tk.sound) { unlockAudio(); playCoo(); playLoveChime(); }
            if (tk.talk) showQuipRef.current(LOVE_LINES[Math.floor(Math.random() * LOVE_LINES.length)], 3400);
          }
        }
        pet.x = e.clientX; pet.y = e.clientY; pet.at = now;
        if (drag) { const dx = e.clientX - drag.x; drag.x = e.clientX; dragYaw += dx * 0.012; dragVel = dx * 0.012 / Math.max(0.016, (performance.now() - drag.t) / 1000); drag.t = performance.now(); if (Math.abs(e.clientX - drag.x0) > 6) drag.moved = true; }
      };
      window.addEventListener('pointermove', onMove, { passive: true });

      // Reacciones al tocar: cada toque, una distinta
      type Act = 'quack' | 'hop' | 'spin' | 'flap' | 'shake' | 'dizzy' | 'preen' | 'look' | 'wag' | 'none';
      let act: Act = 'none'; let actT = 0; let actDur = 0; let actDir = 1;
      const start = (a: Act, dur: number) => { act = a; actT = 0; actDur = dur; actDir = Math.random() < 0.5 ? -1 : 1; };
      const TAPS: Act[] = ['quack', 'hop', 'spin', 'flap', 'shake'];
      let tapIdx = 0; let taps: number[] = []; let blush = 0; let squash = 0;
      let drag: { x: number; x0: number; t: number; moved: boolean } | null = null;
      let dragYaw = 0; let dragVel = 0;
      const pet = { x: 0, y: 0, at: 0, dist: 0, turns: 0, dir: 0, last: -Infinity };
      let loveUntil = 0; let lastTapAt = -Infinity;
      // Paseo (solo con roam): desplazamiento en px respecto a su lugar. Uno sí y uno no, regresa a casa.
      const walk = { active: false, x: 0, y: 0, tx: 0, ty: 0, nextAt: performance.now() + 5000, stepT: 0, dir: 1 };
      const stopWalk = (now: number) => { if (walk.active) { walk.active = false; walk.nextAt = now + 9000; } };
      const onDown = (e: PointerEvent) => {
        drag = { x: e.clientX, x0: e.clientX, t: performance.now(), moved: false };
        stopWalk(performance.now()); // que no se le escape al dedo
        try { el.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
      };
      const onUp = () => {
        if (!drag) return; // el toque empezó fuera del pato
        const wasDrag = drag.moved; drag = null;
        if (wasDrag) return; // fue un arrastre, no un toque
        const now = performance.now();
        taps = taps.filter((x) => now - x < 3000); taps.push(now);
        squash = 1; blush = 1;
        const double = now - lastTapAt < 320 && taps.length === 2; // más toques seguidos: se molesta o se marea
        lastTapAt = now;
        const tk = talkRef.current;
        if (tk.sound) { unlockAudio(); if (double) playFlap(); else playQuack(); }
        const say = (lines: string[]) => { if (tk.talk) showQuipRef.current(lines[Math.floor(Math.random() * lines.length)], 3000); };
        if (act === 'dizzy') { start('dizzy', Math.max(actDur - actT, 1.2) + 0.8); say(STILL_DIZZY); } // sigue mareado, y más
        else if (taps.length >= 5) { start('dizzy', 3.4); taps = []; say(DIZZY_LINES); }   // lo picaron mucho: se marea
        else if (double) start('spin', 0.85); // pirueta
        else if (taps.length >= 3) { start('shake', 0.9); say(ANNOYED_LINES); }              // ya va para allá
        else {
          start(TAPS[tapIdx % TAPS.length], TAPS[tapIdx % TAPS.length] === 'spin' ? 1.0 : 0.8); tapIdx++;
          if (tk.talk) {
            if (moodRef.current === 'proud') showQuipRef.current(PROUD_LINES[tk.n++ % PROUD_LINES.length]);
            else showQuipRef.current(DUCK_JOKES[tk.n++ % DUCK_JOKES.length]);
          }
        }
        onTapRef.current?.();
      };
      el.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp);
      const onCancel = () => { drag = null; }; // el dedo acabó haciendo scroll
      window.addEventListener('pointercancel', onCancel);
      el.style.touchAction = 'pan-y'; // arrastrar de lado gira, el scroll vertical sigue
      el.style.cursor = 'grab';

      let visible = true;
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
      io.observe(el);

      let raf = 0; let last = performance.now(); let nextBlink = last + 2500; let lastMood: DuckMood | null = null;
      let nextIdle = last + 3500; let airborne = false;
      const IDLE: Act[] = ['look', 'preen', 'wag', 'hop', 'look', 'flap'];
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        if (!visible) { last = now; return; }
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        const t = now / 1000;
        const m = moodRef.current;
        const since = (now - kick.current) / 1000;
        if (m !== lastMood) {
          if (m === 'celebrate' || m === 'money') { burst(); start('flap', 1.6); }
          if (m === 'love') { burstHearts(); if (talkRef.current.sound) playLoveChime(); }
          lastMood = m;
        }
        const inLove = m === 'love' || now < loveUntil;

        // Acción en curso (0..1)
        if (act !== 'none') { actT += dt; if (actT >= actDur) act = 'none'; }
        const k = act !== 'none' ? actT / actDur : 0;
        const bell = Math.sin(k * Math.PI);
        // Paseo por la pantalla. Sube y baja poco: no debe tapar los textos ni los botones de abajo.
        if (!roamRef.current || m !== 'idle' || drag) stopWalk(now);
        else {
          const maxX = Math.max(0, Math.min(420, (window.innerWidth - size) * 0.42));
          if (!walk.active && now > walk.nextAt && act === 'none' && !inLove) {
            const away = Math.hypot(walk.x, walk.y) > 6;
            const side = Math.random() < 0.5 ? -1 : 1;
            walk.tx = away ? 0 : side * maxX * (0.6 + Math.random() * 0.4);
            walk.ty = away ? 0 : Math.random() * 34 - 14;
            walk.dir = walk.tx >= walk.x ? 1 : -1; walk.active = true; walk.stepT = 0;
          }
          if (walk.active) {
            walk.tx = Math.max(-maxX, Math.min(maxX, walk.tx)); // por si giraron el celular
            const dx = walk.tx - walk.x, dy = walk.ty - walk.y, dist = Math.hypot(dx, dy);
            if (dist < 3) {
              walk.active = false; walk.nextAt = now + 6000 + Math.random() * 5000; start('quack', 0.8);
              if (talkRef.current.talk) showQuipRef.current(WALK_LINES[Math.floor(Math.random() * WALK_LINES.length)], 3000);
            } else {
              const step = Math.min(dist, 75 * dt); // 75 px/s
              walk.x += (dx / dist) * step; walk.y += (dy / dist) * step;
              el.style.transform = `translate3d(${walk.x.toFixed(1)}px, ${walk.y.toFixed(1)}px, 0)`;
              walk.stepT += dt;
              if (walk.stepT > 0.29) { walk.stepT = 0; if (talkRef.current.sound) playStep(); }
            }
          }
        }
        const walking = walk.active;
        // Ocurrencias propias cuando nadie lo toca
        if (m === 'idle' && act === 'none' && now > nextIdle && !drag && !walking && !inLove) {
          start(IDLE[Math.floor(Math.random() * IDLE.length)], 1.4); nextIdle = now + 4500 + Math.random() * 4000;
        }

        // Altura: flota + respira; brincos
        let y = Math.sin(t * 2) * 0.06;
        let spin = 0; let roll = 0;
        if (m === 'happy' && since < 0.8) y += Math.sin((since / 0.8) * Math.PI) * 0.45;
        if (m === 'celebrate' && since < 1.1) { const c = since / 1.1; y += Math.sin(c * Math.PI) * 0.9; spin = c * Math.PI * 2; }
        if (m === 'money') y += Math.abs(Math.sin(since * 7)) * 0.22 * Math.max(0, 1 - since / 2.5); // brinca de gusto
        if (m === 'proud') roll -= 0.06; // pecho fuera
        if (act === 'hop') y += bell * 0.5;
        if (act === 'quack') y += bell * 0.12;
        if (act === 'spin') { y += bell * 0.35; spin += actDir * k * Math.PI * 2; }
        if (act === 'shake') roll = Math.sin(actT * 40) * 0.12 * (1 - k);
        if (act === 'dizzy') { const fade = 1 - k * 0.6; roll = Math.sin(actT * 4.5) * 0.32 * fade; y += Math.abs(Math.sin(actT * 9)) * 0.05 * fade; spin += Math.sin(actT * 3) * 0.6 * fade; } // se tambalea
        if (walking) { roll += Math.sin(t * 11) * 0.11; y += Math.abs(Math.sin(t * 11)) * 0.05; } // se bambolea al andar
        const up = y > 0.12;
        if (airborne && !up) { ringT = 0; } airborne = up;
        duck.position.y = reduce ? 0 : y;

        // Giro: arrastre con inercia que regresa solo + seguir al puntero
        if (!drag) { dragYaw += dragVel * dt; dragVel *= Math.exp(-4 * dt); dragYaw *= Math.exp(-2.2 * dt); }
        const yaw = spring(S.yaw, (walking ? (walk.dir > 0 ? 0.35 : -1.45) : inLove ? -0.45 : look.x * 0.35) + dragYaw, 60, 9, dt);
        duck.rotation.y = -0.55 + spin + (reduce ? 0 : yaw);
        duck.rotation.z = roll;
        // Respirar
        const breath = 1 + Math.sin(t * 2.4) * 0.015;

        // Cabeza: sigue la mirada, ladea al esperar, se agacha al acicalarse, mira alrededor
        let tx = -look.y * 0.18 + (m === 'waiting' ? 0.1 : 0), ty = look.x * 0.25, tz = 0;
        if (m === 'proud') { tx = 0.28; ty = Math.sin(t * 0.9) * 0.18; } // barbilla arriba, mira por encima del hombro
        if (m === 'waiting') tz = Math.sin(t * 1.6) * 0.28;
        if (inLove) { tz += Math.sin(t * 2.1) * 0.22; tx += 0.08 + Math.sin(t * 1.4) * 0.05; blush = Math.max(blush, 0.85); } // suspira
        if (act === 'look') { ty = Math.sin(k * Math.PI * 2) * 0.7; tx = 0.05; }
        if (act === 'preen') { tx = -0.55 * bell; ty = -0.9 * bell; }
        if (act === 'quack') tx += bell * 0.25;
        if (act === 'dizzy') { ty = Math.sin(actT * 6) * 0.45; tz = Math.cos(actT * 6) * 0.35; tx = -0.15; } // la cabeza da vueltas
        if (near > 0.2 && act === 'none' && m === 'idle') tx += near * 0.12; // se asoma cuando te acercas
        head.rotation.z = spring(S.hx, tx, 90, 11, dt);
        head.rotation.y = spring(S.hy, ty, 90, 11, dt);
        head.rotation.x = spring(S.hz, tz, 90, 11, dt);
        // Pico: se abre al hacer cuac
        const open = act === 'quack' ? Math.abs(Math.sin(k * Math.PI * 3)) : (m === 'celebrate' && since < 1.2 ? 0.6 : 0);
        beakBot.rotation.z = -open * 0.45; beakBot.position.y = -0.16 - open * 0.05;

        // Alas: aletean al celebrar o al tocarlo
        let flap = Math.sin(t * 2) * 0.05;
        if ((m === 'celebrate' && since < 1.6) || act === 'flap') flap = Math.sin(t * 28) * 0.55 * (act === 'flap' ? 1 - k * 0.4 : 1);
        if (act === 'hop' || act === 'spin') flap = Math.sin(t * 22) * 0.35 * bell;
        wingL.rotation.x = flap; wingR.rotation.x = -flap;
        // Cola: la mueve contento
        tail.rotation.y = act === 'wag' ? Math.sin(actT * 22) * 0.45 * (1 - k) : Math.sin(t * 1.3) * 0.05;
        // Patitas: chapotean al esperar o en el aire
        const paddle = m === 'waiting' ? Math.sin(t * 9) : up ? Math.sin(t * 16) : 0;
        feet[0].rotation.z = paddle * 0.4; feet[1].rotation.z = -paddle * 0.4;
        feet.forEach((f, i) => { // al caminar, una y luego la otra
          const s = walking ? Math.sin(t * 11) * (i ? -1 : 1) : 0;
          if (walking) f.rotation.z = s * 0.55;
          f.position.y = -0.95 + Math.max(0, s) * 0.09;
        });

        // Ojos: parpadeo, ojos felices, y las pupilas te siguen
        const blinking = now > nextBlink && now < nextBlink + 120;
        if (now > nextBlink + 120) nextBlink = now + 2200 + Math.random() * 2600;
        const happyEyes = (m === 'celebrate' && since < 2.2) || act === 'quack' || near > 0.75;
        const money = m === 'money';
        const dizzy = act === 'dizzy';
        spirals.forEach((d, i) => { d.visible = dizzy && !money; d.rotation.x = (i ? -1 : 1) * actT * 8; });
        eyes.forEach((e) => { e.visible = !money && !dizzy && !inLove; e.scale.y = blinking ? 0.15 : happyEyes ? 0.45 : m === 'proud' ? 0.55 : 1; });
        dollars.forEach((d) => { d.visible = money; const pulse = 1 + Math.sin(t * 10) * 0.12; d.scale.set(pulse, pulse, pulse); });
        heartEyes.forEach((d) => { d.visible = inLove && !money && !dizzy; d.scale.setScalar(0.5 * (1 + Math.sin(t * 7.5) * 0.14)); });
        brows.forEach((b, i) => {
          b.visible = !money && !dizzy && m !== 'proud'; // con sombrero y monóculo no caben
          b.position.y = eyes[i].position.y + (inLove || happyEyes ? 0.25 : m === 'waiting' ? 0.19 : 0.22);
          b.rotation.z = inLove ? 0.15 : m === 'waiting' ? -0.18 : 0;
        });
        hat.visible = m === 'proud'; monocle.visible = m === 'proud' && !inLove;
        if (m === 'proud') { hat.rotation.z = 0.18 + Math.sin(t * 0.9) * 0.03; bow.scale.setScalar(1.3); } else bow.scale.setScalar(1);
        const px = spring(S.px, act === 'dizzy' ? Math.cos(actT * 9) * 0.03 : -look.y * 0.03, 120, 14, dt);
        const pz = spring(S.py, act === 'dizzy' ? Math.sin(actT * 9) * 0.03 : look.x * 0.035, 120, 14, dt);
        eyes.forEach((e, i) => { const pupil = e.children[1]; pupil.position.y = -0.01 + px; pupil.position.z = (i === 0 ? 0.02 : -0.02) + pz; });
        // Estrellas de mareo
        stars.forEach((st, i) => {
          st.visible = act === 'dizzy' || m === 'proud';
          if (m === 'proud' && act !== 'dizzy') { const a = t * 1.5 + (i * Math.PI * 2) / 3; st.position.set(0.2 + Math.cos(a) * 0.7, 0.9 + Math.sin(a * 2) * 0.15, Math.sin(a) * 0.7); st.rotation.y += dt * 3; st.scale.setScalar(0.6 + Math.abs(Math.sin(t * 4 + i)) * 0.6); return; }
          if (st.visible) { st.scale.setScalar(1); const a = actT * 4 + (i * Math.PI * 2) / 3; st.position.set(0.1 + Math.cos(a) * 0.55, 0.75, Math.sin(a) * 0.55); st.rotation.y += dt * 6; }
        });
        // Chapitas
        blush = Math.max(0, blush - dt * 0.9);
        blushMat.opacity = Math.min(0.8, blush * 1.2 + (m === 'celebrate' && since < 2 ? 0.6 : 0));

        // Apachurrón al tocarlo (con rebote)
        squash = Math.max(0, squash - dt * 3.2);
        const sq = Math.sin(squash * Math.PI * 2) * squash * 0.14;
        const sy = (1 - sq) * breath;
        duck.scale.set(1 / Math.sqrt(Math.max(0.6, sy)), sy, 1 / Math.sqrt(Math.max(0.6, sy)));
        shadow.scale.setScalar(1 - duck.position.y * 0.35);

        // Onda en el agua
        if (ringT >= 0) {
          ringT += dt; const r = ringT / 0.9;
          ring.scale.setScalar(0.6 + r * 1.6); ringMat.opacity = 0.55 * (1 - r);
          if (r >= 1) { ringT = -1; ringMat.opacity = 0; }
        }

        if (heartsLive) {
          heartsLive = false;
          hearts.forEach((h) => {
            if (!h.m.visible) return;
            h.life -= dt * 0.42;
            if (h.life <= 0) { h.m.visible = false; return; }
            heartsLive = true;
            h.m.position.x += (h.vx + Math.sin(t * 4 + h.phase) * 0.25) * dt; h.m.position.y += h.vy * dt;
            h.m.rotation.y = Math.sin(t * 2.2 + h.phase) * 0.7; h.m.scale.setScalar(h.size * h.life);
          });
        }

        if (coinsLive) {
          let alive = 0;
          coins.forEach((c) => {
            if (!c.m.visible) return;
            c.v.y -= 9.8 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.spin * dt; c.m.rotation.z += c.spin * 0.5 * dt;
            if (c.m.position.y < -1.6) c.m.visible = false; else alive++;
          });
          if (!alive) coinsLive = 0;
        }
        renderer.render(scene, camera);
      };
      if (reduce) { renderer.render(scene, camera); } else raf = requestAnimationFrame(loop);
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(raf); io.disconnect();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        el.removeEventListener('pointerdown', onDown);
        renderer.dispose(); renderer.domElement.remove();
      };
    }).catch(() => { /* no cargó: se queda el logo plano */ });

    return () => { disposed = true; cleanup(); };
  }, [size]);

  return (
    <div className={className} ref={host} style={{ width: size, height: size, position: 'relative', margin: '0 auto', cursor: 'pointer', userSelect: 'none', WebkitUserSelect: 'none', zIndex: roam ? 20 : undefined }}
      role="img" aria-label="Pato de QuackPay">
      {quip && <div key={quip.key} className="duck-quip" aria-live="polite">{quip.text}</div>}
      {!ready && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><DuckMark size={Math.round(size * 0.45)} bg={false} /></div>}
    </div>
  );
}
