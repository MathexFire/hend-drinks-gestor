-- Expose the narrowly permissioned RPC through PostgREST for the service-role Edge Function.
create or replace function public.create_hend_social_profile(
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
    select 1 from private.hend_auth_bootstrap_admin_slots occupied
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
    lower(trim(p_email)), v_cargo, v_status, p_auth_user_id, null, false
  )
  returning * into v_profile;

  if v_slot is not null then
    insert into private.hend_auth_bootstrap_admin_slots (slot_no, profile_id)
    values (v_slot, v_profile.id);
  end if;

  return jsonb_build_object(
    'id', v_profile.id,
    'nome', v_profile.nome,
    'email', v_profile.email,
    'cargo', v_profile.cargo,
    'status', v_profile.status,
    'is_owner', v_profile.is_owner,
    'auth_user_id', v_profile.auth_user_id
  );
end;
$$;

revoke all on function public.create_hend_social_profile(text, text, uuid) from public, anon, authenticated;
grant execute on function public.create_hend_social_profile(text, text, uuid) to service_role;
