/**
 * ReelScope Shared Navigation, Sticky Header, Mobile Drawer & Official Social Channel Hydration
 */

import { SITE_CONFIG } from './js/config.js';
import { ICONS, escapeHtml, safeUrl } from './js/ui.js';
import { hydrateBrandIdentity } from './js/brand.js';

function renderOfficialSocialChannels() {
  const communityList = document.getElementById('community-social-list');
  const footerList = document.getElementById('footer-social-links');
  const footerStrip = document.getElementById('footer-social-strip');
  const drawerStrip = document.getElementById('mobile-drawer-socials');

  if (communityList) {
    communityList.innerHTML = SITE_CONFIG.socialLinks
      .map(
        (item) => `
        <a
          class="social-channel"
          href="${escapeHtml(safeUrl(item.url))}"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span class="social-channel__left">
            <span class="social-channel__icon">${ICONS[item.key] || ICONS.external}</span>
            <span>
              <span class="social-channel__name">${escapeHtml(item.name)}</span>
              <span class="social-channel__handle">${escapeHtml(item.handle)} &mdash; ${escapeHtml(item.description)}</span>
            </span>
          </span>
          <span class="social-channel__cta">
            <span>${escapeHtml(item.cta)}</span>
            ${ICONS.external}
          </span>
        </a>
      `
      )
      .join('');
  }

  if (footerList) {
    footerList.innerHTML = SITE_CONFIG.socialLinks
      .map(
        (item) => `
        <li>
          <a
            href="${escapeHtml(safeUrl(item.url))}"
            target="_blank"
            rel="noopener noreferrer"
          >
            ${ICONS[item.key] || ICONS.external}
            <span>${escapeHtml(item.name)}</span>
          </a>
        </li>
      `
      )
      .join('');
  }

  const iconButtonsHtml = SITE_CONFIG.socialLinks
    .map(
      (item) => `
      <a
        class="social-icon-btn"
        href="${escapeHtml(safeUrl(item.url))}"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="${escapeHtml(item.name)} (${escapeHtml(item.handle)})"
        title="${escapeHtml(item.name)}"
      >
        ${ICONS[item.key] || ICONS.external}
      </a>
    `
    )
    .join('');

  if (footerStrip) footerStrip.innerHTML = iconButtonsHtml;
  if (drawerStrip) drawerStrip.innerHTML = iconButtonsHtml;
}

function initHeaderAndDrawer() {
  renderOfficialSocialChannels();
  hydrateBrandIdentity();

  const header = document.querySelector('[data-site-header]');
  const openBtn = document.querySelector('[data-drawer-open]');
  const closeBtn = document.querySelector('[data-drawer-close]');
  const drawer = document.querySelector('[data-mobile-drawer]');
  const backdrop = document.querySelector('[data-drawer-backdrop]');

  if (header) {
    const syncScroll = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 18);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
  }

  if (openBtn && drawer && backdrop) {
    const setDrawerState = (open) => {
      drawer.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-open', open);
      document.body.classList.toggle('drawer-open', open);
      openBtn.setAttribute('aria-expanded', String(open));
      drawer.setAttribute('aria-hidden', String(!open));

      if (open) {
        (closeBtn || drawer).focus();
      } else {
        openBtn.focus();
      }
    };

    openBtn.addEventListener('click', () => setDrawerState(true));
    if (closeBtn) {
      closeBtn.addEventListener('click', () => setDrawerState(false));
    }
    backdrop.addEventListener('click', () => setDrawerState(false));

    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerState(false));
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && drawer.classList.contains('is-open')) {
        setDrawerState(false);
      }
    });
  }

  // Mark active navigation link cleanly across clean URLs, .html paths, and detail pages
  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(window.location.search);
  let effectivePath = currentPath;
  if (currentPath === '/movie' || currentPath === '/movie.html') {
    effectivePath = searchParams.get('type') === 'bongo' ? '/bongo-movies' : '/movies';
  } else if (currentPath === '/series-detail' || currentPath === '/series-detail.html') {
    effectivePath = '/series';
  } else if (currentPath === '/article' || currentPath === '/article.html') {
    effectivePath = '/analysis';
  }

  document.querySelectorAll('[data-nav-link]').forEach((link) => {
    const target = (link.getAttribute('href') || '').replace(/\/+$/, '') || '/';
    const isHome = effectivePath === '/' || effectivePath === '/index.html';
    const matchesHome = target === '/' && isHome;
    const matchesPage =
      target !== '/' && (effectivePath === target || effectivePath === `${target}.html`);

    const active = matchesHome || matchesPage;
    link.classList.toggle('is-active', active);
    if (active) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  // Dynamic copyright year
  const yearEl = document.querySelector('[data-current-year]');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Graceful image fallback for broken external poster/backdrop URLs
  document.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement)) return;
      if (target.id === 'hero-backdrop-img' && !target.dataset.fallbackApplied) {
        target.dataset.fallbackApplied = '1';
        target.removeAttribute('srcset');
        target.src = '/images/hero-matte.svg';
        return;
      }
      const fallbackLabel = target.getAttribute('data-img-fallback');
      if (!fallbackLabel || target.dataset.fallbackApplied) return;
      target.dataset.fallbackApplied = '1';
      const parent = target.parentElement;
      if (!parent) return;
      const box = document.createElement('div');
      box.className = 'poster-card__fallback';
      box.innerHTML = `${ICONS.film}<span>${escapeHtml(fallbackLabel)}</span>`;
      target.replaceWith(box);
    },
    true
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHeaderAndDrawer);
} else {
  initHeaderAndDrawer();
}
