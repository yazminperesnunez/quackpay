'use client';

// Lectura con IA (en el servidor) para tickets escritos a mano: comandas, notas de mesero, letra manuscrita.
// La foto se reduce en el celular (máx. 1600 px, JPEG) antes de subirla.

import { post } from './client';
import { mergeReceipts } from './ocr-parse';
import type { ReceiptItem } from './types';

async function toJpegBase64(file: File, max = 1600): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

export async function readReceiptPhotosAI(
  files: File[],
  onProgress?: (pct: number, label: string) => void,
): Promise<{ items: ReceiptItem[]; totalCents: number | null; duplicatesRemoved: number; perPhoto: number[]; ignored: string[] }> {
  const parts: Array<{ items: ReceiptItem[]; totalCents: number | null; ignored?: string[] }> = [];
  for (let i = 0; i < files.length; i++) {
    onProgress?.(Math.round(10 + (i / files.length) * 80), files.length > 1 ? `Leyendo la letra a mano, foto ${i + 1} de ${files.length}…` : 'Leyendo la letra a mano…');
    const imageBase64 = await toJpegBase64(files[i]);
    parts.push(await post<{ items: ReceiptItem[]; totalCents: number | null; ignored?: string[] }>('/api/receipt', { imageBase64, mediaType: 'image/jpeg' }));
  }
  onProgress?.(100, 'Listo');
  return { ...mergeReceipts(parts), perPhoto: parts.map((p) => p.items.length), ignored: parts.flatMap((p) => p.ignored ?? []) };
}
