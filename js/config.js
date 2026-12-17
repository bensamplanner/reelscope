/**
 * ReelScope Public Site Configuration & Runtime Config Loader
 * Only public, non-secret settings live here.
 */

export const SITE_CONFIG = Object.freeze({
  brandName: 'REELSCOPE',
  tagline: 'REELSCOPE — SEE BEYOND THE SCREEN.',
  contactEmail: 'reelscope1508@gmail.com',
  defaultAuthor: 'ReelScope Editorial',
  socialLinks: [
    {
      key: 'youtube',
      name: 'YouTube',
      handle: '@Reelscope_15',
      description: 'Video essays, scene breakdowns, and visual storytelling studies.',
      cta: 'Visit Channel',
      url: 'https://www.youtube.com/@Reelscope_15',
    },
    {
      key: 'whatsapp',
      name: 'WhatsApp Channel',
      handle: 'Official ReelScope Dispatch',
      description: 'Direct alerts when new film analyses and endings explained go live.',
      cta: 'Join Channel',
      url: 'https://whatsapp.com/channel/0029Vb9TRDw7oQhUdWQpEB1N',
    },
    {
      key: 'instagram',
      name: 'Instagram',
      handle: '@reelscope_15',
      description: 'Frame studies, visual motifs, and curated cinema notes.',
      cta: 'Follow',
      url: 'https://www.instagram.com/reelscope_15?dmpr=NG0zejh1ZnRhaTFt',
    },
    {
      key: 'tiktok',
      name: 'TikTok',
      handle: '@reelscope_15',
      description: 'Concise scene observations, hidden details, and plot breakdowns.',
      cta: 'Follow',
      url: 'https://tiktok.com/@reelscope_15',
    },
    {
      key: 'facebook',
      name: 'Facebook',
      handle: 'ReelScope Community',
      description: 'Long-form discussion threads on films, series, and Bongo cinema.',
      cta: 'Follow Page',
      url: 'https://www.facebook.com/share/1HALvFSFGi/',
    },
  ],
  analysisCategories: [
    { slug: 'movie-reviews', name: 'Movie Reviews' },
    { slug: 'character-analysis', name: 'Character Analysis' },
    { slug: 'plot-explanations', name: 'Plot Explanations' },
    { slug: 'ending-explained', name: 'Ending Explained' },
    { slug: 'hidden-details-symbolism', name: 'Hidden Details & Symbolism' },
    { slug: 'storytelling-filmmaking', name: 'Storytelling & Filmmaking' },
  ],
  defaultGenres: [
    'Drama',
    'Thriller',
    'Crime',
    'Science Fiction',
    'Mystery',
    'Action',
    'Comedy',
    'Horror',
    'Documentary',
    'Biography',
    'Romance',
    'Historical',
    'Animation',
    'Adventure',
    'Fantasy',
  ],
});

let cachedRuntimeConfig = null;

/**
 * Fetches public runtime configuration exclusively from Netlify Function
 * (/.netlify/functions/public-config).
 * Falls back gracefully to unconfigured state if backend environment variables are not set yet.
 */
export async function getRuntimeConfig() {
  if (cachedRuntimeConfig) {
    return cachedRuntimeConfig;
  }

  try {
    const response = await fetch('/.netlify/functions/public-config', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Config endpoint returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    const supabaseUrl = typeof payload.supabaseUrl === 'string' ? payload.supabaseUrl.trim() : '';
    const supabaseAnonKey =
      typeof payload.supabaseAnonKey === 'string' ? payload.supabaseAnonKey.trim() : '';

    cachedRuntimeConfig = Object.freeze({
      supabaseUrl,
      supabaseAnonKey,
      configured: Boolean(supabaseUrl && supabaseAnonKey),
    });
    return cachedRuntimeConfig;
  } catch {
    cachedRuntimeConfig = Object.freeze({
      supabaseUrl: '',
      supabaseAnonKey: '',
      configured: false,
    });
    return cachedRuntimeConfig;
  }
}
