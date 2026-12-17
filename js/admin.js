/**
 * ReelScope Private Admin Studio Controller
 * Implements all 12 CMS workflows using authenticated Supabase RLS & protected Netlify Functions.
 */

import { SITE_CONFIG } from './config.js';
import { resolvePosterUrl } from './supabase.js';
import { requireAdminSession, signOutAdmin, getAdminAccessToken } from './auth.js';
import { searchTmdb, fetchTmdbDetails } from './tmdb.js';
import { DEFAULT_BRAND, applyBrandIdentity, clearBrandCache } from './brand.js';
import {
  escapeHtml,
  safeUrl,
  formatDate,
  extractYouTubeId,
  renderMarkdown,
} from './ui.js';

import {
  MEDIA_ALLOWED_MIMES,
  BRAND_LOGO_MIMES,
  BRAND_FAVICON_MIMES,
  MAX_MEDIA_UPLOAD_BYTES,
  MAX_BRAND_LOGO_BYTES,
  MAX_BRAND_FAVICON_BYTES,
  validateImageFile,
} from './media-validation.js';

const STORAGE_BUCKET = 'reelscope-media';

const state = {
  client: null,
  adminRecord: null,
  activeTab: 'overview',
  movies: [],
  series: [],
  bongoMovies: [],
  articles: [],
  categories: [],
  featuredSlots: [],
  brandSettings: null,
  brandTableMissing: false,
  pendingLogoFile: null,
  pendingLogoPreviewUrl: '',
  pendingFaviconFile: null,
  pendingFaviconPreviewUrl: '',
};

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function parseGenresInput(value) {
  return String(value || '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
}

function estimateReadingMinutes(markdown) {
  const words = String(markdown || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return words > 0 ? Math.max(1, Math.round(words / 200)) : null;
}

function showToast(message, type = 'success') {
  const stack = document.getElementById('admin-toast-stack');
  if (!stack) return;
  const toast = document.createElement('div');
  toast.className = type === 'error' ? 'toast toast--error' : 'toast';
  toast.textContent = message;
  stack.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
  }, 4200);
}

function confirmAction(message) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('confirm-modal-backdrop');
    const msgEl = document.getElementById('confirm-modal-message');
    const cancelBtn = document.getElementById('confirm-modal-cancel');
    const confirmBtn = document.getElementById('confirm-modal-confirm');

    if (!backdrop || !msgEl || !cancelBtn || !confirmBtn) {
      resolve(false);
      return;
    }

    msgEl.textContent = message;
    backdrop.hidden = false;

    const cleanup = (result) => {
      backdrop.hidden = true;
      cancelBtn.removeEventListener('click', onCancel);
      confirmBtn.removeEventListener('click', onConfirm);
      resolve(result);
    };

    const onCancel = () => cleanup(false);
    const onConfirm = () => cleanup(true);

    cancelBtn.addEventListener('click', onCancel);
    confirmBtn.addEventListener('click', onConfirm);
  });
}

function openModal(title, html) {
  const backdrop = document.getElementById('admin-modal-backdrop');
  const titleEl = document.getElementById('admin-modal-title');
  const bodyEl = document.getElementById('admin-modal-body');
  if (!backdrop || !titleEl || !bodyEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = html;
  backdrop.hidden = false;
}

function closeModal() {
  const backdrop = document.getElementById('admin-modal-backdrop');
  const bodyEl = document.getElementById('admin-modal-body');
  if (backdrop) backdrop.hidden = true;
  if (bodyEl) bodyEl.innerHTML = '';
}

async function uploadMediaFile(file, folder) {
  const validated = await validateImageFile(file, {
    allowedMimes: MEDIA_ALLOWED_MIMES,
    maxBytes: MAX_MEDIA_UPLOAD_BYTES,
    label: 'Image',
  });

  const objectPath = `${folder}/${Date.now()}-${validated.safeFileName}`;

  const { error } = await state.client.storage
    .from(STORAGE_BUCKET)
    .upload(objectPath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: validated.mime,
    });

  if (error) {
    throw new Error(error.message || 'Storage upload failed.');
  }

  const { data } = state.client.storage.from(STORAGE_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    throw new Error('Uploaded image URL could not be resolved.');
  }
  return data.publicUrl;
}

async function uploadBrandAsset(file, kind = 'logo') {
  const isFavicon = kind === 'favicon';
  const validated = await validateImageFile(file, {
    allowedMimes: isFavicon ? BRAND_FAVICON_MIMES : BRAND_LOGO_MIMES,
    maxBytes: isFavicon ? MAX_BRAND_FAVICON_BYTES : MAX_BRAND_LOGO_BYTES,
    label: isFavicon ? 'Favicon' : 'Primary logo',
  });

  const storagePath = `brand/${kind}-${Date.now()}-${validated.safeFileName}`;

  const { error } = await state.client.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: validated.mime,
    });

  if (error) {
    throw new Error(error.message || 'Brand asset upload failed.');
  }

  const { data } = state.client.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    throw new Error('Uploaded brand asset URL could not be resolved.');
  }
  return { publicUrl: data.publicUrl, storagePath };
}

async function removeStorageAssetQuietly(storagePath) {
  if (!storagePath || !state.client) return;
  try {
    await state.client.storage.from(STORAGE_BUCKET).remove([storagePath]);
  } catch {
    // Non-fatal cleanup
  }
}

// ---------------------------------------------------------------------------
// Data Loading
// ---------------------------------------------------------------------------

async function loadAllStudioData() {
  const [moviesRes, seriesRes, bongoRes, articlesRes, categoriesRes, slotsRes, brandRes] =
    await Promise.all([
      state.client.from('movies').select('*').order('created_at', { ascending: false }),
      state.client.from('series').select('*').order('created_at', { ascending: false }),
      state.client.from('bongo_movies').select('*').order('created_at', { ascending: false }),
      state.client
        .from('articles')
        .select('*, categories(id, name, slug)')
        .order('created_at', { ascending: false }),
      state.client
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      state.client.from('featured_content').select('*'),
      state.client.from('brand_settings').select('*').eq('key', 'primary').maybeSingle(),
    ]);

  const firstError =
    moviesRes.error ||
    seriesRes.error ||
    bongoRes.error ||
    articlesRes.error ||
    categoriesRes.error ||
    slotsRes.error;

  if (firstError) {
    throw new Error(firstError.message || 'Unable to load studio records.');
  }

  state.movies = moviesRes.data || [];
  state.series = seriesRes.data || [];
  state.bongoMovies = bongoRes.data || [];
  state.articles = articlesRes.data || [];
  state.categories = categoriesRes.data || [];
  state.featuredSlots = slotsRes.data || [];

  if (brandRes.error) {
    const msg = String(brandRes.error.message || '').toLowerCase();
    if (
      brandRes.error.code === '42P01' ||
      brandRes.error.code === 'PGRST205' ||
      msg.includes('brand_settings')
    ) {
      state.brandTableMissing = true;
      state.brandSettings = null;
    } else {
      throw new Error(brandRes.error.message || 'Unable to load brand settings.');
    }
  } else {
    state.brandTableMissing = false;
    state.brandSettings = brandRes.data || null;
    applyBrandIdentity(state.brandSettings);
  }

  renderAllPanels();
}

// ---------------------------------------------------------------------------
// Panel Rendering
// ---------------------------------------------------------------------------

function updateSidebarCounts() {
  const set = (id, count) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(count);
  };
  set('count-movies', state.movies.length);
  set('count-series', state.series.length);
  set('count-bongo', state.bongoMovies.length);
  set('count-articles', state.articles.length);
}

function renderOverview() {
  const container = document.getElementById('overview-stats');
  if (!container) return;

  const countPub = (arr) => arr.filter((i) => i.status === 'published').length;
  const stats = [
    {
      label: 'Movies',
      total: state.movies.length,
      meta: `${countPub(state.movies)} published · ${state.movies.length - countPub(state.movies)} draft`,
    },
    {
      label: 'Series',
      total: state.series.length,
      meta: `${countPub(state.series)} published · ${state.series.length - countPub(state.series)} draft`,
    },
    {
      label: 'Bongo Movies',
      total: state.bongoMovies.length,
      meta: `${countPub(state.bongoMovies)} published · ${state.bongoMovies.length - countPub(state.bongoMovies)} draft`,
    },
    {
      label: 'Analysis Articles',
      total: state.articles.length,
      meta: `${countPub(state.articles)} published · ${state.articles.length - countPub(state.articles)} draft`,
    },
  ];

  container.innerHTML = stats
    .map(
      (s) => `
      <div class="stat-card">
        <div class="stat-card__label">${escapeHtml(s.label)}</div>
        <div class="stat-card__value">${s.total}</div>
        <div class="stat-card__meta">${escapeHtml(s.meta)}</div>
      </div>
    `
    )
    .join('');
}

function filterItems(items, searchId, statusId) {
  const search = (document.getElementById(searchId)?.value || '').trim().toLowerCase();
  const status = document.getElementById(statusId)?.value || '';
  return items.filter((item) => {
    if (status && item.status !== status) return false;
    if (search) {
      const hay = `${item.title || ''} ${item.director || ''} ${item.creator || ''} ${
        item.author_name || ''
      }`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

function renderTitleTable(kind, containerId, items) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (items.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state__content"><h3 class="empty-state__title">No matching records</h3><p class="empty-state__text">Create a new entry or adjust your filter.</p></div></div>`;
    return;
  }

  const rowsHtml = items
    .map((item) => {
      const poster = resolvePosterUrl(item);
      const flags = [];
      if (item.is_featured) flags.push('Featured');
      if (item.is_trending) {
        flags.push(
          kind === 'movies' && item.trending_rank ? `Trending #${item.trending_rank}` : 'Trending'
        );
      }
      const credit =
        kind === 'series'
          ? item.creator || (item.seasons_count ? `${item.seasons_count} Seasons` : '')
          : item.director || '';

      return `
        <tr>
          <td>
            <div class="table-title-cell">
              ${
                poster
                  ? `<img class="table-thumb" src="${escapeHtml(safeUrl(poster))}" alt="" />`
                  : `<div class="table-thumb"></div>`
              }
              <div>
                <strong>${escapeHtml(item.title)}</strong>
                <div class="table-sub">${escapeHtml(
                  [item.release_year, credit].filter(Boolean).join(' · ') || item.slug
                )}</div>
              </div>
            </div>
          </td>
          <td>${escapeHtml((item.genres || []).slice(0, 3).join(', ') || '—')}</td>
          <td>${escapeHtml(flags.join(' · ') || '—')}</td>
          <td>
            <span class="status-badge status-badge--${
              item.status === 'published' ? 'published' : 'draft'
            }">${escapeHtml(item.status)}</span>
          </td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn--outline btn--sm" data-edit="${kind}:${escapeHtml(
        item.id
      )}">Edit</button>
              ${
                kind === 'movies' && item.status === 'published'
                  ? `<button type="button" class="btn btn--outline btn--sm" data-set-hero="${escapeHtml(
                      item.id
                    )}">Set as Hero</button>`
                  : ''
              }
              <button type="button" class="btn btn--outline btn--sm" data-toggle-status="${kind}:${escapeHtml(
        item.id
      )}">${item.status === 'published' ? 'Unpublish' : 'Publish'}</button>
              <button type="button" class="btn btn--outline btn--danger btn--sm" data-delete="${kind}:${escapeHtml(
        item.id
      )}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Genres</th>
            <th>Curation</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderArticlesTable(items) {
  const container = document.getElementById('articles-table-container');
  if (!container) return;

  if (items.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="empty-state__content"><h3 class="empty-state__title">No matching articles</h3><p class="empty-state__text">Write a new analysis essay or adjust your filter.</p></div></div>`;
    return;
  }

  const rowsHtml = items
    .map((article) => {
      const cat = article.categories?.name || 'Uncategorized';
      const dateLabel = formatDate(article.published_at || article.created_at);
      return `
        <tr>
          <td>
            <strong>${escapeHtml(article.title)}</strong>
            <div class="table-sub">By ${escapeHtml(
              article.author_name || SITE_CONFIG.defaultAuthor
            )} ${dateLabel ? `· ${escapeHtml(dateLabel)}` : ''}</div>
          </td>
          <td>${escapeHtml(cat)}</td>
          <td>${article.is_featured ? 'Featured' : 'Standard'}</td>
          <td>
            <span class="status-badge status-badge--${
              article.status === 'published' ? 'published' : 'draft'
            }">${escapeHtml(article.status)}</span>
          </td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn--outline btn--sm" data-edit="articles:${escapeHtml(
        article.id
      )}">Edit</button>
              <button type="button" class="btn btn--outline btn--sm" data-toggle-status="articles:${escapeHtml(
        article.id
      )}">${article.status === 'published' ? 'Unpublish' : 'Publish'}</button>
              <button type="button" class="btn btn--outline btn--danger btn--sm" data-delete="articles:${escapeHtml(
        article.id
      )}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="admin-table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>Article</th>
            <th>Category</th>
            <th>Spotlight</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderFeaturedPanel() {
  const container = document.getElementById('featured-curation-container');
  if (!container) return;

  const renderGroup = (title, table, rows, includeTrending = true) => {
    const body = rows.length
      ? rows
          .map(
            (r) => `
          <tr>
            <td><strong>${escapeHtml(r.title)}</strong><div class="table-sub">${escapeHtml(
              r.status
            )}</div></td>
            <td>
              <label class="form-check">
                <input type="checkbox" data-flag-toggle="${table}:${escapeHtml(
              r.id
            )}:is_featured" ${r.is_featured ? 'checked' : ''} />
                <span>Featured</span>
              </label>
            </td>
            ${
              includeTrending
                ? `<td>
                    <label class="form-check">
                      <input type="checkbox" data-flag-toggle="${table}:${escapeHtml(
                    r.id
                  )}:is_trending" ${r.is_trending ? 'checked' : ''} />
                      <span>Trending</span>
                    </label>
                  </td>`
                : '<td>—</td>'
            }
            ${
              table === 'movies'
                ? `<td>
                    <input
                      type="number"
                      min="1"
                      class="form-input"
                      style="max-width: 90px; padding: 0.35rem 0.5rem;"
                      value="${r.trending_rank ?? ''}"
                      placeholder="Rank"
                      data-rank-input="${escapeHtml(r.id)}"
                    />
                  </td>`
                : ''
            }
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="4" class="table-sub">No records created yet.</td></tr>`;

    return `
      <div class="settings-card" style="margin-bottom: 1.5rem;">
        <h2 class="settings-card__title">${escapeHtml(title)}</h2>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Featured</th>
                <th>Trending</th>
                ${table === 'movies' ? '<th>Trending Rank</th>' : ''}
              </tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      </div>
    `;
  };

  container.innerHTML =
    renderGroup('Movies — Featured & Trending', 'movies', state.movies, true) +
    renderGroup('Series — Featured & Trending', 'series', state.series, true) +
    renderGroup('Bongo Movies — Featured & Trending', 'bongo_movies', state.bongoMovies, true) +
    renderGroup('Analysis Articles — Featured Lead', 'articles', state.articles, false);
}

function syncHeroPreview(overrideUrl = '') {
  const url = overrideUrl || document.getElementById('hero-slot-media')?.value.trim() || '';
  const preview = document.getElementById('hero-slot-preview');
  if (!preview) return;
  if (url) {
    const safe = url.startsWith('blob:') ? url : safeUrl(url, '');
    if (safe && safe !== '#') {
      preview.src = safe;
      preview.hidden = false;
      return;
    }
  }
  preview.removeAttribute('src');
  preview.hidden = true;
}

function renderHomepagePanel() {
  const slotMap = new Map(state.featuredSlots.map((s) => [s.slot_key, s]));
  const hero = slotMap.get('hero') || {};
  const yt = slotMap.get('youtube_section') || {};
  const heroMeta = hero.metadata && typeof hero.metadata === 'object' ? hero.metadata : {};

  const quickSelect = document.getElementById('hero-quick-movie');
  if (quickSelect) {
    const publishedMovies = state.movies.filter((m) => m.status === 'published');
    quickSelect.innerHTML =
      `<option value="">Select a published movie to copy details...</option>` +
      publishedMovies
        .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.title)}</option>`)
        .join('');
    if (hero.target_type === 'movie' && hero.target_id) {
      quickSelect.value = hero.target_id;
    }
  }

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val || '';
  };

  setVal('hero-slot-target-id', hero.target_type === 'movie' ? hero.target_id : '');
  setVal('hero-slot-title', hero.title);
  setVal('hero-slot-subtitle', hero.subtitle);
  setVal('hero-slot-media', hero.media_url);
  setVal('hero-slot-cta-label', hero.cta_label);
  setVal('hero-slot-cta-url', hero.cta_url);
  const heroActive = document.getElementById('hero-slot-active');
  if (heroActive) heroActive.checked = hero.is_active !== false;

  const metaNote = document.getElementById('hero-slot-meta-note');
  if (metaNote) {
    const parts = [
      heroMeta.release_year,
      Array.isArray(heroMeta.genres) ? heroMeta.genres.slice(0, 3).join(', ') : '',
    ].filter(Boolean);
    metaNote.textContent = parts.length ? `Linked metadata: ${parts.join(' · ')}` : '';
  }
  syncHeroPreview();

  setVal('yt-slot-title', yt.title);
  setVal('yt-slot-url', yt.media_url);
  const ytActive = document.getElementById('yt-slot-active');
  if (ytActive) ytActive.checked = Boolean(yt.is_active);
}

function renderAllPanels() {
  updateSidebarCounts();
  renderOverview();
  renderTitleTable(
    'movies',
    'movies-table-container',
    filterItems(state.movies, 'movies-search', 'movies-status-filter')
  );
  renderTitleTable(
    'series',
    'series-table-container',
    filterItems(state.series, 'series-search', 'series-status-filter')
  );
  renderTitleTable(
    'bongo_movies',
    'bongo-table-container',
    filterItems(state.bongoMovies, 'bongo-search', 'bongo-status-filter')
  );
  renderArticlesTable(
    filterItems(state.articles, 'articles-search', 'articles-status-filter')
  );
  renderFeaturedPanel();
  renderHomepagePanel();
  renderBrandPanel();
}

function clearPendingBrandUploads() {
  if (state.pendingLogoPreviewUrl) {
    URL.revokeObjectURL(state.pendingLogoPreviewUrl);
    state.pendingLogoPreviewUrl = '';
  }
  if (state.pendingFaviconPreviewUrl) {
    URL.revokeObjectURL(state.pendingFaviconPreviewUrl);
    state.pendingFaviconPreviewUrl = '';
  }
  state.pendingLogoFile = null;
  state.pendingFaviconFile = null;

  const logoInput = document.getElementById('brand-logo-file');
  const faviconInput = document.getElementById('brand-favicon-file');
  if (logoInput) logoInput.value = '';
  if (faviconInput) faviconInput.value = '';
}

function updateLiveBrandPreview() {
  const siteName =
    document.getElementById('brand-site-name')?.value.trim() || DEFAULT_BRAND.siteName;
  const tagline =
    document.getElementById('brand-tagline')?.value.trim() || DEFAULT_BRAND.tagline;

  const activeLogoUrl =
    state.pendingLogoPreviewUrl || state.brandSettings?.logo_url || '';

  const liveLogoImg = document.getElementById('brand-live-logo-img');
  const liveDefaultLockup = document.getElementById('brand-live-default-lockup');
  const liveName = document.getElementById('brand-live-name');
  const liveTagline = document.getElementById('brand-live-tagline');

  if (liveName) liveName.textContent = siteName;
  if (liveTagline) liveTagline.textContent = tagline;

  if (liveLogoImg && liveDefaultLockup) {
    if (activeLogoUrl) {
      liveLogoImg.src = activeLogoUrl.startsWith('blob:')
        ? activeLogoUrl
        : safeUrl(activeLogoUrl, DEFAULT_BRAND.defaultLogoAsset);
      liveLogoImg.alt = siteName;
      liveLogoImg.hidden = false;
      liveDefaultLockup.hidden = true;
    } else {
      liveLogoImg.removeAttribute('src');
      liveLogoImg.hidden = true;
      liveDefaultLockup.hidden = false;
    }
  }
}

function renderBrandPanel() {
  const noticeEl = document.getElementById('brand-migration-notice');
  if (noticeEl) {
    noticeEl.hidden = !state.brandTableMissing;
  }

  const brand = state.brandSettings || {};
  const logoPreview = document.getElementById('brand-logo-preview');
  const logoStatus = document.getElementById('brand-logo-status');
  const restoreLogoBtn = document.getElementById('brand-restore-logo-btn');

  const effectiveLogo =
    state.pendingLogoPreviewUrl || brand.logo_url || DEFAULT_BRAND.defaultLogoAsset;
  if (logoPreview) {
    logoPreview.src = effectiveLogo.startsWith('blob:')
      ? effectiveLogo
      : safeUrl(effectiveLogo, DEFAULT_BRAND.defaultLogoAsset);
  }
  if (logoStatus) {
    if (state.pendingLogoPreviewUrl) {
      logoStatus.textContent = 'Preview Ready — Save to Apply';
      logoStatus.className = 'status-badge status-badge--draft';
    } else if (brand.logo_url) {
      logoStatus.textContent = 'Active Custom Logo';
      logoStatus.className = 'status-badge status-badge--published';
    } else {
      logoStatus.textContent = 'Default Logo';
      logoStatus.className = 'status-badge status-badge--draft';
    }
  }
  if (restoreLogoBtn) {
    restoreLogoBtn.disabled = !brand.logo_url && !state.pendingLogoFile;
  }

  const faviconPreview = document.getElementById('brand-favicon-preview');
  const faviconStatus = document.getElementById('brand-favicon-status');
  const restoreFaviconBtn = document.getElementById('brand-restore-favicon-btn');

  const effectiveFavicon =
    state.pendingFaviconPreviewUrl || brand.favicon_url || DEFAULT_BRAND.defaultFaviconAsset;
  if (faviconPreview) {
    faviconPreview.src = effectiveFavicon.startsWith('blob:')
      ? effectiveFavicon
      : safeUrl(effectiveFavicon, DEFAULT_BRAND.defaultFaviconAsset);
  }
  if (faviconStatus) {
    if (state.pendingFaviconPreviewUrl) {
      faviconStatus.textContent = 'Preview Ready — Save to Apply';
      faviconStatus.className = 'status-badge status-badge--draft';
    } else if (brand.favicon_url) {
      faviconStatus.textContent = 'Active Custom Favicon';
      faviconStatus.className = 'status-badge status-badge--published';
    } else {
      faviconStatus.textContent = 'Default Favicon';
      faviconStatus.className = 'status-badge status-badge--draft';
    }
  }
  if (restoreFaviconBtn) {
    restoreFaviconBtn.disabled = !brand.favicon_url && !state.pendingFaviconFile;
  }

  const siteNameInput = document.getElementById('brand-site-name');
  const taglineInput = document.getElementById('brand-tagline');
  if (siteNameInput && !state.pendingLogoFile && !state.pendingFaviconFile) {
    siteNameInput.value = brand.site_name || DEFAULT_BRAND.siteName;
  }
  if (taglineInput && !state.pendingLogoFile && !state.pendingFaviconFile) {
    taglineInput.value = brand.tagline || DEFAULT_BRAND.tagline;
  }

  updateLiveBrandPreview();
}

// ---------------------------------------------------------------------------
// Shared Streaming Links & Title Modal Editor (Movies, Series, Bongo Movies)
// ---------------------------------------------------------------------------

function buildStreamingRowHtml(platform = '', url = '') {
  return `
    <div class="streaming-row">
      <input type="text" class="form-input" data-stream-platform placeholder="Platform (e.g., Netflix)" value="${escapeHtml(
        platform
      )}" />
      <input type="url" class="form-input" data-stream-url placeholder="https://..." value="${escapeHtml(
        url
      )}" />
      <button type="button" class="btn btn--outline btn--danger btn--sm" data-remove-stream>Remove</button>
    </div>
  `;
}

function readStreamingRows(container) {
  if (!container) return [];
  const rows = [];
  container.querySelectorAll('.streaming-row').forEach((row) => {
    const platform = row.querySelector('[data-stream-platform]')?.value.trim() || '';
    const url = row.querySelector('[data-stream-url]')?.value.trim() || '';
    if (!platform && !url) return;
    if (!platform || !url) {
      throw new Error('Each streaming link requires both a platform name and URL.');
    }
    const clean = safeUrl(url, '');
    if (!clean || !clean.startsWith('http')) {
      throw new Error(`Invalid streaming URL for ${platform}. Use http:// or https://.`);
    }
    rows.push({ platform, url: clean });
  });
  return rows;
}

function openTitleEditor(kind, existingItem = null) {
  const isSeries = kind === 'series';
  const isBongo = kind === 'bongo_movies';
  const item = existingItem || {};
  const label = isSeries ? 'Series' : isBongo ? 'Bongo Movie' : 'Movie';
  const posterFolder = isSeries
    ? 'posters/series'
    : isBongo
      ? 'posters/bongo'
      : 'posters/movies';

  const streamingRows =
    Array.isArray(item.streaming_links) && item.streaming_links.length > 0
      ? item.streaming_links.map((l) => buildStreamingRowHtml(l.platform, l.url)).join('')
      : buildStreamingRowHtml();

  const html = `
    <div class="tmdb-box">
      <div class="form-label">Import From TMDB (${isSeries ? 'TV Series' : 'Movie'})</div>
      <p class="form-hint">Search The Movie Database, import metadata, and review or edit fields before saving.</p>
      <div class="tmdb-box__row">
        <input id="tmdb-query-input" class="form-input" type="search" placeholder="Search TMDB title..." value="${escapeHtml(
          item.title || ''
        )}" />
        <input id="tmdb-year-input" class="form-input" type="number" placeholder="Year" />
        <button id="tmdb-search-btn" type="button" class="btn btn--outline btn--sm">Search TMDB</button>
      </div>
      <div id="tmdb-results-box" class="tmdb-results" hidden></div>
    </div>

    <form id="title-editor-form">
      <input type="hidden" id="tf-tmdb-id" value="${item.tmdb_id ?? ''}" />
      <div class="admin-form-grid">
        <div class="form-group">
          <label class="form-label" for="tf-title">Title *</label>
          <input id="tf-title" class="form-input" type="text" required value="${escapeHtml(
            item.title || ''
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="tf-slug">URL Slug *</label>
          <input id="tf-slug" class="form-input" type="text" required value="${escapeHtml(
            item.slug || ''
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="tf-year">Release Year</label>
          <input id="tf-year" class="form-input" type="number" min="1888" max="2100" value="${
            item.release_year ?? ''
          }" />
        </div>
        ${
          isSeries
            ? `<div class="form-group">
                <label class="form-label" for="tf-end-year">End Year</label>
                <input id="tf-end-year" class="form-input" type="number" min="1928" max="2100" value="${
                  item.end_year ?? ''
                }" />
              </div>
              <div class="form-group">
                <label class="form-label" for="tf-seasons">Seasons Count</label>
                <input id="tf-seasons" class="form-input" type="number" min="1" value="${
                  item.seasons_count ?? ''
                }" />
              </div>
              <div class="form-group">
                <label class="form-label" for="tf-creator">Creator / Showrunner</label>
                <input id="tf-creator" class="form-input" type="text" value="${escapeHtml(
                  item.creator || ''
                )}" />
              </div>`
            : `<div class="form-group">
                <label class="form-label" for="tf-release-date">Release Date</label>
                <input id="tf-release-date" class="form-input" type="date" value="${escapeHtml(
                  item.release_date || ''
                )}" />
              </div>
              <div class="form-group">
                <label class="form-label" for="tf-runtime">Runtime (minutes)</label>
                <input id="tf-runtime" class="form-input" type="number" min="1" value="${
                  item.runtime_minutes ?? ''
                }" />
              </div>
              <div class="form-group">
                <label class="form-label" for="tf-director">Director</label>
                <input id="tf-director" class="form-input" type="text" value="${escapeHtml(
                  item.director || ''
                )}" />
              </div>`
        }
        ${
          isBongo
            ? `<div class="form-group">
                <label class="form-label" for="tf-language">Language</label>
                <input id="tf-language" class="form-input" type="text" value="${escapeHtml(
                  item.language || 'Swahili'
                )}" />
              </div>`
            : ''
        }
        <div class="form-group admin-form-span-2">
          <label class="form-label" for="tf-genres">Genres (comma-separated)</label>
          <input id="tf-genres" class="form-input" type="text" placeholder="Drama, Thriller, Mystery" value="${escapeHtml(
            (item.genres || []).join(', ')
          )}" />
        </div>
        <div class="form-group admin-form-span-2">
          <label class="form-label" for="tf-synopsis">Synopsis</label>
          <textarea id="tf-synopsis" class="form-textarea">${escapeHtml(
            item.synopsis || ''
          )}</textarea>
        </div>
        ${
          isSeries
            ? `<div class="form-group admin-form-span-2">
                <label class="form-label" for="tf-season-notes">Season Information / Notes</label>
                <textarea id="tf-season-notes" class="form-textarea">${escapeHtml(
                  item.season_notes || ''
                )}</textarea>
              </div>`
            : ''
        }
        ${
          isBongo
            ? `<div class="form-group admin-form-span-2">
                <label class="form-label" for="tf-cultural-note">Cultural &amp; Storytelling Context</label>
                <textarea id="tf-cultural-note" class="form-textarea">${escapeHtml(
                  item.cultural_note || ''
                )}</textarea>
              </div>`
            : ''
        }

        <div class="form-group">
          <label class="form-label" for="tf-tmdb-poster">TMDB Poster URL</label>
          <input id="tf-tmdb-poster" class="form-input" type="url" value="${escapeHtml(
            item.tmdb_poster_url || ''
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="tf-custom-poster">Local Poster Override URL</label>
          <input id="tf-custom-poster" class="form-input" type="url" value="${escapeHtml(
            item.custom_poster_url || ''
          )}" />
          <div class="upload-box" style="margin-top: 0.45rem;">
            <img id="tf-poster-preview" class="upload-preview" src="${escapeHtml(
              safeUrl(resolvePosterUrl(item), '')
            )}" alt="" ${resolvePosterUrl(item) ? '' : 'hidden'} />
            <div>
              <input id="tf-poster-upload" type="file" accept="image/jpeg,image/png,image/webp,image/avif" />
              <div class="form-hint">Overrides TMDB poster when set.</div>
              <button id="tf-clear-override" type="button" class="btn btn--outline btn--sm" style="margin-top: 0.4rem;">Use TMDB Poster Only</button>
            </div>
          </div>
        </div>

        <div class="form-group admin-form-span-2">
          <label class="form-label" for="tf-backdrop">Backdrop Image URL (Wide 16:9)</label>
          <input id="tf-backdrop" class="form-input" type="url" value="${escapeHtml(
            item.backdrop_url || ''
          )}" />
          <div class="upload-box" style="margin-top: 0.45rem;">
            <img id="tf-backdrop-preview" class="hero-preview-frame" src="${escapeHtml(
              safeUrl(item.backdrop_url || '', '')
            )}" alt="" ${item.backdrop_url ? '' : 'hidden'} />
            <div class="upload-actions">
              <input id="tf-backdrop-upload" type="file" accept="image/jpeg,image/png,image/webp,image/avif" />
              <span class="form-hint">Wide backdrop image for title detail and Homepage Hero (max 5MB)</span>
              <button id="tf-clear-backdrop" type="button" class="btn btn--outline btn--sm">Remove Backdrop</button>
            </div>
          </div>
        </div>

        <div class="form-group admin-form-span-2">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="form-label">Official Streaming Links</span>
            <button id="tf-add-stream" type="button" class="btn btn--outline btn--sm">+ Add Link</button>
          </div>
          <div id="tf-streaming-list" class="streaming-builder">${streamingRows}</div>
        </div>

        <div class="form-group">
          <label class="form-label" for="tf-status">Publication Status</label>
          <select id="tf-status" class="form-select">
            <option value="draft" ${item.status !== 'published' ? 'selected' : ''}>Draft (Private)</option>
            <option value="published" ${item.status === 'published' ? 'selected' : ''}>Published (Public)</option>
          </select>
        </div>

        <div class="form-group" style="justify-content: flex-end;">
          <div class="row-actions">
            <label class="form-check">
              <input id="tf-featured" type="checkbox" ${item.is_featured ? 'checked' : ''} />
              <span>Featured</span>
            </label>
            <label class="form-check">
              <input id="tf-trending" type="checkbox" ${item.is_trending ? 'checked' : ''} />
              <span>Trending</span>
            </label>
            ${
              kind === 'movies'
                ? `<input id="tf-trending-rank" class="form-input" type="number" min="1" placeholder="Rank" style="max-width: 90px;" value="${
                    item.trending_rank ?? ''
                  }" />`
                : ''
            }
          </div>
        </div>
      </div>

      <div class="admin-modal__footer" style="margin: 1.5rem -1.5rem -1.5rem;">
        <button id="tf-cancel-btn" type="button" class="btn btn--outline">Cancel</button>
        <button id="tf-save-btn" type="submit" class="btn btn--gold">${
          item.id ? `Update ${label}` : `Save ${label}`
        }</button>
      </div>
    </form>
  `;

  openModal(item.id ? `Edit ${label}` : `Add ${label}`, html);

  const titleInput = document.getElementById('tf-title');
  const slugInput = document.getElementById('tf-slug');
  let slugEditedManually = Boolean(item.slug);
  slugInput?.addEventListener('input', () => {
    slugEditedManually = true;
  });
  titleInput?.addEventListener('input', () => {
    if (!slugEditedManually && slugInput) {
      slugInput.value = slugify(titleInput.value);
    }
  });

  // Poster & Backdrop preview sync
  const updatePosterPreview = (overrideUrl = '') => {
    const url =
      overrideUrl ||
      document.getElementById('tf-custom-poster')?.value.trim() ||
      document.getElementById('tf-tmdb-poster')?.value.trim() ||
      '';
    const preview = document.getElementById('tf-poster-preview');
    if (preview) {
      if (url) {
        preview.src = url.startsWith('blob:') ? url : safeUrl(url, '');
        preview.hidden = false;
      } else {
        preview.removeAttribute('src');
        preview.hidden = true;
      }
    }
  };
  const updateBackdropPreview = (overrideUrl = '') => {
    const url = overrideUrl || document.getElementById('tf-backdrop')?.value.trim() || '';
    const preview = document.getElementById('tf-backdrop-preview');
    if (preview) {
      if (url) {
        preview.src = url.startsWith('blob:') ? url : safeUrl(url, '');
        preview.hidden = false;
      } else {
        preview.removeAttribute('src');
        preview.hidden = true;
      }
    }
  };

  document.getElementById('tf-tmdb-poster')?.addEventListener('input', () => updatePosterPreview());
  document.getElementById('tf-custom-poster')?.addEventListener('input', () => updatePosterPreview());
  document.getElementById('tf-backdrop')?.addEventListener('input', () => updateBackdropPreview());
  document.getElementById('tf-clear-override')?.addEventListener('click', () => {
    const customInput = document.getElementById('tf-custom-poster');
    if (customInput) customInput.value = '';
    updatePosterPreview();
  });
  document.getElementById('tf-clear-backdrop')?.addEventListener('click', () => {
    const backdropInput = document.getElementById('tf-backdrop');
    if (backdropInput) backdropInput.value = '';
    updateBackdropPreview();
  });

  // Upload handlers (with immediate local preview before Storage upload finishes)
  document.getElementById('tf-poster-upload')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localBlobUrl = URL.createObjectURL(file);
    updatePosterPreview(localBlobUrl);
    try {
      showToast('Uploading poster...', 'success');
      const url = await uploadMediaFile(file, posterFolder);
      document.getElementById('tf-custom-poster').value = url;
      updatePosterPreview(url);
      showToast('Poster uploaded to Supabase Storage.');
    } catch (err) {
      updatePosterPreview();
      showToast(err.message, 'error');
    } finally {
      URL.revokeObjectURL(localBlobUrl);
    }
  });

  document.getElementById('tf-backdrop-upload')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localBlobUrl = URL.createObjectURL(file);
    updateBackdropPreview(localBlobUrl);
    try {
      showToast('Uploading backdrop...', 'success');
      const url = await uploadMediaFile(file, 'backdrops');
      document.getElementById('tf-backdrop').value = url;
      updateBackdropPreview(url);
      showToast('Backdrop uploaded to Supabase Storage.');
    } catch (err) {
      updateBackdropPreview();
      showToast(err.message, 'error');
    } finally {
      URL.revokeObjectURL(localBlobUrl);
    }
  });

  // Streaming link builder
  const streamList = document.getElementById('tf-streaming-list');
  streamList?.addEventListener('click', (e) => {
    if (e.target.matches('[data-remove-stream]')) {
      e.target.closest('.streaming-row')?.remove();
    }
  });
  document.getElementById('tf-add-stream')?.addEventListener('click', () => {
    streamList?.insertAdjacentHTML('beforeend', buildStreamingRowHtml());
  });

  // TMDB Search & Import
  const tmdbSearchBtn = document.getElementById('tmdb-search-btn');
  const tmdbResultsBox = document.getElementById('tmdb-results-box');
  tmdbSearchBtn?.addEventListener('click', async () => {
    const q = document.getElementById('tmdb-query-input')?.value.trim() || '';
    const year = document.getElementById('tmdb-year-input')?.value.trim() || '';
    if (!q) {
      showToast('Enter a title to search TMDB.', 'error');
      return;
    }

    tmdbSearchBtn.disabled = true;
    tmdbSearchBtn.textContent = 'Searching...';
    try {
      const accessToken = await getAdminAccessToken();
      const results = await searchTmdb({
        query: q,
        type: isSeries ? 'tv' : 'movie',
        year,
        accessToken,
      });

      if (!results.length) {
        tmdbResultsBox.innerHTML = `<p class="form-hint">No TMDB matches found.</p>`;
        tmdbResultsBox.hidden = false;
        return;
      }

      tmdbResultsBox.innerHTML = results
        .map(
          (r) => `
          <div class="tmdb-result-item">
            ${
              r.tmdb_poster_url
                ? `<img src="${escapeHtml(r.tmdb_poster_url)}" alt="" />`
                : `<img alt="" />`
            }
            <div class="tmdb-result-item__info">
              <div class="tmdb-result-item__title">${escapeHtml(r.title)}</div>
              <div class="tmdb-result-item__year">${escapeHtml(
                String(r.release_year || 'Unknown year')
              )}</div>
            </div>
            <button type="button" class="btn btn--outline btn--sm" data-import-tmdb="${r.tmdb_id}">Import</button>
          </div>
        `
        )
        .join('');
      tmdbResultsBox.hidden = false;
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      tmdbSearchBtn.disabled = false;
      tmdbSearchBtn.textContent = 'Search TMDB';
    }
  });

  tmdbResultsBox?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-import-tmdb]');
    if (!btn) return;
    const tmdbId = btn.getAttribute('data-import-tmdb');
    btn.disabled = true;
    btn.textContent = 'Importing...';
    try {
      const accessToken = await getAdminAccessToken();
      const details = await fetchTmdbDetails({
        id: tmdbId,
        type: isSeries ? 'tv' : 'movie',
        accessToken,
      });
      if (!details) return;

      document.getElementById('tf-tmdb-id').value = details.tmdb_id || '';
      document.getElementById('tf-title').value = details.title || '';
      if (!slugEditedManually) {
        document.getElementById('tf-slug').value = slugify(details.title);
      }
      document.getElementById('tf-year').value = details.release_year || '';
      document.getElementById('tf-genres').value = (details.genres || []).join(', ');
      document.getElementById('tf-synopsis').value = details.synopsis || '';
      document.getElementById('tf-tmdb-poster').value = details.tmdb_poster_url || '';
      document.getElementById('tf-backdrop').value = details.backdrop_url || '';

      if (isSeries) {
        document.getElementById('tf-end-year').value = details.end_year || '';
        document.getElementById('tf-seasons').value = details.seasons_count || '';
        document.getElementById('tf-creator').value = details.creator || '';
      } else {
        document.getElementById('tf-release-date').value = details.release_date || '';
        document.getElementById('tf-runtime').value = details.runtime_minutes || '';
        document.getElementById('tf-director').value = details.director || '';
      }

      updatePosterPreview();
      updateBackdropPreview();
      tmdbResultsBox.hidden = true;
      showToast('TMDB metadata imported. Review fields and save when ready.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Import';
    }
  });

  document.getElementById('tf-cancel-btn')?.addEventListener('click', closeModal);

  document.getElementById('title-editor-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('tf-save-btn');
    try {
      const title = document.getElementById('tf-title').value.trim();
      const slug = slugify(document.getElementById('tf-slug').value.trim() || title);
      if (!title || !slug) {
        throw new Error('Title and URL slug are required.');
      }

      const streamingLinks = readStreamingRows(streamList);
      const tmdbRaw = document.getElementById('tf-tmdb-id').value.trim();
      const yearRaw = document.getElementById('tf-year').value.trim();

      const payload = {
        tmdb_id: tmdbRaw ? Number(tmdbRaw) : null,
        title,
        slug,
        release_year: yearRaw ? Number(yearRaw) : null,
        genres: parseGenresInput(document.getElementById('tf-genres').value),
        synopsis: document.getElementById('tf-synopsis').value.trim() || null,
        tmdb_poster_url: document.getElementById('tf-tmdb-poster').value.trim() || null,
        custom_poster_url: document.getElementById('tf-custom-poster').value.trim() || null,
        backdrop_url: document.getElementById('tf-backdrop').value.trim() || null,
        streaming_links: streamingLinks,
        is_featured: document.getElementById('tf-featured').checked,
        is_trending: document.getElementById('tf-trending').checked,
        status: document.getElementById('tf-status').value,
      };

      if (isSeries) {
        const endRaw = document.getElementById('tf-end-year').value.trim();
        const seasonsRaw = document.getElementById('tf-seasons').value.trim();
        payload.end_year = endRaw ? Number(endRaw) : null;
        payload.seasons_count = seasonsRaw ? Number(seasonsRaw) : null;
        payload.creator = document.getElementById('tf-creator').value.trim() || null;
        payload.season_notes = document.getElementById('tf-season-notes').value.trim() || null;
      } else {
        const rd = document.getElementById('tf-release-date').value.trim();
        const rt = document.getElementById('tf-runtime').value.trim();
        payload.release_date = rd || null;
        payload.runtime_minutes = rt ? Number(rt) : null;
        payload.director = document.getElementById('tf-director').value.trim() || null;
        if (isBongo) {
          payload.language = document.getElementById('tf-language').value.trim() || 'Swahili';
          payload.cultural_note =
            document.getElementById('tf-cultural-note').value.trim() || null;
        } else {
          const rankRaw = document.getElementById('tf-trending-rank')?.value.trim();
          payload.trending_rank = rankRaw ? Number(rankRaw) : null;
        }
      }

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      const query = item.id
        ? state.client.from(kind).update(payload).eq('id', item.id)
        : state.client.from(kind).insert(payload);

      const { error } = await query;
      if (error) throw new Error(error.message);

      closeModal();
      showToast(`${label} saved successfully.`);
      await loadAllStudioData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = item.id ? `Update ${label}` : `Save ${label}`;
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Analysis Article Editor (Workflows 7 & 8)
// ---------------------------------------------------------------------------

function openArticleEditor(existingArticle = null) {
  const article = existingArticle || {};
  const articleCategories = state.categories.filter((c) => c.type === 'article_category');
  const categoryOptions = (articleCategories.length
    ? articleCategories
    : SITE_CONFIG.analysisCategories
  )
    .map((cat) => {
      const val = cat.id || '';
      const selected = article.category_id && article.category_id === val ? 'selected' : '';
      return `<option value="${escapeHtml(val)}" ${selected}>${escapeHtml(cat.name)}</option>`;
    })
    .join('');

  let currentSubject = '';
  if (article.movie_id) currentSubject = `movie:${article.movie_id}`;
  else if (article.series_id) currentSubject = `series:${article.series_id}`;
  else if (article.bongo_movie_id) currentSubject = `bongo:${article.bongo_movie_id}`;

  const subjectOptions = [
    `<option value="">Standalone Essay (No linked title)</option>`,
    ...state.movies.map(
      (m) =>
        `<option value="movie:${escapeHtml(m.id)}" ${
          currentSubject === `movie:${m.id}` ? 'selected' : ''
        }>Movie: ${escapeHtml(m.title)}</option>`
    ),
    ...state.series.map(
      (s) =>
        `<option value="series:${escapeHtml(s.id)}" ${
          currentSubject === `series:${s.id}` ? 'selected' : ''
        }>Series: ${escapeHtml(s.title)}</option>`
    ),
    ...state.bongoMovies.map(
      (b) =>
        `<option value="bongo:${escapeHtml(b.id)}" ${
          currentSubject === `bongo:${b.id}` ? 'selected' : ''
        }>Bongo Movie: ${escapeHtml(b.title)}</option>`
    ),
  ].join('');

  const html = `
    <form id="article-editor-form">
      <div class="admin-form-grid">
        <div class="form-group">
          <label class="form-label" for="af-title">Article Title *</label>
          <input id="af-title" class="form-input" type="text" required value="${escapeHtml(
            article.title || ''
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="af-slug">URL Slug *</label>
          <input id="af-slug" class="form-input" type="text" required value="${escapeHtml(
            article.slug || ''
          )}" />
        </div>
        <div class="form-group admin-form-span-2">
          <label class="form-label" for="af-subtitle">Editorial Subtitle</label>
          <input id="af-subtitle" class="form-input" type="text" value="${escapeHtml(
            article.subtitle || ''
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="af-category">Analysis Category</label>
          <select id="af-category" class="form-select">
            <option value="">Select category...</option>
            ${categoryOptions}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="af-subject">Linked Movie / Series / Bongo Movie</label>
          <select id="af-subject" class="form-select">${subjectOptions}</select>
        </div>
        <div class="form-group">
          <label class="form-label" for="af-author">Author Name</label>
          <input id="af-author" class="form-input" type="text" value="${escapeHtml(
            article.author_name || SITE_CONFIG.defaultAuthor
          )}" />
        </div>
        <div class="form-group">
          <label class="form-label" for="af-reading-time">Reading Time (minutes)</label>
          <input id="af-reading-time" class="form-input" type="number" min="1" placeholder="Auto-calculated if blank" value="${
            article.reading_time_minutes ?? ''
          }" />
        </div>
        <div class="form-group admin-form-span-2">
          <label class="form-label" for="af-excerpt">Excerpt</label>
          <textarea id="af-excerpt" class="form-textarea">${escapeHtml(
            article.excerpt || ''
          )}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label" for="af-cover-url">Cover Image URL</label>
          <input id="af-cover-url" class="form-input" type="url" value="${escapeHtml(
            article.cover_image_url || ''
          )}" />
          <div class="upload-box" style="margin-top: 0.45rem;">
            <img id="af-cover-preview" class="upload-preview upload-preview--wide" src="${escapeHtml(
              safeUrl(article.cover_image_url || '', '')
            )}" alt="" ${article.cover_image_url ? '' : 'hidden'} />
            <div class="upload-actions">
              <input id="af-cover-upload" type="file" accept="image/jpeg,image/png,image/webp,image/avif" />
              <button id="af-clear-cover" type="button" class="btn btn--outline btn--sm">Remove Cover</button>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label" for="af-cover-caption">Cover Caption</label>
          <input id="af-cover-caption" class="form-input" type="text" value="${escapeHtml(
            article.cover_caption || ''
          )}" />
          <div class="upload-box" style="margin-top: 0.45rem;">
            <input id="af-inline-upload" type="file" accept="image/jpeg,image/png,image/webp,image/avif" />
            <span class="form-hint">Upload &amp; insert inline article image at cursor</span>
          </div>
        </div>

        <div class="form-group admin-form-span-2">
          <label class="form-label" for="af-content">Article Body (Markdown) &amp; Live Preview</label>
          <div class="md-toolbar">
            <button type="button" class="md-tool-btn" data-md-insert="h2">H2</button>
            <button type="button" class="md-tool-btn" data-md-insert="h3">H3</button>
            <button type="button" class="md-tool-btn" data-md-insert="bold">Bold</button>
            <button type="button" class="md-tool-btn" data-md-insert="italic">Italic</button>
            <button type="button" class="md-tool-btn" data-md-insert="quote">Quote</button>
            <button type="button" class="md-tool-btn" data-md-insert="list">List</button>
            <button type="button" class="md-tool-btn" data-md-insert="rule">Rule</button>
            <button type="button" class="md-tool-btn" data-md-insert="link">Link</button>
          </div>
          <div class="md-split">
            <textarea id="af-content" class="form-textarea form-textarea--code" placeholder="Write long-form analysis in Markdown...">${escapeHtml(
              article.content || ''
            )}</textarea>
            <div id="af-preview" class="md-preview article-prose"></div>
          </div>
        </div>

        <div class="form-group">
          <label class="form-label" for="af-status">Publication Status</label>
          <select id="af-status" class="form-select">
            <option value="draft" ${article.status !== 'published' ? 'selected' : ''}>Draft (Private)</option>
            <option value="published" ${article.status === 'published' ? 'selected' : ''}>Published (Public)</option>
          </select>
        </div>
        <div class="form-group" style="justify-content: flex-end;">
          <label class="form-check">
            <input id="af-featured" type="checkbox" ${article.is_featured ? 'checked' : ''} />
            <span>Feature as Lead Analysis</span>
          </label>
        </div>
      </div>

      <div class="admin-modal__footer" style="margin: 1.5rem -1.5rem -1.5rem;">
        <button id="af-cancel-btn" type="button" class="btn btn--outline">Cancel</button>
        <button id="af-save-btn" type="submit" class="btn btn--gold">${
          article.id ? 'Update Article' : 'Save Article'
        }</button>
      </div>
    </form>
  `;

  openModal(article.id ? 'Edit Analysis Article' : 'Write Analysis Article', html);

  const titleInput = document.getElementById('af-title');
  const slugInput = document.getElementById('af-slug');
  let slugManuallyEdited = Boolean(article.slug);
  slugInput?.addEventListener('input', () => {
    slugManuallyEdited = true;
  });
  titleInput?.addEventListener('input', () => {
    if (!slugManuallyEdited && slugInput) {
      slugInput.value = slugify(titleInput.value);
    }
  });

  const contentArea = document.getElementById('af-content');
  const previewBox = document.getElementById('af-preview');
  const refreshPreview = () => {
    if (previewBox && contentArea) {
      previewBox.innerHTML =
        renderMarkdown(contentArea.value) ||
        '<p class="form-hint">Live formatted preview appears here as you write.</p>';
    }
  };
  refreshPreview();
  contentArea?.addEventListener('input', refreshPreview);

  const insertAtCursor = (snippet) => {
    if (!contentArea) return;
    const start = contentArea.selectionStart ?? contentArea.value.length;
    const end = contentArea.selectionEnd ?? contentArea.value.length;
    const before = contentArea.value.slice(0, start);
    const after = contentArea.value.slice(end);
    contentArea.value = `${before}${snippet}${after}`;
    contentArea.focus();
    contentArea.selectionStart = contentArea.selectionEnd = start + snippet.length;
    refreshPreview();
  };

  document.querySelectorAll('[data-md-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-md-insert');
      const snippets = {
        h2: '\n## Section Heading\n',
        h3: '\n### Subheading\n',
        bold: '**bold emphasis**',
        italic: '*italic emphasis*',
        quote: '\n> Key editorial pull-quote.\n',
        list: '\n- Observation point\n',
        rule: '\n---\n',
        link: '[Link text](https://example.com)',
      };
      insertAtCursor(snippets[kind] || '');
    });
  });

  const syncCoverPreview = (overrideUrl = '') => {
    const url = overrideUrl || document.getElementById('af-cover-url')?.value.trim() || '';
    const preview = document.getElementById('af-cover-preview');
    if (!preview) return;
    if (url) {
      preview.src = url.startsWith('blob:') ? url : safeUrl(url, '');
      preview.hidden = false;
    } else {
      preview.removeAttribute('src');
      preview.hidden = true;
    }
  };
  document.getElementById('af-cover-url')?.addEventListener('input', () => syncCoverPreview());
  document.getElementById('af-clear-cover')?.addEventListener('click', () => {
    const input = document.getElementById('af-cover-url');
    if (input) input.value = '';
    syncCoverPreview();
  });

  document.getElementById('af-cover-upload')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localBlobUrl = URL.createObjectURL(file);
    syncCoverPreview(localBlobUrl);
    try {
      showToast('Uploading cover image...');
      const url = await uploadMediaFile(file, 'articles/covers');
      document.getElementById('af-cover-url').value = url;
      syncCoverPreview(url);
      showToast('Cover image uploaded.');
    } catch (err) {
      syncCoverPreview();
      showToast(err.message, 'error');
    } finally {
      URL.revokeObjectURL(localBlobUrl);
    }
  });

  document.getElementById('af-inline-upload')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      showToast('Uploading inline article image...');
      const url = await uploadMediaFile(file, 'articles/inline');
      insertAtCursor(`\n![Frame caption](${url})\n`);
      showToast('Inline image uploaded and inserted into Markdown.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('af-cancel-btn')?.addEventListener('click', closeModal);

  document.getElementById('article-editor-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('af-save-btn');
    try {
      const title = document.getElementById('af-title').value.trim();
      const slug = slugify(document.getElementById('af-slug').value.trim() || title);
      if (!title || !slug) {
        throw new Error('Article title and URL slug are required.');
      }

      const subject = document.getElementById('af-subject').value;
      const [subType, subId] = subject ? subject.split(':') : ['', ''];
      const content = document.getElementById('af-content').value;
      const rtRaw = document.getElementById('af-reading-time').value.trim();

      const payload = {
        title,
        slug,
        subtitle: document.getElementById('af-subtitle').value.trim() || null,
        category_id: document.getElementById('af-category').value || null,
        excerpt: document.getElementById('af-excerpt').value.trim() || null,
        content,
        cover_image_url: document.getElementById('af-cover-url').value.trim() || null,
        cover_caption: document.getElementById('af-cover-caption').value.trim() || null,
        author_name:
          document.getElementById('af-author').value.trim() || SITE_CONFIG.defaultAuthor,
        reading_time_minutes: rtRaw ? Number(rtRaw) : estimateReadingMinutes(content),
        movie_id: subType === 'movie' ? subId : null,
        series_id: subType === 'series' ? subId : null,
        bongo_movie_id: subType === 'bongo' ? subId : null,
        is_featured: document.getElementById('af-featured').checked,
        status: document.getElementById('af-status').value,
      };

      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';

      const query = article.id
        ? state.client.from('articles').update(payload).eq('id', article.id)
        : state.client.from('articles').insert(payload);

      const { error } = await query;
      if (error) throw new Error(error.message);

      closeModal();
      showToast('Analysis article saved.');
      await loadAllStudioData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = article.id ? 'Update Article' : 'Save Article';
      }
    }
  });
}

// ---------------------------------------------------------------------------
// Global Dashboard Event Wiring
// ---------------------------------------------------------------------------

function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-admin-tab') === tabName);
  });
  document.querySelectorAll('[data-panel]').forEach((panel) => {
    panel.hidden = panel.getAttribute('data-panel') !== tabName;
  });

  const titles = {
    overview: 'Studio Overview',
    movies: 'Movies Catalog',
    series: 'Television Series',
    bongo: 'Bongo Movies',
    articles: 'Analysis Articles',
    featured: 'Featured & Trending',
    homepage: 'Homepage Content',
    brand: 'Brand Identity',
  };
  const titleEl = document.getElementById('admin-panel-title');
  if (titleEl) titleEl.textContent = titles[tabName] || 'Admin Studio';

  const topbarBtn = document.getElementById('admin-topbar-new-btn');
  if (topbarBtn) {
    const labelMap = {
      series: '+ Add Series',
      bongo: '+ Add Bongo Movie',
      articles: '+ Write Analysis',
    };
    topbarBtn.textContent = labelMap[tabName] || '+ Add Movie';
  }

  document.getElementById('admin-sidebar')?.classList.remove('is-open');
}

function findRecord(table, id) {
  const map = {
    movies: state.movies,
    series: state.series,
    bongo_movies: state.bongoMovies,
    articles: state.articles,
  };
  return (map[table] || []).find((row) => row.id === id) || null;
}

function wireDashboardEvents() {
  // Sidebar tabs & mobile toggle
  document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-admin-tab')));
  });
  document.getElementById('admin-sidebar-toggle')?.addEventListener('click', () => {
    document.getElementById('admin-sidebar')?.classList.toggle('is-open');
  });

  document.getElementById('admin-sign-out-btn')?.addEventListener('click', signOutAdmin);
  document.getElementById('admin-refresh-btn')?.addEventListener('click', async () => {
    try {
      await loadAllStudioData();
      showToast('Studio data refreshed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('admin-topbar-new-btn')?.addEventListener('click', () => {
    if (state.activeTab === 'series') openTitleEditor('series');
    else if (state.activeTab === 'bongo') openTitleEditor('bongo_movies');
    else if (state.activeTab === 'articles') openArticleEditor();
    else openTitleEditor('movies');
  });

  document.querySelectorAll('[data-quick-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-quick-action');
      if (action === 'movie') openTitleEditor('movies');
      else if (action === 'series') openTitleEditor('series');
      else if (action === 'bongo') openTitleEditor('bongo_movies');
      else if (action === 'article') openArticleEditor();
    });
  });

  document.getElementById('add-movie-btn')?.addEventListener('click', () => openTitleEditor('movies'));
  document.getElementById('add-series-btn')?.addEventListener('click', () => openTitleEditor('series'));
  document
    .getElementById('add-bongo-btn')
    ?.addEventListener('click', () => openTitleEditor('bongo_movies'));
  document.getElementById('add-article-btn')?.addEventListener('click', () => openArticleEditor());
  document.getElementById('admin-modal-close')?.addEventListener('click', closeModal);

  // Filter inputs
  [
    ['movies-search', 'movies-status-filter'],
    ['series-search', 'series-status-filter'],
    ['bongo-search', 'bongo-status-filter'],
    ['articles-search', 'articles-status-filter'],
  ].forEach(([searchId, statusId]) => {
    document.getElementById(searchId)?.addEventListener('input', renderAllPanels);
    document.getElementById(statusId)?.addEventListener('change', renderAllPanels);
  });

  // Delegated table & featured curation actions
  document.addEventListener('click', async (e) => {
    const editAttr = e.target.closest('[data-edit]')?.getAttribute('data-edit');
    if (editAttr) {
      const [table, id] = editAttr.split(':');
      const record = findRecord(table, id);
      if (!record) return;
      if (table === 'articles') openArticleEditor(record);
      else openTitleEditor(table, record);
      return;
    }

    const setHeroId = e.target.closest('[data-set-hero]')?.getAttribute('data-set-hero');
    if (setHeroId) {
      const movie = findRecord('movies', setHeroId);
      if (!movie) return;
      const linkedArticle = state.articles.find(
        (a) => a.status === 'published' && a.movie_id === movie.id
      );
      const payload = {
        slot_key: 'hero',
        title: movie.title,
        subtitle: movie.synopsis || null,
        media_url: movie.backdrop_url || resolvePosterUrl(movie) || null,
        cta_label: 'Read Analysis',
        cta_url: linkedArticle?.slug
          ? `/article?slug=${encodeURIComponent(linkedArticle.slug)}`
          : `/movie?slug=${encodeURIComponent(movie.slug)}`,
        target_type: 'movie',
        target_id: movie.id,
        metadata: {
          release_year: movie.release_year || null,
          genres: Array.isArray(movie.genres) ? movie.genres : [],
          movie_slug: movie.slug,
          poster_url: resolvePosterUrl(movie) || null,
        },
        is_active: true,
      };
      const { error } = await state.client
        .from('featured_content')
        .upsert(payload, { onConflict: 'slot_key' });
      if (error) {
        showToast(error.message, 'error');
      } else {
        await state.client.from('movies').update({ is_featured: true }).eq('id', movie.id);
        showToast(`"${movie.title}" set as Homepage Hero.`);
        await loadAllStudioData();
      }
      return;
    }

    const statusAttr = e.target.closest('[data-toggle-status]')?.getAttribute('data-toggle-status');
    if (statusAttr) {
      const [table, id] = statusAttr.split(':');
      const record = findRecord(table, id);
      if (!record) return;
      const nextStatus = record.status === 'published' ? 'draft' : 'published';
      const { error } = await state.client
        .from(table)
        .update({ status: nextStatus })
        .eq('id', id);
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast(`Status updated to ${nextStatus}.`);
        await loadAllStudioData();
      }
      return;
    }

    const deleteAttr = e.target.closest('[data-delete]')?.getAttribute('data-delete');
    if (deleteAttr) {
      const [table, id] = deleteAttr.split(':');
      const record = findRecord(table, id);
      if (!record) return;
      const confirmed = await confirmAction(
        `Delete "${record.title}" permanently? This action cannot be undone.`
      );
      if (!confirmed) return;

      const { error } = await state.client.from(table).delete().eq('id', id);
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast(`"${record.title}" deleted.`);
        await loadAllStudioData();
      }
    }
  });

  document.addEventListener('change', async (e) => {
    const flagAttr = e.target.getAttribute('data-flag-toggle');
    if (flagAttr) {
      const [table, id, field] = flagAttr.split(':');
      const { error } = await state.client
        .from(table)
        .update({ [field]: e.target.checked })
        .eq('id', id);
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast('Curation flag updated.');
        await loadAllStudioData();
      }
      return;
    }

    const rankId = e.target.getAttribute('data-rank-input');
    if (rankId) {
      const val = e.target.value.trim();
      const { error } = await state.client
        .from('movies')
        .update({ trending_rank: val ? Number(val) : null })
        .eq('id', rankId);
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast('Trending rank saved.');
        await loadAllStudioData();
      }
    }
  });

  // Homepage hero quick-fill, live preview, remove & save
  document.getElementById('hero-quick-movie')?.addEventListener('change', (e) => {
    const movie = state.movies.find((m) => m.id === e.target.value);
    const targetInput = document.getElementById('hero-slot-target-id');
    const metaNote = document.getElementById('hero-slot-meta-note');
    if (!movie) {
      if (targetInput) targetInput.value = '';
      if (metaNote) metaNote.textContent = '';
      return;
    }
    const linkedArticle = state.articles.find(
      (a) => a.status === 'published' && a.movie_id === movie.id
    );
    if (targetInput) targetInput.value = movie.id;
    document.getElementById('hero-slot-title').value = movie.title || '';
    document.getElementById('hero-slot-subtitle').value = movie.synopsis || '';
    document.getElementById('hero-slot-media').value =
      movie.backdrop_url || resolvePosterUrl(movie) || '';
    document.getElementById('hero-slot-cta-label').value = 'Read Analysis';
    document.getElementById('hero-slot-cta-url').value = linkedArticle?.slug
      ? `/article?slug=${encodeURIComponent(linkedArticle.slug)}`
      : `/movie?slug=${encodeURIComponent(movie.slug)}`;
    if (metaNote) {
      const parts = [
        movie.release_year,
        Array.isArray(movie.genres) ? movie.genres.slice(0, 3).join(', ') : '',
      ].filter(Boolean);
      metaNote.textContent = parts.length ? `Selected metadata: ${parts.join(' · ')}` : '';
    }
    syncHeroPreview();
  });

  document.getElementById('hero-slot-media')?.addEventListener('input', () => syncHeroPreview());

  document.getElementById('hero-slot-remove-image')?.addEventListener('click', () => {
    const mediaInput = document.getElementById('hero-slot-media');
    if (mediaInput) mediaInput.value = '';
    syncHeroPreview();
    showToast('Hero image cleared. Click Save Hero Settings to apply.');
  });

  document.getElementById('hero-slot-upload')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localBlobUrl = URL.createObjectURL(file);
    syncHeroPreview(localBlobUrl);
    try {
      showToast('Uploading hero backdrop...');
      const url = await uploadMediaFile(file, 'hero');
      document.getElementById('hero-slot-media').value = url;
      syncHeroPreview(url);
      showToast('Hero backdrop uploaded.');
    } catch (err) {
      syncHeroPreview();
      showToast(err.message, 'error');
    } finally {
      URL.revokeObjectURL(localBlobUrl);
    }
  });

  document.getElementById('hero-slot-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const targetMovieId = document.getElementById('hero-slot-target-id')?.value.trim() || '';
    const linkedMovie = targetMovieId ? findRecord('movies', targetMovieId) : null;
    const metadata = linkedMovie
      ? {
          release_year: linkedMovie.release_year || null,
          genres: Array.isArray(linkedMovie.genres) ? linkedMovie.genres : [],
          movie_slug: linkedMovie.slug,
          poster_url: resolvePosterUrl(linkedMovie) || null,
        }
      : {};

    const payload = {
      slot_key: 'hero',
      title: document.getElementById('hero-slot-title').value.trim() || null,
      subtitle: document.getElementById('hero-slot-subtitle').value.trim() || null,
      media_url: document.getElementById('hero-slot-media').value.trim() || null,
      cta_label: document.getElementById('hero-slot-cta-label').value.trim() || null,
      cta_url: document.getElementById('hero-slot-cta-url').value.trim() || null,
      target_type: linkedMovie ? 'movie' : 'custom',
      target_id: linkedMovie ? linkedMovie.id : null,
      metadata,
      is_active: document.getElementById('hero-slot-active').checked,
    };

    const { error } = await state.client
      .from('featured_content')
      .upsert(payload, { onConflict: 'slot_key' });
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Homepage hero settings saved.');
      await loadAllStudioData();
    }
  });

  document.getElementById('youtube-slot-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = document.getElementById('yt-slot-url').value.trim();
    const isActive = document.getElementById('yt-slot-active').checked;
    if (url && !extractYouTubeId(url)) {
      showToast('Enter a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).', 'error');
      return;
    }

    const payload = {
      slot_key: 'youtube_section',
      title: document.getElementById('yt-slot-title').value.trim() || null,
      media_url: url || null,
      is_active: Boolean(isActive && url),
    };

    const { error } = await state.client
      .from('featured_content')
      .upsert(payload, { onConflict: 'slot_key' });
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast('Homepage YouTube settings saved.');
      await loadAllStudioData();
    }
  });

  // Brand Identity Management
  document.getElementById('brand-logo-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await validateImageFile(file, {
        allowedMimes: BRAND_LOGO_MIMES,
        maxBytes: MAX_BRAND_LOGO_BYTES,
        label: 'Primary logo',
      });
    } catch (err) {
      showToast(err.message, 'error');
      e.target.value = '';
      return;
    }
    if (state.pendingLogoPreviewUrl) {
      URL.revokeObjectURL(state.pendingLogoPreviewUrl);
    }
    state.pendingLogoFile = file;
    state.pendingLogoPreviewUrl = URL.createObjectURL(file);
    renderBrandPanel();
    showToast('Logo preview ready. Click Save Brand Identity to publish.');
  });

  document.getElementById('brand-favicon-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await validateImageFile(file, {
        allowedMimes: BRAND_FAVICON_MIMES,
        maxBytes: MAX_BRAND_FAVICON_BYTES,
        label: 'Favicon',
      });
    } catch (err) {
      showToast(err.message, 'error');
      e.target.value = '';
      return;
    }
    if (state.pendingFaviconPreviewUrl) {
      URL.revokeObjectURL(state.pendingFaviconPreviewUrl);
    }
    state.pendingFaviconFile = file;
    state.pendingFaviconPreviewUrl = URL.createObjectURL(file);
    renderBrandPanel();
    showToast('Favicon preview ready. Click Save Brand Identity to publish.');
  });

  document.getElementById('brand-site-name')?.addEventListener('input', updateLiveBrandPreview);
  document.getElementById('brand-tagline')?.addEventListener('input', updateLiveBrandPreview);

  document.getElementById('brand-discard-btn')?.addEventListener('click', () => {
    clearPendingBrandUploads();
    const siteNameInput = document.getElementById('brand-site-name');
    const taglineInput = document.getElementById('brand-tagline');
    if (siteNameInput) {
      siteNameInput.value = state.brandSettings?.site_name || DEFAULT_BRAND.siteName;
    }
    if (taglineInput) {
      taglineInput.value = state.brandSettings?.tagline || DEFAULT_BRAND.tagline;
    }
    renderBrandPanel();
    showToast('Unsaved brand changes discarded.');
  });

  document.getElementById('brand-identity-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.brandTableMissing) {
      showToast(
        'Run supabase/migrations/brand_identity.sql in Supabase SQL Editor first.',
        'error'
      );
      return;
    }

    const saveBtn = document.getElementById('brand-save-btn');
    const siteName = document.getElementById('brand-site-name')?.value.trim() || '';
    const tagline = document.getElementById('brand-tagline')?.value.trim() || '';

    if (!siteName || !tagline) {
      showToast('Both Website Name and Brand Tagline are required.', 'error');
      return;
    }

    const previousLogoPath = state.brandSettings?.logo_storage_path || null;
    const previousFaviconPath = state.brandSettings?.favicon_storage_path || null;

    let nextLogoUrl = state.brandSettings?.logo_url || null;
    let nextLogoPath = previousLogoPath;
    let nextFaviconUrl = state.brandSettings?.favicon_url || null;
    let nextFaviconPath = previousFaviconPath;

    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving Brand Identity...';
    }

    try {
      if (state.pendingLogoFile) {
        const uploadedLogo = await uploadBrandAsset(state.pendingLogoFile, 'logo');
        nextLogoUrl = uploadedLogo.publicUrl;
        nextLogoPath = uploadedLogo.storagePath;
      }

      if (state.pendingFaviconFile) {
        const uploadedFavicon = await uploadBrandAsset(state.pendingFaviconFile, 'favicon');
        nextFaviconUrl = uploadedFavicon.publicUrl;
        nextFaviconPath = uploadedFavicon.storagePath;
      }

      const payload = {
        key: 'primary',
        site_name: siteName,
        tagline,
        logo_url: nextLogoUrl,
        logo_storage_path: nextLogoPath,
        favicon_url: nextFaviconUrl,
        favicon_storage_path: nextFaviconPath,
        is_active: true,
      };

      const { data, error } = await state.client
        .from('brand_settings')
        .upsert(payload, { onConflict: 'key' })
        .select('*')
        .single();

      if (error) {
        throw new Error(error.message || 'Unable to save brand settings.');
      }

      // Clean up replaced assets only after database upsert succeeds
      if (state.pendingLogoFile && previousLogoPath && previousLogoPath !== nextLogoPath) {
        await removeStorageAssetQuietly(previousLogoPath);
      }
      if (
        state.pendingFaviconFile &&
        previousFaviconPath &&
        previousFaviconPath !== nextFaviconPath
      ) {
        await removeStorageAssetQuietly(previousFaviconPath);
      }

      clearPendingBrandUploads();
      clearBrandCache();
      state.brandSettings = data;
      applyBrandIdentity(data);
      renderBrandPanel();
      showToast('Brand Identity saved and applied across ReelScope.');
    } catch (err) {
      showToast(err.message || 'Failed to save brand identity.', 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Brand Identity';
      }
    }
  });

  document.getElementById('brand-restore-logo-btn')?.addEventListener('click', async () => {
    if (state.pendingLogoFile && !state.brandSettings?.logo_url) {
      clearPendingBrandUploads();
      renderBrandPanel();
      showToast('Pending logo cleared.');
      return;
    }

    const confirmed = await confirmAction(
      'Restore the original default ReelScope SVG logo across the website?'
    );
    if (!confirmed) return;

    const oldLogoPath = state.brandSettings?.logo_storage_path || null;
    const { data, error } = await state.client
      .from('brand_settings')
      .upsert(
        {
          key: 'primary',
          site_name:
            document.getElementById('brand-site-name')?.value.trim() || DEFAULT_BRAND.siteName,
          tagline:
            document.getElementById('brand-tagline')?.value.trim() || DEFAULT_BRAND.tagline,
          logo_url: null,
          logo_storage_path: null,
          favicon_url: state.brandSettings?.favicon_url || null,
          favicon_storage_path: state.brandSettings?.favicon_storage_path || null,
          is_active: true,
        },
        { onConflict: 'key' }
      )
      .select('*')
      .single();

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    if (oldLogoPath) {
      await removeStorageAssetQuietly(oldLogoPath);
    }
    if (state.pendingLogoPreviewUrl) {
      URL.revokeObjectURL(state.pendingLogoPreviewUrl);
      state.pendingLogoPreviewUrl = '';
    }
    state.pendingLogoFile = null;
    const logoInput = document.getElementById('brand-logo-file');
    if (logoInput) logoInput.value = '';

    clearBrandCache();
    state.brandSettings = data;
    applyBrandIdentity(data);
    renderBrandPanel();
    showToast('Default ReelScope logo restored.');
  });

  document.getElementById('brand-restore-favicon-btn')?.addEventListener('click', async () => {
    if (state.pendingFaviconFile && !state.brandSettings?.favicon_url) {
      if (state.pendingFaviconPreviewUrl) {
        URL.revokeObjectURL(state.pendingFaviconPreviewUrl);
        state.pendingFaviconPreviewUrl = '';
      }
      state.pendingFaviconFile = null;
      const faviconInput = document.getElementById('brand-favicon-file');
      if (faviconInput) faviconInput.value = '';
      renderBrandPanel();
      showToast('Pending favicon cleared.');
      return;
    }

    const confirmed = await confirmAction('Restore the original default ReelScope SVG favicon?');
    if (!confirmed) return;

    const oldFaviconPath = state.brandSettings?.favicon_storage_path || null;
    const { data, error } = await state.client
      .from('brand_settings')
      .upsert(
        {
          key: 'primary',
          site_name:
            document.getElementById('brand-site-name')?.value.trim() || DEFAULT_BRAND.siteName,
          tagline:
            document.getElementById('brand-tagline')?.value.trim() || DEFAULT_BRAND.tagline,
          logo_url: state.brandSettings?.logo_url || null,
          logo_storage_path: state.brandSettings?.logo_storage_path || null,
          favicon_url: null,
          favicon_storage_path: null,
          is_active: true,
        },
        { onConflict: 'key' }
      )
      .select('*')
      .single();

    if (error) {
      showToast(error.message, 'error');
      return;
    }

    if (oldFaviconPath) {
      await removeStorageAssetQuietly(oldFaviconPath);
    }
    if (state.pendingFaviconPreviewUrl) {
      URL.revokeObjectURL(state.pendingFaviconPreviewUrl);
      state.pendingFaviconPreviewUrl = '';
    }
    state.pendingFaviconFile = null;
    const faviconInput = document.getElementById('brand-favicon-file');
    if (faviconInput) faviconInput.value = '';

    clearBrandCache();
    state.brandSettings = data;
    applyBrandIdentity(data);
    renderBrandPanel();
    showToast('Default ReelScope favicon restored.');
  });
}

// ---------------------------------------------------------------------------
// Bootstrap (Fail-Closed Auth Gate)
// ---------------------------------------------------------------------------

async function initAdminDashboard() {
  let authResult = null;
  try {
    authResult = await requireAdminSession();
  } catch {
    window.location.replace('/admin/login?reason=auth_required');
    return;
  }

  if (!authResult) {
    return;
  }

  state.client = authResult.client;
  state.adminRecord = authResult.adminRecord;

  // Lock down immediately if the session signs out or expires in another tab
  state.client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      window.location.replace('/admin/login?reason=signed_out');
    }
  });

  const emailEl = document.getElementById('admin-user-email');
  if (emailEl) {
    emailEl.textContent = authResult.user.email || authResult.adminRecord?.email || 'Administrator';
  }

  const gate = document.getElementById('admin-auth-gate');
  const shell = document.getElementById('admin-app-shell');
  if (gate) {
    gate.hidden = true;
    gate.setAttribute('aria-hidden', 'true');
  }
  if (shell) shell.hidden = false;

  wireDashboardEvents();

  try {
    await loadAllStudioData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAdminDashboard);
} else {
  initAdminDashboard();
}
