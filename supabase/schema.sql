-- ============================================================================
-- REELSCOPE — Supabase PostgreSQL Schema, Indexes, Triggers, RLS & Storage
-- Run in the Supabase SQL Editor (Project -> SQL Editor -> New Query).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Trigger Helper Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_article_published_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.published_at IS NULL THEN
    NEW.published_at = now();
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Admin Allowlist & Authorization Function
--    Admins must be created manually in Supabase Auth, then inserted here.
--    There is no public registration or self-service admin enrollment.
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- Defense-in-depth table privileges on admin_users:
-- Unauthenticated visitors (anon) have zero access; authenticated non-admins
-- cannot mutate admin_users and receive 0 rows under RLS.
REVOKE ALL ON TABLE public.admin_users FROM PUBLIC;
REVOKE ALL ON TABLE public.admin_users FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.admin_users FROM authenticated;
GRANT SELECT ON TABLE public.admin_users TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Core Content Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  type text NOT NULL CHECK (type IN ('genre', 'article_category')),
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.movies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id integer UNIQUE,
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  release_year integer CHECK (release_year IS NULL OR (release_year >= 1888 AND release_year <= 2100)),
  release_date date,
  runtime_minutes integer CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),
  director text,
  synopsis text,
  genres text[] NOT NULL DEFAULT '{}'::text[],
  tmdb_poster_url text,
  custom_poster_url text,
  backdrop_url text,
  streaming_links jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(streaming_links) = 'array'),
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  trending_rank integer,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id integer UNIQUE,
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  release_year integer CHECK (release_year IS NULL OR (release_year >= 1928 AND release_year <= 2100)),
  end_year integer CHECK (end_year IS NULL OR (end_year >= 1928 AND end_year <= 2100)),
  seasons_count integer CHECK (seasons_count IS NULL OR seasons_count >= 1),
  season_notes text,
  creator text,
  synopsis text,
  genres text[] NOT NULL DEFAULT '{}'::text[],
  tmdb_poster_url text,
  custom_poster_url text,
  backdrop_url text,
  streaming_links jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(streaming_links) = 'array'),
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bongo_movies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id integer UNIQUE,
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  release_year integer CHECK (release_year IS NULL OR (release_year >= 1960 AND release_year <= 2100)),
  release_date date,
  runtime_minutes integer CHECK (runtime_minutes IS NULL OR runtime_minutes > 0),
  director text,
  language text NOT NULL DEFAULT 'Swahili',
  synopsis text,
  cultural_note text,
  genres text[] NOT NULL DEFAULT '{}'::text[],
  tmdb_poster_url text,
  custom_poster_url text,
  backdrop_url text,
  streaming_links jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(streaming_links) = 'array'),
  is_featured boolean NOT NULL DEFAULT false,
  is_trending boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  subtitle text,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  excerpt text,
  content text NOT NULL DEFAULT '',
  cover_image_url text,
  cover_caption text,
  author_name text NOT NULL DEFAULT 'ReelScope Editorial',
  reading_time_minutes integer CHECK (reading_time_minutes IS NULL OR reading_time_minutes > 0),
  movie_id uuid REFERENCES public.movies(id) ON DELETE SET NULL,
  series_id uuid REFERENCES public.series(id) ON DELETE SET NULL,
  bongo_movie_id uuid REFERENCES public.bongo_movies(id) ON DELETE SET NULL,
  is_featured boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT articles_single_subject_chk CHECK (num_nonnulls(movie_id, series_id, bongo_movie_id) <= 1)
);

CREATE TABLE IF NOT EXISTS public.featured_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_key text UNIQUE NOT NULL,
  title text,
  subtitle text,
  media_url text,
  cta_label text,
  cta_url text,
  target_type text CHECK (target_type IS NULL OR target_type IN ('movie', 'series', 'bongo_movie', 'article', 'custom')),
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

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

-- ----------------------------------------------------------------------------
-- 4. Performance Indexes
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_categories_type_sort
  ON public.categories (type, sort_order, name);

CREATE INDEX IF NOT EXISTS idx_movies_public_query
  ON public.movies (status, is_trending, trending_rank, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_movies_featured
  ON public.movies (status, is_featured, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_movies_genres_gin
  ON public.movies USING gin (genres);

CREATE INDEX IF NOT EXISTS idx_series_public_query
  ON public.series (status, is_featured, is_trending, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_series_genres_gin
  ON public.series USING gin (genres);

CREATE INDEX IF NOT EXISTS idx_bongo_public_query
  ON public.bongo_movies (status, is_featured, is_trending, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bongo_genres_gin
  ON public.bongo_movies USING gin (genres);

CREATE INDEX IF NOT EXISTS idx_articles_public_query
  ON public.articles (status, published_at DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_articles_category
  ON public.articles (category_id, status);

CREATE INDEX IF NOT EXISTS idx_articles_movie
  ON public.articles (movie_id) WHERE movie_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_articles_series
  ON public.articles (series_id) WHERE series_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_articles_bongo
  ON public.articles (bongo_movie_id) WHERE bongo_movie_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_featured_content_slot_active
  ON public.featured_content (slot_key, is_active);

-- ----------------------------------------------------------------------------
-- 5. Triggers
-- ----------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trg_movies_updated_at ON public.movies;
CREATE TRIGGER trg_movies_updated_at
  BEFORE UPDATE ON public.movies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_series_updated_at ON public.series;
CREATE TRIGGER trg_series_updated_at
  BEFORE UPDATE ON public.series
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_bongo_movies_updated_at ON public.bongo_movies;
CREATE TRIGGER trg_bongo_movies_updated_at
  BEFORE UPDATE ON public.bongo_movies
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_articles_updated_at ON public.articles;
CREATE TRIGGER trg_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_articles_published_at ON public.articles;
CREATE TRIGGER trg_articles_published_at
  BEFORE INSERT OR UPDATE OF status ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.set_article_published_at();

DROP TRIGGER IF EXISTS trg_featured_content_updated_at ON public.featured_content;
CREATE TRIGGER trg_featured_content_updated_at
  BEFORE UPDATE ON public.featured_content
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_brand_settings_updated_at ON public.brand_settings;
CREATE TRIGGER trg_brand_settings_updated_at
  BEFORE UPDATE ON public.brand_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
--    Public visitors: read-only access to published content only.
--    Drafts & all write operations: restricted strictly to public.is_admin().
-- ----------------------------------------------------------------------------

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bongo_movies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.featured_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_settings ENABLE ROW LEVEL SECURITY;

-- admin_users: no public or authenticated writes; unauthenticated users have zero access;
-- authenticated users can only check their own membership row (returns 0 rows if not an admin).
DROP POLICY IF EXISTS "admin_users_self_or_admin_select" ON public.admin_users;
DROP POLICY IF EXISTS "admin_users_self_select" ON public.admin_users;
CREATE POLICY "admin_users_self_select"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- categories
DROP POLICY IF EXISTS "categories_public_select" ON public.categories;
CREATE POLICY "categories_public_select"
  ON public.categories FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "categories_admin_insert" ON public.categories;
CREATE POLICY "categories_admin_insert"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_update" ON public.categories;
CREATE POLICY "categories_admin_update"
  ON public.categories FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "categories_admin_delete" ON public.categories;
CREATE POLICY "categories_admin_delete"
  ON public.categories FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- movies
DROP POLICY IF EXISTS "movies_public_read_published" ON public.movies;
CREATE POLICY "movies_public_read_published"
  ON public.movies FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "movies_admin_insert" ON public.movies;
CREATE POLICY "movies_admin_insert"
  ON public.movies FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "movies_admin_update" ON public.movies;
CREATE POLICY "movies_admin_update"
  ON public.movies FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "movies_admin_delete" ON public.movies;
CREATE POLICY "movies_admin_delete"
  ON public.movies FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- series
DROP POLICY IF EXISTS "series_public_read_published" ON public.series;
CREATE POLICY "series_public_read_published"
  ON public.series FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "series_admin_insert" ON public.series;
CREATE POLICY "series_admin_insert"
  ON public.series FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "series_admin_update" ON public.series;
CREATE POLICY "series_admin_update"
  ON public.series FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "series_admin_delete" ON public.series;
CREATE POLICY "series_admin_delete"
  ON public.series FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- bongo_movies
DROP POLICY IF EXISTS "bongo_movies_public_read_published" ON public.bongo_movies;
CREATE POLICY "bongo_movies_public_read_published"
  ON public.bongo_movies FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "bongo_movies_admin_insert" ON public.bongo_movies;
CREATE POLICY "bongo_movies_admin_insert"
  ON public.bongo_movies FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "bongo_movies_admin_update" ON public.bongo_movies;
CREATE POLICY "bongo_movies_admin_update"
  ON public.bongo_movies FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "bongo_movies_admin_delete" ON public.bongo_movies;
CREATE POLICY "bongo_movies_admin_delete"
  ON public.bongo_movies FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- articles
DROP POLICY IF EXISTS "articles_public_read_published" ON public.articles;
CREATE POLICY "articles_public_read_published"
  ON public.articles FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "articles_admin_insert" ON public.articles;
CREATE POLICY "articles_admin_insert"
  ON public.articles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "articles_admin_update" ON public.articles;
CREATE POLICY "articles_admin_update"
  ON public.articles FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "articles_admin_delete" ON public.articles;
CREATE POLICY "articles_admin_delete"
  ON public.articles FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- featured_content
DROP POLICY IF EXISTS "featured_content_public_read_active" ON public.featured_content;
CREATE POLICY "featured_content_public_read_active"
  ON public.featured_content FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "featured_content_admin_insert" ON public.featured_content;
CREATE POLICY "featured_content_admin_insert"
  ON public.featured_content FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "featured_content_admin_update" ON public.featured_content;
CREATE POLICY "featured_content_admin_update"
  ON public.featured_content FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "featured_content_admin_delete" ON public.featured_content;
CREATE POLICY "featured_content_admin_delete"
  ON public.featured_content FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- brand_settings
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

-- Defense-in-depth table privileges on public content tables (LOW-3):
-- Unauthenticated visitors (anon) & PUBLIC cannot INSERT/UPDATE/DELETE/TRUNCATE
-- even outside RLS; authenticated retains CRUD subject to public.is_admin() RLS,
-- without TRUNCATE privilege.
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

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.brand_settings FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.brand_settings FROM anon;
REVOKE TRUNCATE ON TABLE public.brand_settings FROM authenticated;
GRANT SELECT ON TABLE public.brand_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.brand_settings TO authenticated;

-- ----------------------------------------------------------------------------
-- 7. Supabase Storage Bucket & Policies (reelscope-media)
--    Public read for published posters & article images; admin-only writes.
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reelscope-media',
  'reelscope-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/x-icon', 'image/vnd.microsoft.icon']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "reelscope_media_public_read" ON storage.objects;
CREATE POLICY "reelscope_media_public_read"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'reelscope-media');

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

DROP POLICY IF EXISTS "reelscope_media_admin_delete" ON storage.objects;
CREATE POLICY "reelscope_media_admin_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'reelscope-media'
    AND public.is_admin()
    AND (storage.foldername(name))[1] IN ('posters', 'backdrops', 'articles', 'hero', 'brand')
  );
