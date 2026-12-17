/**
 * ReelScope Supabase Client & Public Read Queries
 * Uses only the public anon key. Write operations are restricted by Supabase RLS.
 */

import { getRuntimeConfig } from './config.js';

let supabaseInstance = null;

export async function getSupabaseClient() {
  const config = await getRuntimeConfig();
  if (!config.configured) {
    return null;
  }

  if (supabaseInstance) {
    return supabaseInstance;
  }

  const { createClient } = await import('./vendor/supabase-js.esm.js');

  supabaseInstance = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return supabaseInstance;
}

/**
 * Resolves the effective poster image URL.
 * Local uploads (custom_poster_url) override TMDB posters.
 */
export function resolvePosterUrl(item) {
  if (!item) return '';
  return item.custom_poster_url || item.tmdb_poster_url || '';
}

const MAX_SEARCH_LENGTH = 100;
const ALLOWED_SEARCH_FIELDS = Object.freeze({
  movies: Object.freeze(['title', 'synopsis', 'director']),
  series: Object.freeze(['title', 'synopsis', 'creator']),
  bongo_movies: Object.freeze(['title', 'synopsis', 'director']),
  articles: Object.freeze(['title', 'subtitle', 'excerpt']),
});

/**
 * Normalizes and strictly allowlists search input for safe use inside PostgREST filters.
 * Preserves Unicode letters/numbers, spaces, apostrophes, hyphens, colons, and ampersands
 * while stripping filter-significant tokens (commas, parens, dots, wildcards, quotes, backslashes).
 */
export function sanitizeSearchQuery(rawSearch) {
  if (typeof rawSearch !== 'string') return '';
  return rawSearch
    .replace(/[^\p{L}\p{N}\s'’:&-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_SEARCH_LENGTH)
    .trim();
}

/**
 * Builds a quoted PostgREST .or() ilike filter across allowlisted fields only.
 */
export function buildSafeOrIlikeFilter(resourceKey, rawSearch) {
  const fields = ALLOWED_SEARCH_FIELDS[resourceKey];
  if (!Array.isArray(fields) || fields.length === 0) return '';

  const term = sanitizeSearchQuery(rawSearch);
  if (!term) return '';

  return fields
    .filter((field) => /^[a-z_]+$/.test(field))
    .map((field) => `${field}.ilike."%${term}%"`)
    .join(',');
}

/**
 * Fetches all published homepage sections in parallel.
 * Returns { configured: false } cleanly when Supabase is not yet connected.
 */
export async function fetchHomepageData() {
  const client = await getSupabaseClient();
  if (!client) {
    return {
      configured: false,
      error: null,
      hero: null,
      featuredAnalysis: null,
      trendingMovies: [],
      recentArticles: [],
      popularSeries: [],
      featuredBongo: [],
      youtubeSlot: null,
    };
  }

  try {
    const [
      featuredSlotsRes,
      trendingMoviesRes,
      featuredMovieRes,
      latestMovieRes,
      featuredArticleRes,
      recentArticlesRes,
      popularSeriesRes,
      featuredBongoRes,
    ] = await Promise.allSettled([
      client.from('featured_content').select('*').eq('is_active', true),
      client
        .from('movies')
        .select('id, title, slug, release_year, genres, synopsis, tmdb_poster_url, custom_poster_url, backdrop_url, is_trending, trending_rank, is_featured')
        .eq('status', 'published')
        .order('is_trending', { ascending: false })
        .order('trending_rank', { ascending: true, nullsFirst: false })
        .order('is_featured', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(4),
      client
        .from('movies')
        .select('id, title, slug, release_year, genres, synopsis, backdrop_url, tmdb_poster_url, custom_poster_url')
        .eq('status', 'published')
        .eq('is_featured', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      client
        .from('movies')
        .select('id, title, slug, release_year, genres, synopsis, backdrop_url, tmdb_poster_url, custom_poster_url')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      client
        .from('articles')
        .select('id, title, slug, subtitle, excerpt, cover_image_url, author_name, reading_time_minutes, published_at, created_at, movie_id, series_id, bongo_movie_id, categories(name, slug), movies(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url), series(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url), bongo_movies(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url)')
        .eq('status', 'published')
        .eq('is_featured', true)
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle(),
      client
        .from('articles')
        .select('id, title, slug, subtitle, excerpt, cover_image_url, author_name, reading_time_minutes, published_at, created_at, movie_id, series_id, bongo_movie_id, categories(name, slug), movies(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url), series(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url), bongo_movies(title, slug, release_year, tmdb_poster_url, custom_poster_url, backdrop_url)')
        .eq('status', 'published')
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(5),
      client
        .from('series')
        .select('id, title, slug, release_year, end_year, seasons_count, genres, synopsis, tmdb_poster_url, custom_poster_url, is_featured, is_trending')
        .eq('status', 'published')
        .order('is_featured', { ascending: false })
        .order('is_trending', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(3),
      client
        .from('bongo_movies')
        .select('id, title, slug, release_year, director, language, genres, synopsis, cultural_note, tmdb_poster_url, custom_poster_url, is_featured, is_trending')
        .eq('status', 'published')
        .order('is_featured', { ascending: false })
        .order('is_trending', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(4),
    ]);

    const unwrap = (settled, fallback) => {
      if (settled.status !== 'fulfilled') {
        throw settled.reason;
      }
      if (settled.value.error) {
        throw settled.value.error;
      }
      return settled.value.data ?? fallback;
    };

    const slots = unwrap(featuredSlotsRes, []);
    const slotMap = new Map(slots.map((row) => [row.slot_key, row]));

    const trendingMovies = unwrap(trendingMoviesRes, []);
    const featuredMovie = unwrap(featuredMovieRes, null);
    const latestMovie = unwrap(latestMovieRes, null);
    const recentArticles = unwrap(recentArticlesRes, []);
    const featuredArticle = unwrap(featuredArticleRes, null) || recentArticles[0] || null;
    const popularSeries = unwrap(popularSeriesRes, []);
    const featuredBongo = unwrap(featuredBongoRes, []);

    const heroSlot = slotMap.get('hero') || null;
    let heroMovie = featuredMovie || latestMovie || trendingMovies[0] || null;

    if (heroSlot?.target_type === 'movie' && heroSlot?.target_id) {
      const candidate = [featuredMovie, latestMovie, ...trendingMovies].find(
        (m) => m && m.id === heroSlot.target_id
      );
      if (candidate) {
        heroMovie = candidate;
      } else {
        const { data: targetMovie } = await client
          .from('movies')
          .select('id, title, slug, release_year, genres, synopsis, backdrop_url, tmdb_poster_url, custom_poster_url')
          .eq('id', heroSlot.target_id)
          .eq('status', 'published')
          .maybeSingle();
        if (targetMovie) {
          heroMovie = targetMovie;
        }
      }
    }

    let linkedHeroArticle =
      heroMovie && recentArticles.find((a) => a && a.movie_id === heroMovie.id);
    if (!linkedHeroArticle && heroMovie) {
      const { data: movieArticle } = await client
        .from('articles')
        .select('slug, title')
        .eq('status', 'published')
        .eq('movie_id', heroMovie.id)
        .order('published_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      linkedHeroArticle = movieArticle || null;
    }

    const slotMeta =
      heroSlot?.metadata && typeof heroSlot.metadata === 'object' ? heroSlot.metadata : {};

    let hero = null;
    if (heroSlot && (heroSlot.title || heroSlot.media_url || heroMovie)) {
      const resolvedMovieSlug = slotMeta.movie_slug || heroMovie?.slug || '';
      const resolvedMovieUrl = resolvedMovieSlug
        ? `/movie?slug=${encodeURIComponent(resolvedMovieSlug)}`
        : '/movies';
      const defaultAnalysisUrl = linkedHeroArticle?.slug
        ? `/article?slug=${encodeURIComponent(linkedHeroArticle.slug)}`
        : heroSlot.cta_url || resolvedMovieUrl || '/analysis';

      hero = {
        title: heroSlot.title || heroMovie?.title || '',
        subtitle: heroSlot.subtitle || heroMovie?.synopsis || '',
        releaseYear: slotMeta.release_year || heroMovie?.release_year || null,
        genres: Array.isArray(slotMeta.genres)
          ? slotMeta.genres
          : Array.isArray(heroMovie?.genres)
            ? heroMovie.genres
            : [],
        imageUrl:
          heroSlot.media_url ||
          heroMovie?.backdrop_url ||
          resolvePosterUrl(heroMovie) ||
          '',
        posterUrl: slotMeta.poster_url || resolvePosterUrl(heroMovie) || '',
        ctaText: heroSlot.cta_label || 'Read Analysis',
        ctaUrl: defaultAnalysisUrl,
        movieUrl: resolvedMovieUrl,
      };
    } else if (heroMovie) {
      const movieUrl = `/movie?slug=${encodeURIComponent(heroMovie.slug)}`;
      hero = {
        title: heroMovie.title,
        subtitle: heroMovie.synopsis || '',
        releaseYear: heroMovie.release_year || null,
        genres: Array.isArray(heroMovie.genres) ? heroMovie.genres : [],
        imageUrl: heroMovie.backdrop_url || resolvePosterUrl(heroMovie) || '',
        posterUrl: resolvePosterUrl(heroMovie) || '',
        ctaText: 'Read Analysis',
        ctaUrl: linkedHeroArticle?.slug
          ? `/article?slug=${encodeURIComponent(linkedHeroArticle.slug)}`
          : movieUrl,
        movieUrl,
      };
    }

    return {
      configured: true,
      error: null,
      hero,
      featuredAnalysis: featuredArticle,
      trendingMovies,
      recentArticles,
      popularSeries,
      featuredBongo,
      youtubeSlot: slotMap.get('youtube_section') || null,
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load published content from Supabase.',
      hero: null,
      featuredAnalysis: null,
      trendingMovies: [],
      recentArticles: [],
      popularSeries: [],
      featuredBongo: [],
      youtubeSlot: null,
    };
  }
}

/**
 * Queries published Movies, Series, or Bongo Movies with search, genre, and sort options.
 */
export async function fetchCatalog({ type = 'movies', search = '', genre = '', sort = 'newest' } = {}) {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, items: [], genres: [] };
  }

  const tableMap = {
    movies: 'movies',
    series: 'series',
    bongo_movies: 'bongo_movies',
  };
  const table = tableMap[type] || 'movies';

  const columnsByTable = {
    movies:
      'id, title, slug, release_year, director, genres, synopsis, tmdb_poster_url, custom_poster_url, is_featured, is_trending, created_at',
    series:
      'id, title, slug, release_year, end_year, seasons_count, creator, genres, synopsis, tmdb_poster_url, custom_poster_url, is_featured, is_trending, created_at',
    bongo_movies:
      'id, title, slug, release_year, director, language, genres, synopsis, cultural_note, tmdb_poster_url, custom_poster_url, is_featured, is_trending, created_at',
  };

  try {
    let query = client
      .from(table)
      .select(columnsByTable[table])
      .eq('status', 'published');

    if (genre) {
      query = query.contains('genres', [genre]);
    }

    const orFilter = buildSafeOrIlikeFilter(table, search);
    if (orFilter) {
      query = query.or(orFilter);
    }

    if (sort === 'year_desc') {
      query = query
        .order('release_year', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
    } else if (sort === 'year_asc') {
      query = query
        .order('release_year', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });
    } else if (sort === 'title_asc') {
      query = query.order('title', { ascending: true });
    } else {
      query = query
        .order('is_featured', { ascending: false })
        .order('is_trending', { ascending: false })
        .order('created_at', { ascending: false });
    }

    const [itemsRes, genresRes] = await Promise.all([
      query.limit(60),
      client
        .from('categories')
        .select('name, slug')
        .eq('type', 'genre')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
    ]);

    if (itemsRes.error) throw itemsRes.error;
    if (genresRes.error) throw genresRes.error;

    return {
      configured: true,
      error: null,
      items: itemsRes.data || [],
      genres: (genresRes.data || []).map((g) => g.name),
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load catalog records.',
      items: [],
      genres: [],
    };
  }
}

/**
 * Fetches a single published Movie, Bongo Movie, or Series along with linked published analysis articles.
 */
export async function fetchTitleDetail({ type = 'movie', slug = '' } = {}) {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, item: null, articles: [] };
  }

  if (!slug) {
    return { configured: true, error: null, item: null, articles: [] };
  }

  const table = type === 'series' ? 'series' : type === 'bongo' ? 'bongo_movies' : 'movies';
  const fkColumn =
    type === 'series' ? 'series_id' : type === 'bongo' ? 'bongo_movie_id' : 'movie_id';

  try {
    const { data: item, error: itemError } = await client
      .from(table)
      .select('*')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();

    if (itemError) throw itemError;
    if (!item) {
      return { configured: true, error: null, item: null, articles: [] };
    }

    const { data: articles, error: articlesError } = await client
      .from('articles')
      .select('id, title, slug, subtitle, excerpt, author_name, reading_time_minutes, published_at, created_at, categories(name, slug)')
      .eq('status', 'published')
      .eq(fkColumn, item.id)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (articlesError) throw articlesError;

    return {
      configured: true,
      error: null,
      item,
      articles: articles || [],
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load title details.',
      item: null,
      articles: [],
    };
  }
}

/**
 * Fetches published analysis articles linked to Bongo Movies.
 */
export async function fetchBongoArticles() {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, articles: [] };
  }

  try {
    const { data, error } = await client
      .from('articles')
      .select('id, title, slug, subtitle, excerpt, author_name, reading_time_minutes, published_at, created_at, categories(name, slug)')
      .eq('status', 'published')
      .not('bongo_movie_id', 'is', null)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(4);

    if (error) throw error;
    return { configured: true, error: null, articles: data || [] };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load Bongo cinema analysis.',
      articles: [],
    };
  }
}

/**
 * Fetches published analysis articles and editorial categories with filtering and search.
 */
export async function fetchAnalysisList({ categorySlug = '', search = '' } = {}) {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, categories: [], articles: [] };
  }

  try {
    const [categoriesRes, articlesRes] = await Promise.all([
      client
        .from('categories')
        .select('id, name, slug, description, sort_order')
        .eq('type', 'article_category')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      (() => {
        const categoryJoin = categorySlug
          ? 'categories!inner(id, name, slug)'
          : 'categories(id, name, slug)';
        let q = client
          .from('articles')
          .select(
            `id, title, slug, subtitle, excerpt, cover_image_url, author_name, reading_time_minutes, is_featured, published_at, created_at, category_id, ${categoryJoin}`
          )
          .eq('status', 'published');

        if (categorySlug) {
          q = q.eq('categories.slug', categorySlug);
        }

        const orFilter = buildSafeOrIlikeFilter('articles', search);
        if (orFilter) {
          q = q.or(orFilter);
        }

        return q
          .order('published_at', { ascending: false, nullsFirst: false })
          .order('created_at', { ascending: false })
          .limit(50);
      })(),
    ]);

    if (categoriesRes.error) throw categoriesRes.error;
    if (articlesRes.error) throw articlesRes.error;

    return {
      configured: true,
      error: null,
      categories: categoriesRes.data || [],
      articles: articlesRes.data || [],
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load analysis articles.',
      categories: [],
      articles: [],
    };
  }
}

/**
 * Fetches a single published article, its linked Movie/Series/Bongo record, and related essays.
 */
export async function fetchArticleDetail(slug = '') {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, article: null, relatedTitle: null, relatedTitleType: null, relatedArticles: [] };
  }

  if (!slug) {
    return { configured: true, error: null, article: null, relatedTitle: null, relatedTitleType: null, relatedArticles: [] };
  }

  try {
    const { data: article, error: articleError } = await client
      .from('articles')
      .select(
        '*, categories(id, name, slug), movies(id, title, slug, release_year, genres, synopsis, tmdb_poster_url, custom_poster_url, status), series(id, title, slug, release_year, genres, synopsis, tmdb_poster_url, custom_poster_url, status), bongo_movies(id, title, slug, release_year, genres, synopsis, tmdb_poster_url, custom_poster_url, status)'
      )
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();

    if (articleError) throw articleError;
    if (!article) {
      return { configured: true, error: null, article: null, relatedTitle: null, relatedTitleType: null, relatedArticles: [] };
    }

    let relatedTitle = null;
    let relatedTitleType = null;
    if (article.movies && article.movies.status === 'published') {
      relatedTitle = article.movies;
      relatedTitleType = 'movie';
    } else if (article.series && article.series.status === 'published') {
      relatedTitle = article.series;
      relatedTitleType = 'series';
    } else if (article.bongo_movies && article.bongo_movies.status === 'published') {
      relatedTitle = article.bongo_movies;
      relatedTitleType = 'bongo';
    }

    let relatedQuery = client
      .from('articles')
      .select('id, title, slug, subtitle, excerpt, author_name, reading_time_minutes, published_at, created_at, categories(name, slug)')
      .eq('status', 'published')
      .neq('id', article.id)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(3);

    if (article.category_id) {
      relatedQuery = relatedQuery.eq('category_id', article.category_id);
    }

    const { data: relatedArticles, error: relatedError } = await relatedQuery;
    if (relatedError) throw relatedError;

    return {
      configured: true,
      error: null,
      article,
      relatedTitle,
      relatedTitleType,
      relatedArticles: relatedArticles || [],
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || 'Unable to load article.',
      article: null,
      relatedTitle: null,
      relatedTitleType: null,
      relatedArticles: [],
    };
  }
}

/**
 * Fetches active Brand Identity settings from public.brand_settings.
 * Returns cleanly even if unconfigured or if the migration has not run yet.
 */
export async function fetchBrandSettings() {
  const client = await getSupabaseClient();
  if (!client) {
    return { configured: false, error: null, brand: null };
  }

  try {
    const { data, error } = await client
      .from('brand_settings')
      .select('site_name, tagline, logo_url, favicon_url, is_active')
      .eq('key', 'primary')
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      return { configured: true, error: error.message, brand: null };
    }
    return { configured: true, error: null, brand: data || null };
  } catch (err) {
    return { configured: true, error: err?.message || null, brand: null };
  }
}
