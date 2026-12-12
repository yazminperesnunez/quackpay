-- QuackPay · verificación de restaurantes con un centavo pagado por QR (2026-12-12). Aditiva e idempotente.
-- El restaurante paga $0.01 escaneando un QR con la app de su banco; pey nos dice desde qué CLABE se pagó y la
-- comparamos con la que quiere registrar. Solo guardamos un hash de la CLABE (nunca los 18 dígitos).

alter table hosts add column if not exists verified_via text check (verified_via in ('phone', 'clabe_qr'));
alter table hosts add column if not exists verified_clabe_hash text;   -- la CLABE que demostró controlar (hash)
update hosts set verified_via = 'phone' where phone_verified_at is not null and verified_via is null;

create table if not exists clabe_verifications (
  id           uuid primary key default gen_random_uuid(),
  host_id      uuid not null references hosts(id) on delete cascade,
  clabe_hash   text not null,
  clabe_last4  text not null,
  pey_id       text,                       -- id del QR de $0.01
  status       text not null default 'pending' check (status in ('pending', 'verified', 'mismatch', 'failed')),
  paid_last4   text,                       -- últimos 4 de la CLABE desde la que se pagó (para el mensaje)
  created_at   timestamptz not null default now(),
  verified_at  timestamptz
);
create index if not exists clabe_verifications_host_idx on clabe_verifications(host_id, created_at desc);
alter table clabe_verifications enable row level security;
revoke all on table clabe_verifications from anon, authenticated;

-- Marca verificado de forma atómica (el webhook y la consulta manual pueden llegar a la vez).
-- p_match = false: se pagó, pero desde otra CLABE (o pey no mandó la CLABE: p_match null cuenta como verificado sin candado).
create or replace function confirm_clabe_verification(p_id uuid, p_match boolean, p_paid_last4 text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_host uuid; v_hash text;
begin
  if p_match is false then
    update clabe_verifications set status = 'mismatch', paid_last4 = p_paid_last4 where id = p_id and status = 'pending';
    return false;
  end if;
  update clabe_verifications set status = 'verified', verified_at = now(), paid_last4 = p_paid_last4
   where id = p_id and status = 'pending'
  returning host_id, clabe_hash into v_host, v_hash;
  if v_host is null then return false; end if;
  update hosts set phone_verified_at = coalesce(phone_verified_at, now()), verified_via = 'clabe_qr',
                   verified_clabe_hash = case when p_match then v_hash else null end
   where id = v_host;
  return true;
end $$;
revoke execute on function confirm_clabe_verification(uuid, boolean, text) from public, anon, authenticated;
