-- ============================================================================
-- REELSCOPE — Security Migration (LOW-3): Harden Content Table Privileges
-- Adds explicit SQL table privilege restrictions alongside Row Level Security
-- (RLS) on all public content tables. Safe and idempotent for existing DBs.
-- Review and run manually in the Supabase SQL Editor.
-- ============================================================================

-- 1. Core public content tables:
--    - Revoke write and TRUNCATE privileges from PUBLIC and anon.
--    - Revoke TRUNCATE from authenticated users.
--    - Preserve public SELECT for anon (still governed by published-only RLS).
--    - Preserve SELECT, INSERT, UPDATE, DELETE for authenticated (governed by is_admin() RLS).
--    - Leaves service_role, auth.*, storage.*, sequences, triggers, and public.is_admin() untouched.

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.categories FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.categories FROM anon;
REVOKE TRUNCATE ON TABLE public.categories FROM authenticated;
GRANT SELECT ON TABLE public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.categories TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.movies FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.movies FROM anon;
REVOKE TRUNCATE ON TABLE public.movies FROM authenticated;
GRANT SELECT ON TABLE public.movies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.movies TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.series FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.series FROM anon;
REVOKE TRUNCATE ON TABLE public.series FROM authenticated;
GRANT SELECT ON TABLE public.series TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.series TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.bongo_movies FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.bongo_movies FROM anon;
REVOKE TRUNCATE ON TABLE public.bongo_movies FROM authenticated;
GRANT SELECT ON TABLE public.bongo_movies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bongo_movies TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.articles FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.articles FROM anon;
REVOKE TRUNCATE ON TABLE public.articles FROM authenticated;
GRANT SELECT ON TABLE public.articles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.articles TO authenticated;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.featured_content FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.featured_content FROM anon;
REVOKE TRUNCATE ON TABLE public.featured_content FROM authenticated;
GRANT SELECT ON TABLE public.featured_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.featured_content TO authenticated;

-- 2. Brand Identity settings table (conditional for projects created before brand_identity.sql):
DO $$
BEGIN
  IF to_regclass('public.brand_settings') IS NOT NULL THEN
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.brand_settings FROM PUBLIC';
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.brand_settings FROM anon';
    EXECUTE 'REVOKE TRUNCATE ON TABLE public.brand_settings FROM authenticated';
    EXECUTE 'GRANT SELECT ON TABLE public.brand_settings TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_settings TO authenticated';
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- OPTIONAL READ-ONLY VERIFICATION QUERIES (run separately in SQL Editor):
--
-- SELECT
--   t.table_name,
--   has_table_privilege('anon', 'public.' || t.table_name, 'SELECT') AS anon_select,
--   has_table_privilege('anon', 'public.' || t.table_name, 'INSERT') AS anon_insert,
--   has_table_privilege('anon', 'public.' || t.table_name, 'UPDATE') AS anon_update,
--   has_table_privilege('anon', 'public.' || t.table_name, 'DELETE') AS anon_delete,
--   has_table_privilege('anon', 'public.' || t.table_name, 'TRUNCATE') AS anon_truncate,
--   has_table_privilege('authenticated', 'public.' || t.table_name, 'SELECT') AS auth_select,
--   has_table_privilege('authenticated', 'public.' || t.table_name, 'INSERT') AS auth_insert,
--   has_table_privilege('authenticated', 'public.' || t.table_name, 'UPDATE') AS auth_update,
--   has_table_privilege('authenticated', 'public.' || t.table_name, 'DELETE') AS auth_delete,
--   has_table_privilege('authenticated', 'public.' || t.table_name, 'TRUNCATE') AS auth_truncate
-- FROM information_schema.tables t
-- WHERE t.table_schema = 'public'
--   AND t.table_name IN (
--     'categories', 'movies', 'series', 'bongo_movies',
--     'articles', 'featured_content', 'brand_settings', 'admin_users'
--   )
-- ORDER BY t.table_name;
--
-- SELECT grantee, table_name, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE table_schema = 'public'
--   AND grantee IN ('PUBLIC', 'anon', 'authenticated')
-- ORDER BY table_name, grantee, privilege_type;
-- ----------------------------------------------------------------------------
