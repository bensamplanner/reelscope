/**
 * ReelScope Client-Side TMDB Proxy Wrapper
 * Calls protected Netlify Functions using the authenticated administrator's JWT.
 * Never holds or sends TMDB API keys from the browser.
 */

export async function searchTmdb({ query, type = 'movie', year = '', accessToken }) {
  if (!accessToken) {
    throw new Error('Administrator authentication is required to search TMDB.');
  }

  const params = new URLSearchParams({
    query: String(query || '').trim(),
    type: type === 'tv' ? 'tv' : 'movie',
  });
  if (year) {
    params.set('year', String(year).trim());
  }

  const response = await fetch(`/.netlify/functions/tmdb-search?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `TMDB search failed (HTTP ${response.status}).`);
  }
  return payload.results || [];
}

export async function fetchTmdbDetails({ id, type = 'movie', accessToken }) {
  if (!accessToken) {
    throw new Error('Administrator authentication is required to import from TMDB.');
  }

  const params = new URLSearchParams({
    id: String(id),
    type: type === 'tv' ? 'tv' : 'movie',
  });

  const response = await fetch(`/.netlify/functions/tmdb-details?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `TMDB details failed (HTTP ${response.status}).`);
  }
  return payload.item || null;
}
