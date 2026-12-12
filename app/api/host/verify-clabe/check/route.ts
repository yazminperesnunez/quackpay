import { handle, json } from '@/lib/http';
import { requireHost } from '@/lib/hosts';
import { checkClabeVerification } from '@/lib/clabe-verify';
import { MIN, enforce } from '@/lib/rate-limit';

export const runtime = 'nodejs';

/** ¿Ya pagaron el centavo? ¿Desde la misma CLABE? (respaldo del webhook; la pantalla consulta cada pocos segundos). */
export const POST = handle(async (req: Request) => {
  const host = await requireHost(req);
  await enforce([{ key: `verify-clabe-check:${host.id}`, max: 30, windowSec: MIN }]);
  return json(await checkClabeVerification(host));
});
