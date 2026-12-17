/**
 * Shared Netlify Function Helper: Admin JWT Verification & JSON Response Formatting
 * Uses SUPABASE_URL + SUPABASE_ANON_KEY + caller's Bearer JWT (honoring RLS).
 * Never uses SUPABASE_SERVICE_ROLE_KEY.
 */

const ALLOWED_ADMIN_ROLES = new Set(['admin', 'super_admin']);

function redactSensitiveText(text) {
  return String(text || '')
    .replace(/Bearer\s+[^\s,;'"`]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, '[REDACTED_JWT]')
    .replace(/((?:api[_-]?key|apikey|token|secret|password|authorization)\s*[:=]\s*)[^\s,&;'"]+/gi, '$1[REDACTED]')
    .slice(0, 200);
}

function logServerError(context, err) {
  const safeContext = String(context || 'netlify-function').replace(/[^a-z0-9_-]/gi, '');
  const name = typeof err?.name === 'string' ? err.name : 'Error';
  const code = err?.code || err?.cause?.code || '';
  const message = redactSensitiveText(err?.message || 'Unexpected error');
  console.error(`[${safeContext}] ${name}${code ? ` (${String(code)})` : ''}: ${message}`);
}

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

async function verifyAdminRequest(event) {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      authorized: false,
      statusCode: 503,
      error: 'Authentication service is not configured on the server.',
      user: null,
    };
  }

  const headers = event?.headers || {};
  const authHeader = headers.authorization || headers.Authorization || '';
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  const accessToken = match ? match[1].trim() : '';

  if (!accessToken) {
    return {
      authorized: false,
      statusCode: 401,
      error: 'Missing administrator Authorization Bearer token.',
      user: null,
    };
  }

  try {
    // 1. Validate JWT against Supabase Auth
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!userRes.ok) {
      return {
        authorized: false,
        statusCode: 401,
        error: 'Invalid or expired administrator session.',
        user: null,
      };
    }

    const user = await userRes.json();
    if (!user || typeof user.id !== 'string' || !user.id.trim()) {
      return {
        authorized: false,
        statusCode: 401,
        error: 'Unable to resolve authenticated user.',
        user: null,
      };
    }

    // 2. Verify user exists in public.admin_users under RLS using the caller's own JWT
    const adminCheckRes = await fetch(
      `${supabaseUrl}/rest/v1/admin_users?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,role`,
      {
        headers: {
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
      }
    );

    if (!adminCheckRes.ok) {
      return {
        authorized: false,
        statusCode: 403,
        error: 'Administrator verification failed.',
        user: null,
      };
    }

    const rows = await adminCheckRes.json();
    const adminRecord = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;

    if (
      !adminRecord ||
      typeof adminRecord.user_id !== 'string' ||
      adminRecord.user_id !== user.id ||
      typeof adminRecord.role !== 'string' ||
      !ALLOWED_ADMIN_ROLES.has(adminRecord.role)
    ) {
      return {
        authorized: false,
        statusCode: 403,
        error: 'Forbidden: account is not authorized as a ReelScope administrator.',
        user: null,
      };
    }

    return {
      authorized: true,
      statusCode: 200,
      error: null,
      user: {
        id: user.id,
        email: typeof user.email === 'string' ? user.email : '',
        role: adminRecord.role,
      },
    };
  } catch (err) {
    logServerError('verify-admin', err);
    return {
      authorized: false,
      statusCode: 500,
      error: 'Unable to verify administrator session.',
      user: null,
    };
  }
}

module.exports = {
  jsonResponse,
  logServerError,
  verifyAdminRequest,
};
