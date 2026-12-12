-- The callable RPC lives in public with EXECUTE restricted to service_role.
drop function if exists private.create_hend_social_profile(text, text, uuid);
