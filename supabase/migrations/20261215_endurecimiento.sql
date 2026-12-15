-- QuackPay · endurecimiento (2026-12-15). Aditiva e idempotente.
-- Aplícala ANTES de desplegar el código de esta versión. El código anterior sigue funcionando con ella puesta.

-- ───────────── 1) Platillos compartidos: lo que otro ya pagó contando contigo no se puede bajar ─────────────
-- min_weight: porciones que esta persona tenía marcadas cuando alguien más congeló su parte del mismo platillo.
alter table claims add column if not exists min_weight numeric(6,2);

-- Marca, cambia o quita un platillo dentro del mismo lock del cobro que usan lock_participant y el cierre:
-- nadie puede cambiar sus porciones "en medio" de que otra persona congela.
-- p_release = true: lo pide quien organiza para corregir un error (el servidor valida su token antes de llamar).
create or replace function set_claim(p_participant_id uuid, p_item_id uuid, p_weight integer, p_release boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bill   text;
  v_status text;
  v_locked timestamptz;
  v_qty    integer;
  v_min    numeric;
begin
  select bill_id into v_bill from participants where id = p_participant_id;
  if v_bill is null then raise exception 'PARTICIPANT_NOT_FOUND'; end if;

  select status into v_status from bills where id = v_bill for update;
  if v_status <> 'selecting' then raise exception 'NOT_SELECTING'; end if;

  select locked_at into v_locked from participants where id = p_participant_id;
  if v_locked is not null then raise exception 'ALREADY_LOCKED'; end if;

  select quantity into v_qty from items where id = p_item_id and bill_id = v_bill;
  if v_qty is null then raise exception 'ITEM_NOT_FOUND'; end if;
  -- Nadie puede marcar más porciones que las que trae el ticket (tope general: 20).
  if p_weight is null or p_weight < 0 or p_weight > least(20, v_qty) then raise exception 'BAD_WEIGHT'; end if;

  select min_weight into v_min from claims where participant_id = p_participant_id and item_id = p_item_id;
  if not p_release and v_min is not null and p_weight < v_min then raise exception 'CLAIM_COMMITTED'; end if;

  if p_weight = 0 then
    delete from claims where participant_id = p_participant_id and item_id = p_item_id;
  else
    insert into claims (participant_id, item_id, bill_id, weight) values (p_participant_id, p_item_id, v_bill, p_weight)
    on conflict (participant_id, item_id) do update
      set weight = excluded.weight, min_weight = case when p_release then null else claims.min_weight end;
  end if;
end;
$$;
revoke execute on function set_claim(uuid, uuid, integer, boolean) from public, anon, authenticated;

-- Igual que antes, y además compromete las porciones de quienes comparten los platillos que se acaban de congelar.
create or replace function lock_participant(
  p_participant_id uuid,
  p_portions       jsonb,     -- [{ "item_id": uuid, "cents": int }]
  p_amount_cents   integer,   -- subtotal + propina
  p_snapshot       text       -- huella calculada por lockSnapshot() en lib/split.ts
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bill text;
  v_status  text;
  v_locked  timestamptz;
  v_org     boolean;
  v_snap    text;
begin
  select bill_id into v_bill from participants where id = p_participant_id;
  if v_bill is null then raise exception 'PARTICIPANT_NOT_FOUND'; end if;

  -- Lock por cobro: serializa congelados simultáneos, cambios de platillos y el cierre.
  select status into v_status from bills where id = v_bill for update;
  if v_status <> 'selecting' then raise exception 'NOT_SELECTING'; end if;

  select locked_at, is_organizer into v_locked, v_org from participants where id = p_participant_id;
  if v_org then raise exception 'ORGANIZER_CANNOT_LOCK'; end if;
  if v_locked is not null then raise exception 'ALREADY_LOCKED'; end if;

  -- Misma huella que lockSnapshot(): por platillo marcado (orden por item_id)
  --   item_id|suma congelada|participant_id:weight,... (solo claimants sin congelar, orden por participant_id)
  select coalesce(string_agg(s.line, ';' order by s.item_id), '') into v_snap
  from (
    select mine.item_id,
           mine.item_id::text || '|' ||
           (select coalesce(sum(c2.locked_cents), 0) from claims c2 where c2.item_id = mine.item_id)::text || '|' ||
           coalesce((
             select string_agg(c3.participant_id::text || ':' || to_char(c3.weight, 'FM9999990.00'), ',' order by c3.participant_id)
             from claims c3 join participants p3 on p3.id = c3.participant_id
             where c3.item_id = mine.item_id and p3.locked_at is null
           ), '') as line
    from claims mine
    where mine.participant_id = p_participant_id
  ) s;
  if v_snap is distinct from p_snapshot then raise exception 'LOCK_CONFLICT'; end if;

  update claims c set locked_cents = (x->>'cents')::integer
  from jsonb_array_elements(p_portions) x
  where c.participant_id = p_participant_id and c.item_id = (x->>'item_id')::uuid;

  update participants set locked_at = now(), amount_cents = p_amount_cents where id = p_participant_id;

  -- Su monto se calculó contando las porciones de los demás: desde aquí solo pueden subir, no bajar.
  update claims c set min_weight = greatest(coalesce(c.min_weight, 0), c.weight)
  from participants p
  where p.id = c.participant_id and p.locked_at is null
    and c.item_id in (select (x->>'item_id')::uuid from jsonb_array_elements(p_portions) x);
end;
$$;
revoke execute on function lock_participant(uuid, jsonb, integer, text) from public, anon, authenticated;

-- ───────────── 2) QR de mesa con clave ─────────────
-- Secreto del restaurante: de aquí sale la clave de cada mesa (/mesa/<slug>/<mesa>?k=…).
alter table hosts add column if not exists table_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

-- ───────────── 3) Prueba del centavo: solo verifica si la CLABE coincide ─────────────
-- p_match true  → verificado y amarrado a esa CLABE.
-- p_match false → pagó desde otra cuenta (mismatch).
-- p_match null  → el banco no informó la CLABE: NO verifica (failed).
create or replace function confirm_clabe_verification(p_id uuid, p_match boolean, p_paid_last4 text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_host uuid; v_hash text;
begin
  if p_match is not true then
    update clabe_verifications set status = case when p_match is false then 'mismatch' else 'failed' end, paid_last4 = p_paid_last4
     where id = p_id and status = 'pending';
    return false;
  end if;
  update clabe_verifications set status = 'verified', verified_at = now(), paid_last4 = p_paid_last4
   where id = p_id and status = 'pending'
  returning host_id, clabe_hash into v_host, v_hash;
  if v_host is null then return false; end if;
  update hosts set phone_verified_at = coalesce(phone_verified_at, now()), verified_via = 'clabe_qr', verified_clabe_hash = v_hash
   where id = v_host;
  return true;
end $$;
revoke execute on function confirm_clabe_verification(uuid, boolean, text) from public, anon, authenticated;
