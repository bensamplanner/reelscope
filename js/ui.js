/**
 * ReelScope UI Components, Recognizable SVG Icons & XSS-Safe Renderers
 * Zero emoji icons; crisp custom inline SVGs throughout.
 */

import { SITE_CONFIG } from './config.js';
import { resolvePosterUrl } from './supabase.js';

export const ICONS = Object.freeze({
  arrowRight:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
  external:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
  film:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="1.5"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/></svg>',
  mail:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3 7 9 6 9-6"/></svg>',
  play:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>',
  whatsapp:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 20l1.4-4A8.5 8.5 0 1 1 8 19.2L3 20z"/><path d="M9.5 9.2c.2-.4.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2 0 .5-.1.6l-.5.6c-.1.1-.1.3 0 .5a6.4 6.4 0 0 0 2.7 2.4c.2.1.4 0 .5-.1l.6-.7c.2-.2.4-.2.6-.1l1.5.7c.3.1.4.3.4.5v.5c0 .4-.4.9-.9 1.1-.8.3-2.2.2-4-.7a9.7 9.7 0 0 1-4.1-4.1c-.6-1.2-.5-2.2-.2-2.7z"/></svg>',
  tiktok:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3v11.5a4 4 0 1 1-3.2-3.9"/><path d="M14 6.5c1.3 1.7 3.2 2.7 5.5 2.8"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4.5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none"/></svg>',
  facebook:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h-2.5A4.5 4.5 0 0 0 8 7.5V10H5.5v4H8v7h4v-7h3l.8-4H12V7.5c0-.6.4-1 1-1H15V3z"/></svg>',
  youtube:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><polygon points="10 9.2 16 12 10 14.8 10 9.2" fill="currentColor" stroke="none"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/></svg>',
  filter:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  tv:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="13" rx="1.5"/><path d="M8 21h8M9 3l3 3 3-3"/></svg>',
  book:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16z"/><path d="M8 7h8M8 11h6"/></svg>',
  globe:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>',
  chevronLeft:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
});

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeUrl(url, fallback = '#') {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed || /[\x00-\x1f\x7f\\]/.test(trimmed)) {
    return fallback;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) {
      return fallback;
    }
    try {
      const parsed = new URL(trimmed, 'https://reelscope.invalid');
      return parsed.origin === 'https://reelscope.invalid' ? trimmed : fallback;
    } catch {
      return fallback;
    }
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.hostname ? parsed.href : fallback;
    }
    if (parsed.protocol === 'mailto:') {
      return parsed.pathname && parsed.pathname.trim() ? parsed.href : fallback;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function formatDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export function extractYouTubeId(url) {
  if (!url || typeof url !== 'string') return '';
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return match ? match[1] : '';
}

/**
 * Minimal XSS-safe Markdown renderer for long-form editorial articles.
 */
export function renderMarkdown(markdown) {
  if (!markdown || typeof markdown !== 'string') return '';
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inList = false;

  const formatPlainInline = (text) => {
    let out = escapeHtml(text);
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    return out;
  };

  const formatInline = (text) => {
    const linkRegex = /\[([^\]]+)\]\(([^)\s]+)\)/g;
    let result = '';
    let lastIndex = 0;

    for (const match of text.matchAll(linkRegex)) {
      const matchIndex = match.index ?? 0;
      if (matchIndex > lastIndex) {
        result += formatPlainInline(text.slice(lastIndex, matchIndex));
      }

      const [fullMatch, rawLabel, rawHref] = match;
      const validatedHref = safeUrl(rawHref, '');
      if (!validatedHref) {
        result += formatPlainInline(fullMatch);
      } else {
        const cleanHref = escapeHtml(validatedHref);
        const external =
          validatedHref.startsWith('https://') || validatedHref.startsWith('http://')
            ? ' target="_blank" rel="noopener noreferrer"'
            : '';
        result += `<a href="${cleanHref}"${external}>${formatPlainInline(rawLabel)}</a>`;
      }

      lastIndex = matchIndex + fullMatch.length;
    }

    if (lastIndex < text.length) {
      result += formatPlainInline(text.slice(lastIndex));
    }

    return result;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      continue;
    }

    if (line === '---' || line === '***') {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push('<hr class="article-rule" />');
    } else if (/^!\[([^\]]*)\]\(([^)\s]+)\)$/.test(line)) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      const imgMatch = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      const alt = escapeHtml(imgMatch[1] || '');
      const validatedSrc = safeUrl(imgMatch[2], '');
      const allowedImgSrc =
        validatedSrc &&
        (validatedSrc.startsWith('https://') ||
          validatedSrc.startsWith('http://') ||
          validatedSrc.startsWith('/'))
          ? escapeHtml(validatedSrc)
          : '';
      if (allowedImgSrc) {
        html.push(
          `<figure class="article-inline-figure"><img src="${allowedImgSrc}" alt="${alt}" loading="lazy" decoding="async" />${
            alt ? `<figcaption>${alt}</figcaption>` : ''
          }</figure>`
        );
      }
    } else if (line.startsWith('### ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else if (line.startsWith('> ')) {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<blockquote><p>${formatInline(line.slice(2))}</p></blockquote>`);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        html.push('<ul>');
        inList = true;
      }
      html.push(`<li>${formatInline(line.slice(2))}</li>`);
    } else {
      if (inList) {
        html.push('</ul>');
        inList = false;
      }
      html.push(`<p>${formatInline(line)}</p>`);
    }
  }

  if (inList) {
    html.push('</ul>');
  }
  return html.join('\n');
}

/**
 * Generates responsive image attributes (with TMDB width srcset optimization when applicable)
 * and keeps loading lightweight on mobile and low-end devices.
 */
export function buildResponsiveImageAttrs(
  url,
  { variant = 'poster', priority = false, sizes: customSizes = '' } = {}
) {
  const cleanUrl = safeUrl(url, '');
  if (!cleanUrl || cleanUrl === '#') {
    return { src: '', srcset: '', sizes: '', loadingAttr: '' };
  }

  let resolvedSrc = cleanUrl;
  let srcset = '';
  let sizes = '';
  const tmdbMatch = cleanUrl.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.+)$/);

  if (tmdbMatch) {
    const [, prefix, sizeSegment, filePath] = tmdbMatch;
    if (variant === 'backdrop' || variant === 'wide') {
      if (sizeSegment === 'original') {
        resolvedSrc = `${prefix}w1280${filePath}`;
      }
      srcset = `${prefix}w780${filePath} 780w, ${prefix}w1280${filePath} 1280w`;
      sizes = customSizes || '(max-width: 768px) 100vw, 1440px';
    } else {
      if (sizeSegment === 'original') {
        resolvedSrc = `${prefix}w500${filePath}`;
      }
      srcset = `${prefix}w342${filePath} 342w, ${prefix}w500${filePath} 500w, ${prefix}w780${filePath} 780w`;
      sizes = customSizes || '(max-width: 640px) 46vw, (max-width: 1080px) 30vw, 290px';
    }
  }

  const loadingAttr = priority
    ? 'loading="eager" fetchpriority="high" decoding="async"'
    : 'loading="lazy" decoding="async"';

  return { src: resolvedSrc, srcset, sizes, loadingAttr };
}

/**
 * Resolves the best real visual (linked movie/series/bongo poster or article cover image)
 * without inventing unrelated placeholders.
 */
export function resolveArticleArtwork(article) {
  if (!article) return { url: '', isPortrait: false, alt: '' };
  const subject = article.movies || article.series || article.bongo_movies || null;
  const posterUrl = resolvePosterUrl(subject);
  if (posterUrl) {
    return {
      url: posterUrl,
      isPortrait: true,
      alt: `${subject.title || article.title || 'Film'} poster`,
    };
  }
  if (article.cover_image_url) {
    return {
      url: article.cover_image_url,
      isPortrait: false,
      alt: article.title || 'Article cover',
    };
  }
  return { url: '', isPortrait: false, alt: '' };
}

export function renderResponsiveImgTag(
  url,
  alt,
  {
    className = '',
    variant = 'poster',
    priority = false,
    sizes: customSizes = '',
    fallbackLabel = '',
    decorative = false,
  } = {}
) {
  const { src, srcset, sizes, loadingAttr } = buildResponsiveImageAttrs(url, {
    variant,
    priority,
    sizes: customSizes,
  });
  if (!src) return '';
  const attrs = [
    className ? `class="${escapeHtml(className)}"` : '',
    `src="${escapeHtml(src)}"`,
    srcset ? `srcset="${escapeHtml(srcset)}"` : '',
    sizes ? `sizes="${escapeHtml(sizes)}"` : '',
    `alt="${decorative ? '' : escapeHtml(alt)}"`,
    decorative ? 'aria-hidden="true"' : '',
    loadingAttr,
    fallbackLabel ? `data-img-fallback="${escapeHtml(fallbackLabel)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<img ${attrs}>`;
}

export function renderPosterCard(item, { href, variant = 'movie', badgeText = '' } = {}) {
  const posterUrl = resolvePosterUrl(item);
  const title = escapeHtml(item.title || 'Untitled');
  const year = item.release_year ? String(item.release_year) : '';
  const genre =
    Array.isArray(item.genres) && item.genres.length > 0 ? escapeHtml(item.genres[0]) : '';
  const metaParts = [year, genre].filter(Boolean);
  if (variant === 'series' && item.seasons_count) {
    metaParts.push(`${item.seasons_count} ${item.seasons_count === 1 ? 'Season' : 'Seasons'}`);
  }
  if (variant === 'bongo' && item.language) {
    metaParts.push(escapeHtml(item.language));
  }

  const cardClass = variant === 'bongo' ? 'poster-card poster-card--bongo' : 'poster-card';
  const targetUrl = escapeHtml(safeUrl(href, '/movies'));

  return `
    <article class="${cardClass}">
      <a href="${targetUrl}">
        <div class="poster-card__frame">
          ${
            posterUrl
              ? renderResponsiveImgTag(posterUrl, `${item.title || 'Untitled'} poster`, {
                  className: 'poster-card__img',
                  variant: 'poster',
                  fallbackLabel: item.title || 'Untitled',
                })
              : `<div class="poster-card__fallback">${ICONS.film}<span>${title}</span></div>`
          }
          <div class="poster-card__scrim" aria-hidden="true"></div>
          ${badgeText ? `<span class="poster-card__badge">${escapeHtml(badgeText)}</span>` : ''}
          <span class="poster-card__hover-cue" aria-hidden="true">View Details ${ICONS.arrowRight}</span>
        </div>
        <div class="poster-card__body">
          ${metaParts.length ? `<div class="poster-card__meta">${metaParts.join(' &middot; ')}</div>` : ''}
          <h3 class="poster-card__title">${title}</h3>
          ${item.synopsis ? `<p class="poster-card__excerpt">${escapeHtml(item.synopsis)}</p>` : ''}
        </div>
      </a>
    </article>
  `;
}

export function renderFeaturedAnalysis(article) {
  const categoryName = article.categories?.name || 'Film Analysis';
  const author = article.author_name || SITE_CONFIG.defaultAuthor;
  const dateStr = formatDate(article.published_at || article.created_at);
  const readingTime = article.reading_time_minutes
    ? `${article.reading_time_minutes} min read`
    : '';
  const href = `/article?slug=${encodeURIComponent(article.slug)}`;
  const subject = article.movies || article.series || article.bongo_movies || null;
  const rawVisual =
    article.cover_image_url ||
    subject?.backdrop_url ||
    resolvePosterUrl(subject) ||
    '/images/hero-matte.svg';
  const coverUrl = safeUrl(rawVisual, '/images/hero-matte.svg');

  return `
    <article class="featured-analysis">
      <a class="featured-analysis__media" href="${escapeHtml(href)}">
        ${renderResponsiveImgTag(coverUrl, article.title || 'Featured analysis', {
          variant: 'wide',
        })}
      </a>
      <div class="featured-analysis__body">
        <div>
          <div class="featured-analysis__meta">
            <span>${escapeHtml(categoryName)}</span>
            ${dateStr ? `<span>&middot;</span><span>${escapeHtml(dateStr)}</span>` : ''}
            ${readingTime ? `<span>&middot;</span><span>${escapeHtml(readingTime)}</span>` : ''}
          </div>
          <h3 class="featured-analysis__title">
            <a href="${escapeHtml(href)}">${escapeHtml(article.title)}</a>
          </h3>
          <p class="featured-analysis__subtitle">${escapeHtml(article.subtitle || article.excerpt || '')}</p>
        </div>
        <div class="featured-analysis__footer">
          <span class="featured-analysis__byline">By ${escapeHtml(author)}</span>
          <a class="btn btn--outline" href="${escapeHtml(href)}">
            <span>Read Analysis</span>
            ${ICONS.arrowRight}
          </a>
        </div>
      </div>
    </article>
  `;
}

export function renderArticleRow(article) {
  const categoryName = article.categories?.name || 'Analysis';
  const dateStr = formatDate(article.published_at || article.created_at);
  const href = `/article?slug=${encodeURIComponent(article.slug)}`;
  const artwork = resolveArticleArtwork(article);
  const hasMedia = Boolean(artwork.url);

  return `
    <article class="dispatch-row${hasMedia ? ' dispatch-row--with-media' : ''}">
      ${
        hasMedia
          ? `<a class="dispatch-row__thumb" href="${escapeHtml(href)}" aria-hidden="true" tabindex="-1">
              ${renderResponsiveImgTag(artwork.url, artwork.alt, {
                variant: 'poster',
                fallbackLabel: article.title || 'Essay',
              })}
            </a>`
          : ''
      }
      <div class="dispatch-row__meta">
        <span class="dispatch-row__category">${escapeHtml(categoryName)}</span>
        ${dateStr ? `<span class="dispatch-row__date">${escapeHtml(dateStr)}</span>` : ''}
      </div>
      <div>
        <h3 class="dispatch-row__title">
          <a href="${escapeHtml(href)}">${escapeHtml(article.title)}</a>
        </h3>
        ${article.excerpt ? `<p class="dispatch-row__excerpt">${escapeHtml(article.excerpt)}</p>` : ''}
      </div>
      <a class="dispatch-row__action" href="${escapeHtml(href)}">
        <span>Read Essay</span>
        ${ICONS.arrowRight}
      </a>
    </article>
  `;
}

export function renderLoadingSkeleton(count = 4) {
  const items = Array.from({ length: count }, () => `
    <div class="skeleton-card">
      <div class="skeleton-box skeleton-box--poster"></div>
      <div class="skeleton-box skeleton-box--short"></div>
      <div class="skeleton-box skeleton-box--line"></div>
    </div>
  `).join('');
  return `<div class="skeleton-grid" aria-busy="true" aria-label="Loading content">${items}</div>`;
}

export function renderEmptyState({ kicker, title, text, ctaLabel, ctaHref, variant = 'default' }) {
  const cls = variant === 'bongo' ? 'empty-state empty-state--bongo' : 'empty-state';
  return `
    <div class="${cls}">
      <div class="empty-state__content">
        ${kicker ? `<div class="empty-state__kicker">${escapeHtml(kicker)}</div>` : ''}
        <h3 class="empty-state__title">${escapeHtml(title)}</h3>
        <p class="empty-state__text">${escapeHtml(text)}</p>
      </div>
      ${
        ctaLabel && ctaHref
          ? `<a class="btn btn--outline" href="${escapeHtml(safeUrl(ctaHref))}"><span>${escapeHtml(ctaLabel)}</span>${ICONS.arrowRight}</a>`
          : ''
      }
    </div>
  `;
}

export function renderErrorState(message, retryId = '') {
  return `
    <div class="error-state" role="alert">
      <div>
        <h3 class="error-state__title">Content Temporarily Unavailable</h3>
        <p class="error-state__message">${escapeHtml(message)}</p>
      </div>
      ${
        retryId
          ? `<button type="button" class="btn btn--outline" data-retry="${escapeHtml(retryId)}">Retry</button>`
          : ''
      }
    </div>
  `;
}

export function renderGenrePills(genres = [], activeGenre = '') {
  const allActive = !activeGenre ? ' is-active' : '';
  const pills = [
    `<button type="button" class="filter-pill${allActive}" data-genre="">All Genres</button>`,
    ...genres.map((genre) => {
      const value = typeof genre === 'string' ? genre : genre.name;
      const isSelected = activeGenre.toLowerCase() === String(value).toLowerCase();
      return `<button type="button" class="filter-pill${isSelected ? ' is-active' : ''}" data-genre="${escapeHtml(value)}">${escapeHtml(value)}</button>`;
    }),
  ];
  return pills.join('');
}

export function renderStreamingLinks(links = []) {
  if (!Array.isArray(links) || links.length === 0) return '';
  const validLinks = links.filter((link) => link && link.platform && link.url);
  if (validLinks.length === 0) return '';

  return `
    <div class="detail-streaming">
      <h2 class="detail-subheading">Official Streaming</h2>
      <div class="streaming-list">
        ${validLinks
          .map((link) => {
            const url = safeUrl(link.url, '');
            if (!url || url === '#') return '';
            return `
              <a
                class="streaming-pill"
                href="${escapeHtml(url)}"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>Watch on ${escapeHtml(link.platform)}</span>
                ${ICONS.external}
              </a>
            `;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderLinkedTitleCard(titleItem, type) {
  if (!titleItem || !titleItem.slug) return '';
  const poster = resolvePosterUrl(titleItem);
  const href =
    type === 'series'
      ? `/series-detail?slug=${encodeURIComponent(titleItem.slug)}`
      : type === 'bongo'
        ? `/movie?type=bongo&slug=${encodeURIComponent(titleItem.slug)}`
        : `/movie?slug=${encodeURIComponent(titleItem.slug)}`;
  const typeLabel =
    type === 'series' ? 'Series' : type === 'bongo' ? 'Bongo Movie' : 'Featured Film';

  return `
    <aside class="linked-title-card" aria-label="Subject title">
      <div class="linked-title-card__poster">
        ${
          poster
            ? `<img src="${escapeHtml(safeUrl(poster))}" alt="${escapeHtml(titleItem.title)} poster" loading="lazy" decoding="async" />`
            : `<div class="poster-card__fallback">${ICONS.film}</div>`
        }
      </div>
      <div class="linked-title-card__body">
        <span class="linked-title-card__kicker">${escapeHtml(typeLabel)}</span>
        <h2 class="linked-title-card__title">${escapeHtml(titleItem.title)}</h2>
        ${
          titleItem.release_year
            ? `<p class="linked-title-card__meta">${escapeHtml(String(titleItem.release_year))}${
                Array.isArray(titleItem.genres) && titleItem.genres.length
                  ? ` &middot; ${escapeHtml(titleItem.genres.slice(0, 2).join(', '))}`
                  : ''
              }</p>`
            : ''
        }
        ${titleItem.synopsis ? `<p class="linked-title-card__synopsis">${escapeHtml(titleItem.synopsis)}</p>` : ''}
        <a class="btn btn--outline" href="${escapeHtml(href)}">
          <span>View Title Details</span>
          ${ICONS.arrowRight}
        </a>
      </div>
    </aside>
  `;
}

export function buildBreadcrumbs(items = []) {
  if (!Array.isArray(items) || items.length === 0) return '';
  return `
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        ${items
          .map((item, idx) => {
            const isLast = idx === items.length - 1;
            if (isLast || !item.href) {
              return `<li aria-current="page">${escapeHtml(item.label)}</li>`;
            }
            return `<li><a href="${escapeHtml(safeUrl(item.href))}">${escapeHtml(item.label)}</a></li>`;
          })
          .join('<li class="breadcrumbs__sep" aria-hidden="true">/</li>')}
      </ol>
    </nav>
  `;
}

const PRODUCTION_ORIGIN = 'https://reelscope1508.netlify.app';
const DEFAULT_OG_IMAGE = `${PRODUCTION_ORIGIN}/images/reelscope-og.png`;

function toAbsoluteSeoImage(rawUrl) {
  const safe = safeUrl(rawUrl, '');
  if (!safe || safe === '#') return DEFAULT_OG_IMAGE;
  if (safe.startsWith('http://') || safe.startsWith('https://')) return safe;
  if (safe.startsWith('/')) return `${PRODUCTION_ORIGIN}${safe}`;
  return DEFAULT_OG_IMAGE;
}

function upsertMetaTag(attrName, attrValue, content) {
  if (!content || typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', String(content));
}

export function updateSeoMetadata({
  title,
  description,
  canonicalPath,
  ogType = 'website',
  imageUrl,
  imageAlt,
} = {}) {
  if (typeof document === 'undefined') return;

  const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : document.title;
  const cleanDescription = typeof description === 'string' ? description.trim() : '';
  const canonicalUrl = canonicalPath
    ? `${PRODUCTION_ORIGIN}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`
    : `${PRODUCTION_ORIGIN}${window.location.pathname}${window.location.search}`;
  const resolvedImage = toAbsoluteSeoImage(imageUrl);
  const resolvedAlt =
    typeof imageAlt === 'string' && imageAlt.trim() ? imageAlt.trim() : cleanTitle;

  document.title = cleanTitle;

  let canonicalLink = document.head.querySelector('link[rel="canonical"]');
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalUrl);

  if (cleanDescription) {
    upsertMetaTag('name', 'description', cleanDescription);
    upsertMetaTag('property', 'og:description', cleanDescription);
    upsertMetaTag('name', 'twitter:description', cleanDescription);
  }

  upsertMetaTag('property', 'og:type', ogType);
  upsertMetaTag('property', 'og:title', cleanTitle);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', resolvedImage);
  upsertMetaTag('property', 'og:image:alt', resolvedAlt);

  upsertMetaTag('name', 'twitter:title', cleanTitle);
  upsertMetaTag('name', 'twitter:image', resolvedImage);
  upsertMetaTag('name', 'twitter:image:alt', resolvedAlt);
}
