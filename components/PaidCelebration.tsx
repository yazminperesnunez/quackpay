'use client';

import { useEffect, useState } from 'react';
import { formatCents } from '@/lib/money';
import { playKaching } from '@/lib/notify';
import Duck3D, { type DuckMood } from './Duck3D';
import Icon from './Icon';

/**
 * "Ya quedó": cuando el pago acaba de confirmarse, el pato pone ojos de dinero con «¡Cha-ching!» y lluvia de monedas.
 * Si fue Pato Puntual, después se pone sombrero de copa y monóculo, muy orgulloso.
 */
export default function PaidCelebration({ amountCents, fresh, punctual }: { amountCents: number; fresh: boolean; punctual: boolean }) {
  const [mood, setMood] = useState<DuckMood>(fresh ? 'money' : punctual ? 'proud' : 'idle');
  const [say, setSay] = useState<string | undefined>(fresh ? '¡Cha-ching!' : undefined);
  useEffect(() => {
    if (!fresh) { setMood(punctual ? 'proud' : 'idle'); return; }
    setMood('money'); setSay('¡Cha-ching!'); playKaching();
    const t = setTimeout(() => {
      setMood(punctual ? 'proud' : 'happy');
      if (punctual) setSay('Pato Puntual. Elegante, como debe ser.');
    }, 2600);
    return () => clearTimeout(t);
  }, [fresh, punctual]);
  return (
    <div className="card paid-card rise" role="status">
      <Duck3D mood={mood} say={say} size={fresh ? 190 : 120} />
      <h2 style={{ margin: '6px 0 4px', fontSize: '1.4rem' }}>{fresh ? '¡Quack! Pago recibido' : 'Ya pagaste tu parte'}</h2>
      <p style={{ margin: 0 }}><strong>{formatCents(amountCents)}</strong> · confirmado por tu banco con CoDi</p>
      {punctual && <p style={{ margin: '12px 0 0' }}><span className="badge punctual" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Icon name="clock" size={14} /> Pato Puntual</span> <span className="small muted">pagaste en menos de 10 min</span></p>}
    </div>
  );
}
