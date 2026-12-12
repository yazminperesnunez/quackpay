import 'server-only';
import { env } from './env';
import { parseReceiptJson } from './receipt-parse';
import type { ReceiptItem } from './types';

const PROMPT = `Eres un lector de tickets de restaurantes mexicanos.
El ticket puede ser impreso o una NOTA/COMANDA ESCRITA A MANO (letra manuscrita, a veces con abreviaturas, tachones o renglones chuecos).
Extrae cada platillo o bebida de la imagen. Las abreviaturas déjalas legibles ("ORD TCS PAST" → "Orden tacos al pastor", "refre" → "Refresco").
Cantidades: pueden venir como "2", "2x", "2-", "II" o antes/después del nombre. Si solo hay precio unitario, multiplica por la cantidad.
Si una línea está tachada, no la incluyas. Lee los números con cuidado (1 y 7, 4 y 9, 5 y 6 se confunden a mano): si hay un total escrito, úsalo para comprobar que la suma cuadre.
No incluyas subtotal, IVA, propina, descuentos ni el total como platillos.
Responde SOLO con JSON, sin texto extra, con esta forma:
{"items":[{"name":"string","quantity":1,"line_total":123.45}],"total":123.45}
"line_total" es el importe total de esa línea en pesos (cantidad x precio). "total" es el total impreso del ticket o null.`;

const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const GATEWAY_MODEL = () => process.env.AI_GATEWAY_MODEL ?? 'anthropic/claude-sonnet-5.5';

/** Token para Vercel AI Gateway: una API key si la configuraste, o el token OIDC que Vercel da a cada función (sin llaves). */
const gatewayToken = (oidc?: string | null) => process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN || undefined;

export const aiReceiptEnabled = () => Boolean(env.anthropicKey || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

/**
 * Lectura con IA: para tickets escritos a mano (comandas) o fotos que el OCR del celular no pudo leer.
 * Usa Vercel AI Gateway (OIDC, sin llave) o, si existe, ANTHROPIC_API_KEY.
 */
export async function readReceipt(imageBase64: string, mediaType: string, oidc?: string | null): Promise<{ items: ReceiptItem[]; totalCents: number | null; demo: boolean }> {
  const token = gatewayToken(oidc);
  if (token) {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: GATEWAY_MODEL(),
        max_tokens: 1500,
        messages: [{ role: 'user', content: [
          { type: 'image_url', image_url: { url: `data:${mediaType};base64,${imageBase64}` } },
          { type: 'text', text: PROMPT },
        ] }],
      }),
      signal: AbortSignal.timeout(50_000),
    });
    if (res.ok) {
      const body = (await res.json()) as { choices?: Array<{ message?: { content?: string | Array<{ type: string; text?: string }> } }> };
      const c = body.choices?.[0]?.message?.content;
      const text = typeof c === 'string' ? c : (c ?? []).map((b) => b.text ?? '').join('\n');
      return { ...parseReceiptJson(text), demo: false };
    }
    console.warn('AI Gateway: no se pudo leer el ticket', res.status, (await res.text().catch(() => '')).slice(0, 300));
    if (!env.anthropicKey) throw new Error(`No se pudo leer el ticket con IA (${res.status}). Captura los platillos a mano.`);
  }
  if (!env.anthropicKey) throw new Error('AI_DISABLED');
  return readWithAnthropic(imageBase64, mediaType);
}

async function readWithAnthropic(imageBase64: string, mediaType: string): Promise<{ items: ReceiptItem[]; totalCents: number | null; demo: boolean }> {
  const key = env.anthropicKey!;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: env.anthropicModel,
      max_tokens: 1500,
      messages: [{
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
          { type: 'text', text: PROMPT },
        ],
      }],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) throw new Error(`No se pudo leer el ticket (${res.status})`);
  const body = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
  const text = (body.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');
  return { ...parseReceiptJson(text), demo: false };
}
