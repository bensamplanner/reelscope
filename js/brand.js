/**
 * ReelScope Dynamic Brand Identity Hydration
 * Applies active Supabase branding (logo, favicon, site name, tagline) across
 * header, footer, mobile drawer, admin login, and admin sidebar.
 */

import { fetchBrandSettings } from './supabase.js';
import { safeUrl } from './ui.js';

const BRAND_CACHE_KEY = 'reelscope_brand_v1';

export const DEFAULT_BRAND = Object.freeze({
  siteName: 'REELSCOPE',
  tagline: 'SEE BEYOND THE SCREEN.',
  defaultLogoAsset: '/assets/icons/reelscope-logo.svg',
  defaultFaviconAsset: '/assets/icons/favicon.svg',
});

export function clearBrandCache() {
  try {
    window.sessionStorage.removeItem(BRAND_CACHE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

function normalizeBrand(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      siteName: DEFAULT_BRAND.siteName,
      tagline: DEFAULT_BRAND.tagline,
      logoUrl: '',
      faviconUrl: '',
    };
  }
  const siteName =
    String(raw.site_name ?? raw.siteName ?? '').trim() || DEFAULT_BRAND.siteName;
  const tagline =
    String(raw.tagline ?? '').trim() || DEFAULT_BRAND.tagline;
  const rawLogo = String(raw.logo_url ?? raw.logoUrl ?? '').trim();
  const rawFavicon = String(raw.favicon_url ?? raw.faviconUrl ?? '').trim();

  const logoUrl = rawLogo ? safeUrl(rawLogo, '') : '';
  const faviconUrl = rawFavicon ? safeUrl(rawFavicon, '') : '';

  return {
    siteName,
    tagline,
    logoUrl: logoUrl && logoUrl !== '#' ? logoUrl : '',
    faviconUrl: faviconUrl && faviconUrl !== '#' ? faviconUrl : '',
  };
}

function resolveFaviconMime(url) {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  return '';
}

function updateFavicon(faviconUrl) {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  const target = faviconUrl || DEFAULT_BRAND.defaultFaviconAsset;
  link.setAttribute('href', target);
  const mime = resolveFaviconMime(target);
  if (mime) {
    link.setAttribute('type', mime);
  } else {
    link.removeAttribute('type');
  }
}

function syncLockupElement(container, { siteName, tagline, logoUrl, isSiteHeader = false }) {
  const mark = container.querySelector('.brand-mark');
  const textWrap = container.querySelector('.brand-text');
  const wordmark = container.querySelector('.brand-wordmark');
  const sub = container.querySelector('.brand-sub');
  let customImg = container.querySelector('.brand-custom-logo');

  if (wordmark) {
    wordmark.textContent = siteName;
  }
  if (sub && isSiteHeader) {
    sub.textContent = tagline;
  }
  if (container.tagName === 'A' && container.hasAttribute('aria-label')) {
    container.setAttribute('aria-label', `${siteName} Home`);
  }

  if (logoUrl) {
    if (!customImg) {
      customImg = document.createElement('img');
      customImg.className = 'brand-custom-logo';
      customImg.decoding = 'async';
      container.prepend(customImg);
    }
    customImg.loading = 'eager';
    if (isSiteHeader) {
      customImg.fetchPriority = 'high';
    }
    customImg.src = logoUrl;
    customImg.alt = siteName;
    customImg.onerror = () => {
      customImg.remove();
      container.classList.remove('has-custom-logo');
      if (mark) mark.removeAttribute('hidden');
      if (textWrap) textWrap.hidden = false;
    };
    container.classList.add('has-custom-logo');
    if (mark) mark.setAttribute('hidden', '');
    if (textWrap) textWrap.hidden = true;
  } else {
    if (customImg) customImg.remove();
    container.classList.remove('has-custom-logo');
    if (mark) mark.removeAttribute('hidden');
    if (textWrap) textWrap.hidden = false;
  }
}

export function applyBrandIdentity(rawBrand) {
  const brand = normalizeBrand(rawBrand);

  updateFavicon(brand.faviconUrl);

  document.querySelectorAll('.brand-lockup').forEach((lockup) => {
    const isSiteHeader = Boolean(lockup.closest('.site-header'));
    syncLockupElement(lockup, { ...brand, isSiteHeader });
  });

  document.querySelectorAll('.login-logo').forEach((loginLogo) => {
    syncLockupElement(loginLogo, { ...brand, isSiteHeader: false });
  });

  const drawerTop = document.querySelector('.mobile-drawer__top');
  if (drawerTop) {
    const wordmark = drawerTop.querySelector('.brand-wordmark');
    let customImg = drawerTop.querySelector('.brand-custom-logo--drawer');
    if (wordmark) wordmark.textContent = brand.siteName;

    if (brand.logoUrl) {
      if (!customImg) {
        customImg = document.createElement('img');
        customImg.className = 'brand-custom-logo brand-custom-logo--drawer';
        customImg.decoding = 'async';
        drawerTop.prepend(customImg);
      }
      customImg.loading = 'eager';
      customImg.src = brand.logoUrl;
      customImg.alt = brand.siteName;
      customImg.onerror = () => {
        customImg.remove();
        drawerTop.classList.remove('has-custom-logo');
        if (wordmark) wordmark.hidden = false;
      };
      drawerTop.classList.add('has-custom-logo');
      if (wordmark) wordmark.hidden = true;
    } else {
      if (customImg) customImg.remove();
      drawerTop.classList.remove('has-custom-logo');
      if (wordmark) wordmark.hidden = false;
    }
  }

  const fullTagline = `${brand.siteName} — ${brand.tagline}`;
  document
    .querySelectorAll('.mobile-drawer__tagline, .footer-brand__tagline, #hero-kicker')
    .forEach((el) => {
      el.textContent = fullTagline;
    });

  return brand;
}

export async function hydrateBrandIdentity() {
  try {
    const cachedRaw = window.sessionStorage.getItem(BRAND_CACHE_KEY);
    if (cachedRaw) {
      applyBrandIdentity(JSON.parse(cachedRaw));
    }
  } catch {
    // Ignore invalid cache
  }

  const { configured, brand } = await fetchBrandSettings();
  if (!configured) {
    return null;
  }

  if (brand) {
    applyBrandIdentity(brand);
    try {
      window.sessionStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(brand));
    } catch {
      // Ignore storage quota errors
    }
  }
  return brand;
}
