import 'server-only';
import { env } from './env';
import { parseReceiptJson } from './receipt-parse';
import type { ReceiptItem } from './types';

const PROMPT = `Eres un lector de tickets de restaurantes mexicanos.
El ticket puede ser impreso o una NOTA/COMANDA ESCRITA A MANO (letra manuscrita, a veces con abreviaturas, tachones o renglones chuecos).
Extrae cada platillo o bebida de la imagen. Las abreviaturas déjalas legibles ("ORD TCS PAST" → "Orden tacos al pastor", "refre" → "Refresco").
Cantidades: pueden venir como "2", "2x", "2-", "II" o antes/después del nombre. Si solo hay precio unitario, multiplica por la cantidad.
Si una línea está tachada, no la incluyas.
Notas típicas de mesero (tira angosta con dos columnas, platillo | precio):
- Arriba suele venir el nombre del cliente o de la mesa ("Paul", "Doctor", "Mesa 3"), un número en círculo (mesa) o un folio suelto: NO son platillos.
- Un platillo puede ocupar dos renglones ("Aguachile / chiltepin", "Camarones / picar", "Tacos / gober") con UN solo precio: júntalos en un nombre ("Aguachile chiltepín", "Tacos gobernador").
- Los precios van en la columna derecha, en el mismo orden que los platillos aunque no queden alineados. Cada renglón es una pieza (cantidad 1) salvo que diga "2", "x2", etc.
- El signo "$" escrito a mano parece un 8 o una S: "$45" son 45 pesos, no 845. Precios normales por pieza: de 20 a 400 pesos.
- Corrige la ortografía de lo que se reconozca ("Pacfico" → "Pacífico", "Refrsco" → "Refresco", "Ulta" → "Ultra").
- El total escrito al final ("$744") va en "total"; no lo cuentes como platillo.
- Si en la foto se ven varias notas, lee SOLO la nota que se ve completa y más al frente (cada nota es una cuenta distinta).
- Anotaciones de cobro NO son platillos: "Efectivo $500", "Tarjeta", "Pagó", "Feria $200" o "Cambio" (es el cambio que se le dio), "Propina", "Debe". Ignóralas.
- Números sueltos fuera de la columna de precios (sumas a lápiz como "1129", "1355", folios) no son platillos ni el total, salvo que digan "Total".
- Si un platillo NO tiene precio escrito (o solo tiene un "1", que es la cantidad), inclúyelo con "line_total": null y "missing_price": true para que el mesero ponga el precio.
- "Caguama" / "cagüama" es una cerveza grande (p. ej. "Modelo caguama"). Lee los números con cuidado (1 y 7, 4 y 9, 5 y 6 se confunden a mano): si hay un total escrito, úsalo para comprobar que la suma cuadre.
No incluyas subtotal, IVA, propina, descuentos ni el total como platillos.
Antes de decidir, clasifica cada renglón: ¿es un PLATILLO/BEBIDA con precio (va en items) o una ANOTACIÓN (nombre del cliente, mesa, folio, forma de pago, cambio, sumas, total)? Las anotaciones van en "ignored" con su motivo corto.
Responde SOLO con JSON válido (sin texto extra, sin comentarios, sin comas finales), con esta forma:
{"items":[{"name":"string","quantity":1,"line_total":123.45,"missing_price":false}],"total":123.45,"ignored":[{"text":"Efectivo $500","why":"pago"}]}
"line_total" es el importe total de esa línea en pesos (cantidad x precio). "total" es el total impreso del ticket o null.`;

const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const GATEWAY_MODEL = () => process.env.AI_GATEWAY_MODEL ?? 'anthropic/claude-sonnet-5.5';

/** Token para Vercel AI Gateway: una API key si la configuraste, o el token OIDC que Vercel da a cada función (sin llaves). */
const gatewayToken = (oidc?: string | null) => process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN || undefined;

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions';
const GEMINI_MODEL = () => process.env.GEMINI_MODEL ?? 'gemini-flash-latest';

export const aiReceiptEnabled = () => Boolean(process.env.GEMINI_API_KEY || env.anthropicKey || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL);

/** Llama a un endpoint compatible con OpenAI (Gemini o AI Gateway) con la foto y el prompt. null si falla. */
async function readOpenAICompatible(url: string, token: string, model: string, imageBase64: string, mediaType: string, who: string) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model, max_tokens: 8000, temperature: 0,
      // JSON puro y sin "pensar" de más: el razonamiento se come los tokens y corta la respuesta
      response_format: { type: 'json_object' },
      ...(who === 'Gemini' ? { reasoning_effort: process.env.GEMINI_REASONING ?? 'low' } : {}),
      messages: [{ role: 'user', content: [
        { type: 'image_url', image_url: { url: `data:${mediaType};base64,${imageBase64}` } },
        { type: 'text', text: PROMPT },
      ] }],
    }),
    signal: AbortSignal.timeout(50_000),
  });
  if (!res.ok) {
    console.warn(`${who}: no se pudo leer el ticket`, res.status, (await res.text().catch(() => '')).slice(0, 300));
    return null;
  }
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string | Array<{ type: string; text?: string }> } }> };
  const c = body.choices?.[0]?.message?.content;
  const text = typeof c === 'string' ? c : (c ?? []).map((b) => b.text ?? '').join('\n');
  try {
    return { ...parseReceiptJson(text), demo: false };
  } catch (e) {
    console.warn(`${who}: respuesta no legible`, text.slice(0, 600));
    throw e;
  }
}

/**
 * Lectura con IA: para tickets escritos a mano (comandas) o fotos que el OCR del celular no pudo leer.
 * Usa Gemini (GEMINI_API_KEY, capa gratuita), Vercel AI Gateway (OIDC) o ANTHROPIC_API_KEY, en ese orden.
 */
export async function readReceipt(imageBase64: string, mediaType: string, oidc?: string | null): Promise<{ items: ReceiptItem[]; totalCents: number | null; demo: boolean }> {
  // 1) Gemini (gratis, sin tarjeta) · 2) Vercel AI Gateway · 3) Anthropic
  if (process.env.GEMINI_API_KEY) {
    const r = await readOpenAICompatible(GEMINI_URL, process.env.GEMINI_API_KEY, GEMINI_MODEL(), imageBase64, mediaType, 'Gemini');
    if (r) return r;
  }
  const token = gatewayToken(oidc);
  if (token) {
    const r = await readOpenAICompatible(GATEWAY_URL, token, GATEWAY_MODEL(), imageBase64, mediaType, 'AI Gateway');
    if (r) return r;
  }
  if (!env.anthropicKey) throw new Error('No se pudo leer el ticket con IA. Usa «Pegar lista» o captura los platillos a mano.');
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
