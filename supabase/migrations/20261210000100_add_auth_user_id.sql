-- Hend Drinks: vínculo opcional entre perfil legado e Supabase Auth.
-- MIGRAÇÃO ADITIVA: não cria usuários, não altera senhas/perfis/vendas e não ativa RLS.
-- Revisar backup e aplicar somente em ambiente controlado antes de migrar contas.

begin;

alter table public.perfis_usuarios
  add column if not exists auth_user_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'perfis_usuarios_auth_user_id_fkey'
      and conrelid = 'public.perfis_usuarios'::regclass
  ) then
    alter table public.perfis_usuarios
      add constraint perfis_usuarios_auth_user_id_fkey
      foreign key (auth_user_id)
      references auth.users (id)
      on delete restrict;
  end if;
end
$$;

create unique index if not exists perfis_usuarios_auth_user_id_uidx
  on public.perfis_usuarios (auth_user_id)
  where auth_user_id is not null;

comment on column public.perfis_usuarios.auth_user_id is
  'Vínculo opcional ao usuário Supabase Auth; manter public.perfis_usuarios.id como identificador legado/histórico.';

commit;
