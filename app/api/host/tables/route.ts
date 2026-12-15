import { handle, json, readJson } from '@/lib/http';
import { requireHost, setTables, tableLinks, toPublic } from '@/lib/hosts';

export const runtime = 'nodejs';

export const dynamic = 'force-dynamic';

/** Restaurante: las ligas de sus QR de mesa (con su clave). Solo con la sesión del propio restaurante. */
export const GET = handle(async (req: Request) => json({ tables: tableLinks(await requireHost(req)) }));

/** Restaurante: número de mesas (para generar sus QR fijos). */
export const POST = handle(async (req: Request) => {
  const host = await requireHost(req);
  const { count } = await readJson<{ count?: number }>(req);
  return json({ host: toPublic(await setTables(host, Number(count))) });
});
