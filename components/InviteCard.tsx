'use client';

import { useState } from 'react';
import { personalLink } from '@/lib/client';
import { formatCents } from '@/lib/money';
import type { Bill, Participant } from '@/lib/types';
import Icon from './Icon';

/** Renta: cada roomie recibe SU liga. Con el enlace general nadie puede entrar en el lugar de otro. */
export default function InviteCard({ bill, participants, invites }: {
  bill: Bill; participants: Participant[]; invites: Record<string, string> | null;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const people = participants.filter((p) => !p.is_organizer && p.status !== 'paid');
  if (people.length === 0) return null;
  return (
    <div className="card rise">
      <h2 style={{ marginBottom: 4 }}>Manda a cada quien su liga</h2>
      <p className="small muted" style={{ margin: '0 0 8px' }}>Cada liga es personal: solo abre la parte de esa persona. Si cambia de celular, que abra la misma liga en el nuevo.</p>
      <ul className="people">
        {people.map((p) => {
          const code = invites?.[p.id];
          const url = code ? personalLink(bill.id, p.id, code) : null;
          const text = `${p.name}, ya está tu parte de ${bill.title}: ${formatCents((p.amount_cents ?? 0) - (p.paid_cents ?? 0))} 🦆 Págala con CoDi en tu liga personal: ${url}`;
          return (
            <li key={p.id} style={{ flexWrap: 'wrap' }}>
              <span>{p.name}{p.claimed ? <span className="muted small"> · ya entró</span> : null}</span>
              {url && (
                <span className="row" style={{ gap: 8 }}>
                  <a className="btn small-btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}><Icon name="chat" size={15} /> WhatsApp</a>
                  <button className="btn secondary small-btn" onClick={async () => {
                    try { await navigator.clipboard.writeText(url); setCopied(p.id); setTimeout(() => setCopied(null), 2000); }
                    catch { window.prompt('Copia la liga:', url); }
                  }}>{copied === p.id ? '¡Copiada!' : 'Copiar'}</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
