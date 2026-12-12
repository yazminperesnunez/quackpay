import { handle, json } from '@/lib/http';
import { requireHost } from '@/lib/hosts';
import { simulateClabeVerification } from '@/lib/clabe-verify';

export const runtime = 'nodejs';

/** Solo en modo demo: simula que el centavo se pagó. */
export const POST = handle(async (req: Request) => {
  const host = await requireHost(req);
  return json(await simulateClabeVerification(host));
});
