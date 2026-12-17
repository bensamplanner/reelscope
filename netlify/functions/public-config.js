/**
 * Public Runtime Config Endpoint
 * Exposes ONLY public Supabase URL and anon key.
 * NEVER exposes SUPABASE_SERVICE_ROLE_KEY or TMDB_READ_ACCESS_TOKEN.
 */

const { jsonResponse, logServerError } = require('../lib/verify-admin');

exports.handler = async function handler(event) {
  if (event?.httpMethod && event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Method Not Allowed' });
  }

  try {
    const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
    const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();
    const configured = Boolean(supabaseUrl && supabaseAnonKey);

    return jsonResponse(200, {
      supabaseUrl,
      supabaseAnonKey,
      configured,
    });
  } catch (err) {
    logServerError('public-config', err);
    return jsonResponse(500, { error: 'Unable to load public configuration.' });
  }
};
