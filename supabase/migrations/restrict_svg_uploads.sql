-- ============================================================================
-- REELSCOPE — Security Migration (MED-4): Restrict SVG Uploads in Storage
-- Non-destructive migration for existing Supabase projects.
-- Review and run manually in the Supabase SQL Editor after backing up if desired.
-- ============================================================================

-- 1. Remove image/svg+xml from the public reelscope-media bucket allowlist
--    while preserving the 5 MB (5242880 bytes) file size limit.
UPDATE storage.buckets
SET
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/x-icon',
    'image/vnd.microsoft.icon'
  ]
WHERE id = 'reelscope-media';

-- 2. Enforce folder-scoped raster file extensions + non-SVG metadata on INSERT/UPDATE
--    while preserving existing public.is_admin() and folder authorization checks.
DROP POLICY IF EXISTS "reelscope_media_admin_insert" ON storage.objects;
CREATE POLICY "reelscope_media_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (
      (
        (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero')
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'avif')
      )
      OR (
        (storage.foldername(name))[1] = 'brand'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'ico')
      )
    )
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%svg%'
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%xml%'
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%html%'
  );

DROP POLICY IF EXISTS "reelscope_media_admin_update" ON storage.objects;
CREATE POLICY "reelscope_media_admin_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero', 'brand')
  )
  WITH CHECK (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (
      (
        (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero')
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'avif')
      )
      OR (
        (storage.foldername(name))[1] = 'brand'
        AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'ico')
      )
    )
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%svg%'
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%xml%'
    AND COALESCE(lower(metadata->>'mimetype'), '') NOT LIKE '%html%'
  );

-- ----------------------------------------------------------------------------
-- OPTIONAL READ-ONLY AUDIT QUERIES (do not delete existing assets automatically)
-- Run these separately to check if any historical .svg object was ever uploaded:
--
-- SELECT id, name, metadata->>'mimetype' AS mimetype, created_at
-- FROM storage.objects
-- WHERE bucket_id = 'reelscope-media'
--   AND (lower(name) LIKE '%.svg%' OR lower(COALESCE(metadata->>'mimetype', '')) LIKE '%svg%');
--
-- SELECT key, logo_url, logo_storage_path, favicon_url, favicon_storage_path
-- FROM public.brand_settings;
-- ----------------------------------------------------------------------------
