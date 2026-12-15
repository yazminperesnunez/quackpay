import { db } from '@/lib/supabase-server';
import { handle, json } from '@/lib/http';
import { requireAdmin } from '@/lib/participant-auth';
import { inviteCode } from '@/lib/derived-keys';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** Ligas personales (solo para quien organiza, header x-admin-token): una por persona, para que nadie entre como otro. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const secrets = await requireAdmin(req, id);
  const { data, error } = await db().from('participants').select('id').eq('bill_id', id).eq('is_organizer', false);
  if (error) throw error;
  return json({ invites: Object.fromEntries((data ?? []).map((p) => [p.id, inviteCode(secrets.admin_token, p.id as string)])) });
});
