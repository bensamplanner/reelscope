/**
 * Protected Admin TMDB Search Function
 * Requires a valid Supabase Admin JWT in the Authorization header.
 */

const { jsonResponse, logServerError, verifyAdminRequest } = require('../lib/verify-admin');

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMG_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

exports.handler = async function handler(event) {
  if (event?.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method Not Allowed' });
  }

  const auth = await verifyAdminRequest(event);
  if (!auth.authorized) {
    return jsonResponse(auth.statusCode, { error: auth.error });
  }

  const tmdbToken = (process.env.TMDB_READ_ACCESS_TOKEN || '').trim();
  if (!tmdbToken) {
    return jsonResponse(503, { error: 'TMDB service is not configured on the server.' });
  }

  const params = event.queryStringParameters || {};
  const query = String(params.query || '').trim();
  const type = params.type === 'tv' ? 'tv' : 'movie';
  const year = String(params.year || '').trim();

  if (!query || query.length > 120) {
    return jsonResponse(400, { error: 'Provide a search query between 1 and 120 characters.' });
  }

  const url = new URL(`${TMDB_BASE}/search/${type}`);
  url.searchParams.set('query', query);
  url.searchParams.set('include_adult', 'false');
  url.searchParams.set('language', 'en-US');
  if (/^\d{4}$/.test(year)) {
    url.searchParams.set(type === 'tv' ? 'first_air_date_year' : 'year', year);
  }

  try {
    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${tmdbToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return jsonResponse(response.status, {
        error: `TMDB search failed with HTTP ${response.status}.`,
      });
    }

    const payload = await response.json();
    const results = Array.isArray(payload.results)
      ? payload.results.slice(0, 12).map((item) => {
          const releaseDate = type === 'tv' ? item.first_air_date || '' : item.release_date || '';
          const releaseYear = releaseDate ? Number(releaseDate.slice(0, 4)) || null : null;
          return {
            tmdb_id: item.id,
            media_type: type,
            title: type === 'tv' ? item.name || '' : item.title || '',
            release_date: releaseDate || null,
            release_year: releaseYear,
            synopsis: item.overview || '',
            tmdb_poster_url: item.poster_path ? `${TMDB_IMG_POSTER}${item.poster_path}` : '',
            backdrop_url: item.backdrop_path ? `${TMDB_IMG_BACKDROP}${item.backdrop_path}` : '',
          };
        })
      : [];

    return jsonResponse(200, {
      results,
      attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    });
  } catch (err) {
    logServerError('tmdb-search', err);
    return jsonResponse(502, {
      error: 'Unable to reach TMDB service.',
    });
  }
};
