-- Hend Drinks: normalized email uniqueness for social identity matching.
-- Preflight verified there are no case-insensitive duplicate profile emails.
-- This does not delete or rewrite any profile, Auth user, sale, or inventory record.
create unique index if not exists perfis_usuarios_email_lower_uidx
  on public.perfis_usuarios (lower(email));
