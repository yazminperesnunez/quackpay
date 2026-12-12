import type { ReceiptItem } from './types';

/**
 * Convierte la respuesta del modelo (JSON, a veces envuelto en ```json) en platillos limpios.
 * Acepta precios en pesos (number o string "$1,250.00") y descarta líneas inválidas.
 */
export function parseReceiptJson(text: string): { items: ReceiptItem[]; totalCents: number | null; ignored?: string[] } {
  type Raw = { name?: unknown; quantity?: unknown; line_total?: unknown; missing_price?: unknown };
  let data: { items?: Raw[]; total?: unknown; ignored?: unknown };
  const match = text.match(/\{[\s\S]*\}/);
  try {
    if (!match) throw new Error('sin JSON');
    data = JSON.parse(match[0]);
  } catch {
    // Respuesta cortada o con comas de más: rescatamos cada platillo completo {"name":...} que sí venga bien
    const items: Raw[] = [];
    for (const m of text.matchAll(/\{[^{}]*"name"[^{}]*\}/g)) {
      try { items.push(JSON.parse(m[0].replace(/,\s*}/g, '}'))); } catch { /* renglón roto: se omite */ }
    }
    if (items.length === 0) throw new Error('La respuesta no trae JSON');
    const t = text.match(/"total"\s*:\s*"?\$?([\d.,]+)/);
    data = { items, total: t ? t[1] : null };
  }

  const toCents = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[$,\s]/g, '')) : NaN;
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
  };

  const items: ReceiptItem[] = [];
  for (const raw of data.items ?? []) {
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
    const cents = toCents(raw.line_total);
    const qty = Number(raw.quantity);
    // Nota a mano sin precio: se conserva en $0 para que lo capturen (el cobro ignora líneas en $0 hasta que tengan precio)
    if (name && raw.missing_price === true && (cents === null || cents === 0)) {
      items.push({ name, quantity: Number.isInteger(qty) && qty > 0 ? qty : 1, lineTotalCents: 0 });
      continue;
    }
    if (!name || cents === null || cents === 0) continue;
    items.push({ name, quantity: Number.isInteger(qty) && qty > 0 ? qty : 1, lineTotalCents: cents });
  }
  const ignored = Array.isArray(data.ignored)
    ? data.ignored.map((g) => (typeof g === 'string' ? g : typeof g === 'object' && g && 'text' in g ? String((g as { text: unknown }).text) : '')).filter(Boolean).slice(0, 8)
    : undefined;
  return { items, totalCents: toCents(data.total), ...(ignored?.length ? { ignored } : {}) };
}
