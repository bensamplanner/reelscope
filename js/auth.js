/**
 * ReelScope Admin Authentication & Fail-Closed Session Guard
 * No public registration; admin accounts are provisioned manually in Supabase.
 */

import { getRuntimeConfig } from './config.js';
import { getSupabaseClient } from './supabase.js';
import { hydrateBrandIdentity } from './brand.js';

export async function checkAdminAuthorization(client, userId) {
  if (!client || !userId) {
    return { isAdmin: false, record: null, error: null };
  }

  const { data, error } = await client
    .from('admin_users')
    .select('user_id, email, role')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { isAdmin: false, record: null, error };
  }

  const validAdmin = Boolean(
    data &&
      data.user_id === userId &&
      (data.role === 'admin' || data.role === 'super_admin')
  );

  return {
    isAdmin: validAdmin,
    record: validAdmin ? data : null,
    error: null,
  };
}

export async function signInAdmin(email, password) {
  const cleanEmail = String(email || '').trim();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanPassword) {
    throw new Error('Enter both your administrator email and password.');
  }

  const client = await getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase is not configured yet. Set SUPABASE_URL and SUPABASE_ANON_KEY in Netlify or .env before signing in.'
    );
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password: cleanPassword,
  });

  if (error || !data?.user) {
    throw new Error(error?.message || 'Invalid administrator credentials.');
  }

  const authz = await checkAdminAuthorization(client, data.user.id);
  if (authz.error || !authz.isAdmin) {
    await client.auth.signOut();
    throw new Error('This account is not authorized to access ReelScope Admin Studio.');
  }

  return {
    client,
    session: data.session,
    user: data.user,
    adminRecord: authz.record,
  };
}

export async function requireAdminSession() {
  const redirectLogin = (reason) => {
    const suffix = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    window.location.replace(`/admin/login${suffix}`);
    return null;
  };

  try {
    const client = await getSupabaseClient();
    if (!client) {
      return redirectLogin('unconfigured');
    }

    const { data, error } = await client.auth.getSession();
    const session = data?.session || null;

    if (error || !session || !session.user) {
      return redirectLogin('auth_required');
    }

    const authz = await checkAdminAuthorization(client, session.user.id);
    if (authz.error || !authz.isAdmin) {
      await client.auth.signOut();
      return redirectLogin('unauthorized');
    }

    return {
      client,
      session,
      user: session.user,
      adminRecord: authz.record,
    };
  } catch {
    return redirectLogin('auth_required');
  }
}

export async function signOutAdmin() {
  try {
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
  } finally {
    window.location.replace('/admin/login?reason=signed_out');
  }
}

export async function getAdminAccessToken() {
  const client = await getSupabaseClient();
  if (!client) return '';
  const { data } = await client.auth.getSession();
  return data?.session?.access_token || '';
}

function showLoginAlert(el, message, type = 'error') {
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert--${type}`;
  el.hidden = false;
}

async function initLoginPage() {
  const root = document.querySelector('[data-admin-login-page]');
  if (!root) return;

  hydrateBrandIdentity();

  const form = document.getElementById('admin-login-form');
  const emailInput = document.getElementById('admin-email');
  const passwordInput = document.getElementById('admin-password');
  const submitBtn = document.getElementById('admin-login-submit');
  const statusEl = document.getElementById('admin-login-status');

  const params = new URLSearchParams(window.location.search);
  const reason = params.get('reason');
  if (reason === 'unauthorized') {
    showLoginAlert(
      statusEl,
      'Access denied. Only accounts listed in public.admin_users may open the Admin Studio.',
      'error'
    );
  } else if (reason === 'signed_out') {
    showLoginAlert(statusEl, 'You have been signed out cleanly.', 'success');
  } else if (reason === 'auth_required') {
    showLoginAlert(statusEl, 'Sign in with your administrator credentials to continue.', 'info');
  }

  const config = await getRuntimeConfig();
  if (!config.configured) {
    showLoginAlert(
      statusEl,
      'Backend not connected yet. Configure SUPABASE_URL and SUPABASE_ANON_KEY (see README.md) to enable administrator sign-in.',
      'info'
    );
  } else {
    // If already signed in as an authorized admin, go straight to dashboard
    const client = await getSupabaseClient();
    if (client) {
      const { data } = await client.auth.getSession();
      const userId = data?.session?.user?.id;
      if (userId) {
        const authz = await checkAdminAuthorization(client, userId);
        if (authz.isAdmin) {
          window.location.replace('/admin/dashboard');
          return;
        }
      }
    }
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (statusEl) statusEl.hidden = true;

      const email = emailInput ? emailInput.value.trim() : '';
      const password = passwordInput ? passwordInput.value : '';

      if (!email || !password) {
        showLoginAlert(statusEl, 'Please enter both your email address and password.', 'error');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing In...';
      }

      try {
        await signInAdmin(email, password);
        window.location.replace('/admin/dashboard');
      } catch (err) {
        showLoginAlert(
          statusEl,
          err?.message || 'Unable to sign in. Verify your credentials and Supabase configuration.',
          'error'
        );
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In to Studio';
        }
      }
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLoginPage);
} else {
  initLoginPage();
}
