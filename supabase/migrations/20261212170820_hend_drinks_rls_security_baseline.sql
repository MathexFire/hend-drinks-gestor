-- Hend Drinks | Security baseline
-- Migration version: 20261212170820
-- Purpose: enable RLS and replace unrestricted public policies.
-- Existing business rows are preserved. No business data is deleted or rewritten.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.current_active_profile_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p.id
  from public.perfis_usuarios p
  where p.auth_user_id = (select auth.uid())
    and lower(p.status) = 'ativo'
  limit 1
$$;

create or replace function private.is_active_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.perfis_usuarios p
    where p.auth_user_id = (select auth.uid())
      and lower(p.status) = 'ativo'
      and upper(p.cargo) = 'ADM'
  )
$$;

revoke all on function private.current_active_profile_id() from public, anon;
revoke all on function private.is_active_admin() from public, anon;
grant execute on function private.current_active_profile_id() to authenticated;
grant execute on function private.is_active_admin() to authenticated;

create or replace function private.guard_profile_sensitive_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if auth.uid() is not null
     and old.auth_user_id = auth.uid()
     and not private.is_active_admin() then
    if new.cargo is distinct from old.cargo
       or new.status is distinct from old.status
       or new.is_owner is distinct from old.is_owner
       or new.auth_user_id is distinct from old.auth_user_id
       or new.id is distinct from old.id
       or new.senha is distinct from old.senha then
      raise exception 'Você não tem permissão para alterar campos protegidos da conta.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_sensitive_fields on public.perfis_usuarios;
create trigger trg_guard_profile_sensitive_fields
before update on public.perfis_usuarios
for each row execute function private.guard_profile_sensitive_fields();

drop policy if exists "Acesso Livre Despesas" on public.despesas_extras;
drop policy if exists "Acesso Livre Usuarios" on public.perfis_usuarios;
drop policy if exists "Acesso Livre Produtos" on public.produtos;
drop policy if exists "Acesso Livre Vendas" on public.vendas;

revoke all on table public.perfis_usuarios from anon, authenticated;
grant select (id, nome, email, cargo, status, created_at, is_owner, auth_user_id)
  on public.perfis_usuarios to authenticated;
grant update (nome, email, cargo, status)
  on public.perfis_usuarios to authenticated;

revoke all on table public.produtos from anon, authenticated;
grant select, insert, update, delete on public.produtos to authenticated;

revoke all on table public.vendas from anon, authenticated;
grant select on public.vendas to authenticated;

revoke all on table public.despesas_extras from anon, authenticated;
grant select, insert, update, delete on public.despesas_extras to authenticated;

revoke all on table public.solicitacoes_exclusao from anon, authenticated;
grant select, insert, update on public.solicitacoes_exclusao to authenticated;

alter table public.perfis_usuarios enable row level security;
create policy "profiles_select_self_or_admin"
on public.perfis_usuarios for select to authenticated
using (auth_user_id = (select auth.uid()) or (select private.is_active_admin()));
create policy "profiles_update_self_or_admin"
on public.perfis_usuarios for update to authenticated
using (auth_user_id = (select auth.uid()) or (select private.is_active_admin()))
with check (auth_user_id = (select auth.uid()) or (select private.is_active_admin()));

alter table public.produtos enable row level security;
create policy "products_read_active_users"
on public.produtos for select to authenticated
using ((select private.current_active_profile_id()) is not null);
create policy "products_admin_insert"
on public.produtos for insert to authenticated
with check ((select private.is_active_admin()));
create policy "products_admin_update"
on public.produtos for update to authenticated
using ((select private.is_active_admin()))
with check ((select private.is_active_admin()));
create policy "products_admin_delete"
on public.produtos for delete to authenticated
using ((select private.is_active_admin()));

alter table public.vendas enable row level security;
create policy "sales_read_own_or_admin"
on public.vendas for select to authenticated
using (
  (select private.is_active_admin())
  or vendedor_id = (select private.current_active_profile_id())::text
);

alter table public.despesas_extras enable row level security;
create policy "expenses_admin_all"
on public.despesas_extras for all to authenticated
using ((select private.is_active_admin()))
with check ((select private.is_active_admin()));

alter table public.solicitacoes_exclusao enable row level security;
create policy "deletion_requests_read_owner_or_admin"
on public.solicitacoes_exclusao for select to authenticated
using (
  user_id = (select private.current_active_profile_id())
  or (select private.is_active_admin())
);
create policy "deletion_requests_create_owner"
on public.solicitacoes_exclusao for insert to authenticated
with check (
  user_id = (select private.current_active_profile_id())
  and lower(status) in ('pendente', 'pending')
);
create policy "deletion_requests_admin_update"
on public.solicitacoes_exclusao for update to authenticated
using ((select private.is_active_admin()))
with check ((select private.is_active_admin()));

commit;
