/**
 * Protected Admin TMDB Details Function
 * Fetches normalized movie or TV metadata & credits so admins can review/edit before publishing.
 */

const { jsonResponse, logServerError, verifyAdminRequest } = require('../lib/verify-admin');

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMG_POSTER = 'https://image.tmdb.org/t/p/w780';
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
  const id = Number(params.id);
  const type = params.type === 'tv' ? 'tv' : 'movie';

  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse(400, { error: 'Provide a valid positive TMDB numeric ID.' });
  }

  const url = `${TMDB_BASE}/${type}/${id}?append_to_response=credits&language=en-US`;

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${tmdbToken}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      return jsonResponse(response.status, {
        error: `TMDB details request failed with HTTP ${response.status}.`,
      });
    }

    const data = await response.json();
    const genres = Array.isArray(data.genres) ? data.genres.map((g) => g.name).filter(Boolean) : [];
    const crew = Array.isArray(data.credits?.crew) ? data.credits.crew : [];

    if (type === 'tv') {
      const firstAir = data.first_air_date || '';
      const lastAir = data.last_air_date || '';
      const creators = Array.isArray(data.created_by)
        ? data.created_by.map((c) => c.name).filter(Boolean).join(', ')
        : '';

      return jsonResponse(200, {
        item: {
          tmdb_id: data.id,
          media_type: 'tv',
          title: data.name || '',
          release_date: firstAir || null,
          release_year: firstAir ? Number(firstAir.slice(0, 4)) || null : null,
          end_year:
            data.status === 'Ended' && lastAir ? Number(lastAir.slice(0, 4)) || null : null,
          seasons_count: data.number_of_seasons || null,
          creator: creators,
          genres,
          synopsis: data.overview || '',
          tmdb_poster_url: data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : '',
          backdrop_url: data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : '',
        },
        attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
      });
    }

    const releaseDate = data.release_date || '';
    const directors = crew
      .filter((member) => member.job === 'Director')
      .map((member) => member.name)
      .filter(Boolean)
      .join(', ');

    return jsonResponse(200, {
      item: {
        tmdb_id: data.id,
        media_type: 'movie',
        title: data.title || '',
        release_date: releaseDate || null,
        release_year: releaseDate ? Number(releaseDate.slice(0, 4)) || null : null,
        runtime_minutes: data.runtime || null,
        director: directors,
        genres,
        synopsis: data.overview || '',
        tmdb_poster_url: data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : '',
        backdrop_url: data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : '',
      },
      attribution: 'This product uses the TMDB API but is not endorsed or certified by TMDB.',
    });
  } catch (err) {
    logServerError('tmdb-details', err);
    return jsonResponse(502, {
      error: 'Unable to reach TMDB service.',
    });
  }
};
