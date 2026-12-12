-- Allow the frontend to update only the profile fields used by approved workflows.
-- RLS policies still restrict rows; the guard trigger blocks self-service changes
-- to role, status, ownership, Auth linkage and the legacy password field.
GRANT UPDATE (nome, email, cargo, status, is_owner)
ON TABLE public.perfis_usuarios TO authenticated;
