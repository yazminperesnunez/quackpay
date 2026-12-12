import { handle, json, readJson } from '@/lib/http';
import { requireHost } from '@/lib/hosts';
import { startClabeVerification } from '@/lib/clabe-verify';

export const runtime = 'nodejs';

/** Restaurantes: genera el QR de $0.01 que pagan desde la cuenta que van a registrar. */
export const POST = handle(async (req: Request) => {
  const host = await requireHost(req);
  const body = await readJson<{ clabe?: string }>(req);
  return json(await startClabeVerification(host, body.clabe ?? ''));
});
