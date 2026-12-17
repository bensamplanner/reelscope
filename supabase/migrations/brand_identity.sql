-- ============================================================================
-- REELSCOPE — Brand Identity Migration (Non-Destructive)
-- Run in the Supabase SQL Editor on existing projects.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.brand_settings (
  key text PRIMARY KEY DEFAULT 'primary' CHECK (key = 'primary'),
  site_name text NOT NULL DEFAULT 'REELSCOPE',
  tagline text NOT NULL DEFAULT 'SEE BEYOND THE SCREEN.',
  logo_url text,
  logo_storage_path text,
  favicon_url text,
  favicon_storage_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.brand_settings (key, site_name, tagline, is_active)
VALUES ('primary', 'REELSCOPE', 'SEE BEYOND THE SCREEN.', true)
ON CONFLICT (key) DO NOTHING;

DROP TRIGGER IF EXISTS trg_brand_settings_updated_at ON public.brand_settings;
CREATE TRIGGER trg_brand_settings_updated_at
  BEFORE UPDATE ON public.brand_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.brand_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "brand_settings_public_read_active" ON public.brand_settings;
CREATE POLICY "brand_settings_public_read_active"
  ON public.brand_settings FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_insert" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_insert"
  ON public.brand_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_update" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_update"
  ON public.brand_settings FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_delete" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_delete"
  ON public.brand_settings FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Extend reelscope-media bucket to allow transparent SVG/ICO brand assets
-- and authorize admin writes into the dedicated brand/ folder.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/svg+xml',
  'image/x-icon',
  'image/vnd.microsoft.icon'
]
WHERE id = 'reelscope-media';

DROP POLICY IF EXISTS "reelscope_media_admin_insert" ON storage.objects;
CREATE POLICY "reelscope_media_admin_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero', 'brand')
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
    AND (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero', 'brand')
  );

DROP POLICY IF EXISTS "reelscope_media_admin_delete" ON storage.objects;
CREATE POLICY "reelscope_media_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero', 'brand')
  );
