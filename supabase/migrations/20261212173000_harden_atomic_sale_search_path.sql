-- Harden the SECURITY DEFINER sale RPC against search_path object shadowing.
-- All application tables and auth.uid() are schema-qualified in the function body.
alter function public.hend_register_sale(uuid, numeric, text, jsonb)
  set search_path = '';
