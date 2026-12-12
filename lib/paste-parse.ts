import type { ReceiptItem } from './types';

/**
 * Lista pegada o escrita a mano, un platillo por renglón:
 *   "Pacífico 45" · "2 Modelo caguama 220" · "Tacos gobernador $159.00" · "Refresco x2 70" · "Total 744"
 * El último número del renglón es el importe; un número al inicio (o "x2") es la cantidad.
 */
export function parsePastedList(text: string): { items: ReceiptItem[]; totalCents: number | null } {
  const items: ReceiptItem[] = [];
  let totalCents: number | null = null;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/^[\s\-•*·]+/, '').trim();
    if (!line) continue;
    const m = line.match(/\$?\s*(\d{1,3}(?:,\d{3})*|\d+)(?:\.(\d{1,2}))?\s*(?:pesos|mxn)?\s*$/i);
    if (!m) continue;
    const cents = Number(m[1].replace(/,/g, '')) * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0);
    line = line.slice(0, m.index).replace(/[\s:=\-–$]+$/, '').trim();
    if (/^(sub)?total\b/i.test(line)) { if (!/^sub/i.test(line)) totalCents = cents; continue; }
    if (/^(efectivo|feria|cambio|propina|tarjeta|pag[oó])\b/i.test(line)) continue;
    let qty = 1;
    const q = line.match(/^(\d{1,2})\s*(?:x\s*)?(?=\D)/i) ?? line.match(/\s+x\s*(\d{1,2})$/i);
    if (q) { qty = Number(q[1]); line = line.replace(q[0], '').trim(); }
    if (!line || cents <= 0) continue;
    items.push({ name: line.slice(0, 80), quantity: qty > 0 ? qty : 1, lineTotalCents: cents });
  }
  return { items, totalCents };
}
