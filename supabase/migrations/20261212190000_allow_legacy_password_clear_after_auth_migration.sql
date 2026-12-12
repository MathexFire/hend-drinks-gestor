-- HEND DRINKS
-- Permite que hend-auth-bridge remova a senha legada após criar o usuário
-- no Supabase Auth. A coluna continua inacessível ao cliente via RLS/grants.
-- Aplicada no projeto Supabase em 2026-12-12.

alter table public.perfis_usuarios
  alter column senha drop not null;
