-- Hend Drinks: reserve exactly two bootstrap ADM registrations.
-- Existing active ADM profiles occupy the initial slots; no business/profile data is rewritten.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.hend_auth_bootstrap_admin_slots (
  slot_no smallint primary key check (slot_no in (1, 2)),
  profile_id uuid not null unique,
  assigned_at timestamptz not null default now()
);

revoke all on private.hend_auth_bootstrap_admin_slots from public, anon, authenticated, service_role;

-- Preserve the two ADM profiles already present in Hend Drinks.
insert into private.hend_auth_bootstrap_admin_slots (slot_no, profile_id)
select row_number() over (order by created_at, id)::smallint, id
from public.perfis_usuarios
where upper(coalesce(cargo, '')) = 'ADM'
  and lower(coalesce(status, '')) = 'ativo'
order by created_at, id
limit 2
on conflict (slot_no) do nothing;

create or replace function private.create_hend_social_profile(
  p_nome text,
  p_email text,
  p_auth_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot smallint;
  v_cargo text;
  v_status text;
  v_profile public.perfis_usuarios%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('hend_drinks_bootstrap_admin_slots', 0));

  select candidate.slot_no
    into v_slot
  from (values (1::smallint), (2::smallint)) as candidate(slot_no)
  where not exists (
    select 1
    from private.hend_auth_bootstrap_admin_slots occupied
    where occupied.slot_no = candidate.slot_no
  )
  order by candidate.slot_no
  limit 1;

  if v_slot is not null then
    v_cargo := 'ADM';
    v_status := 'ativo';
  else
    v_cargo := 'Vendedor';
    v_status := 'pendente';
  end if;

  insert into public.perfis_usuarios (
    nome, email, cargo, status, auth_user_id, senha, is_owner
  )
  values (
    left(coalesce(nullif(trim(p_nome), ''), split_part(lower(trim(p_email)), '@', 1)), 120),
    lower(trim(p_email)),
    v_cargo,
    v_status,
    p_auth_user_id,
    null,
    false
  )
  returning * into v_profile;

  if v_slot is not null then
    insert into private.hend_auth_bootstrap_admin_slots (slot_no, profile_id)
    values (v_slot, v_profile.id);
  end if;

  return to_jsonb(v_profile);
end;
$$;

revoke all on function private.create_hend_social_profile(text, text, uuid) from public, anon, authenticated;
grant execute on function private.create_hend_social_profile(text, text, uuid) to service_role;
