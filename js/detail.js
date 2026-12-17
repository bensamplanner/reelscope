/**
 * ReelScope Title Detail Controller
 * Drives /movie (?slug= & optional ?type=bongo) and /series-detail (?slug=).
 */

import { fetchTitleDetail, resolvePosterUrl } from './supabase.js';
import {
  ICONS,
  escapeHtml,
  safeUrl,
  formatDate,
  buildBreadcrumbs,
  renderStreamingLinks,
  renderArticleRow,
  renderResponsiveImgTag,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
  updateSeoMetadata,
} from './ui.js';

function initDetailPage() {
  const main = document.querySelector('[data-detail-page]');
  if (!main) return;

  const pageKind = main.getAttribute('data-detail-page') || 'movie';
  const params = new URLSearchParams(window.location.search);
  const slug = (params.get('slug') || '').trim();
  const isBongo = pageKind === 'movie' && params.get('type') === 'bongo';
  const effectiveType = pageKind === 'series' ? 'series' : isBongo ? 'bongo' : 'movie';

  const heroContainer = document.getElementById('detail-hero-container');
  const articlesContainer = document.getElementById('detail-articles-container');

  const backHref =
    effectiveType === 'series' ? '/series' : isBongo ? '/bongo-movies' : '/movies';
  const backLabel =
    effectiveType === 'series' ? 'Series' : isBongo ? 'Bongo Movies' : 'Movies';

  async function loadDetail() {
    if (!slug) {
      if (heroContainer) {
        heroContainer.innerHTML = `<div class="container">${renderEmptyState({
          kicker: backLabel,
          title: 'No title was selected.',
          text: `Choose a ${effectiveType === 'series' ? 'series' : 'film'} from the ${backLabel} index to view its synopsis, metadata, and linked analysis.`,
          ctaLabel: `Browse ${backLabel}`,
          ctaHref: backHref,
          variant: isBongo ? 'bongo' : 'default',
        })}</div>`;
      }
      if (articlesContainer) articlesContainer.innerHTML = '';
      return;
    }

    if (heroContainer) heroContainer.innerHTML = `<div class="container">${renderLoadingSkeleton(2)}</div>`;
    if (articlesContainer) articlesContainer.innerHTML = renderLoadingSkeleton(2);

    const { configured, error, item, articles } = await fetchTitleDetail({
      type: effectiveType,
      slug,
    });

    if (error) {
      if (heroContainer) {
        heroContainer.innerHTML = `<div class="container">${renderErrorState(error, 'detail')}</div>`;
        const retryBtn = heroContainer.querySelector('[data-retry="detail"]');
        if (retryBtn) retryBtn.addEventListener('click', loadDetail);
      }
      if (articlesContainer) articlesContainer.innerHTML = '';
      return;
    }

    if (!configured || !item) {
      if (heroContainer) {
        heroContainer.innerHTML = `<div class="container">${renderEmptyState({
          kicker: configured ? 'Title Not Found' : 'Database Not Connected',
          title: configured
            ? 'This title could not be found.'
            : 'Title details are awaiting database connection.',
          text: configured
            ? 'The record may have been unpublished or moved. Return to the catalog to browse published entries.'
            : 'Once Supabase is connected and published titles exist, full details, streaming links, and essays load here.',
          ctaLabel: `Return to ${backLabel}`,
          ctaHref: backHref,
          variant: isBongo ? 'bongo' : 'default',
        })}</div>`;
      }
      if (articlesContainer) articlesContainer.innerHTML = '';
      return;
    }

    const posterUrl = resolvePosterUrl(item);
    const backdropUrl = item.backdrop_url ? safeUrl(item.backdrop_url, '') : '';
    const title = escapeHtml(item.title);
    const detailCanonicalPath =
      effectiveType === 'series'
        ? `/series-detail?slug=${encodeURIComponent(item.slug || slug)}`
        : `/movie?slug=${encodeURIComponent(item.slug || slug)}${isBongo ? '&type=bongo' : ''}`;
    updateSeoMetadata({
      title: `${item.title} — ReelScope`,
      description:
        item.synopsis ||
        `${item.title}${item.release_year ? ` (${item.release_year})` : ''} credits, streaming links, and analysis on ReelScope.`,
      canonicalPath: detailCanonicalPath,
      ogType: 'website',
      imageUrl: backdropUrl || posterUrl,
      imageAlt: `${item.title} — ReelScope`,
    });

    const yearText =
      effectiveType === 'series'
        ? item.release_year
          ? item.end_year
            ? `${item.release_year}–${item.end_year}`
            : `${item.release_year}–Present`
          : ''
        : item.release_date
          ? formatDate(item.release_date)
          : item.release_year
            ? String(item.release_year)
            : '';

    const factItems = [];
    if (yearText) {
      factItems.push(`<span>${ICONS.calendar}<span>${escapeHtml(yearText)}</span></span>`);
    }
    if (effectiveType === 'series' && item.seasons_count) {
      factItems.push(
        `<span>${ICONS.tv}<span>${item.seasons_count} ${
          item.seasons_count === 1 ? 'Season' : 'Seasons'
        }</span></span>`
      );
    }
    if (item.runtime_minutes) {
      factItems.push(`<span>${ICONS.clock}<span>${item.runtime_minutes} min</span></span>`);
    }
    if (effectiveType === 'series' && item.creator) {
      factItems.push(`<span>Created by ${escapeHtml(item.creator)}</span>`);
    } else if (item.director) {
      factItems.push(`<span>Directed by ${escapeHtml(item.director)}</span>`);
    }
    if (isBongo && item.language) {
      factItems.push(`<span>${ICONS.globe}<span>${escapeHtml(item.language)}</span></span>`);
    }

    const genresHtml =
      Array.isArray(item.genres) && item.genres.length > 0
        ? `<div class="detail-genres">${item.genres
            .map(
              (g) =>
                `<a class="genre-tag" href="${escapeHtml(backHref)}?genre=${encodeURIComponent(g)}">${escapeHtml(g)}</a>`
            )
            .join('')}</div>`
        : '';

    const specialBoxHtml =
      effectiveType === 'series' && item.season_notes
        ? `<div class="detail-box"><h2 class="detail-subheading">Season Information</h2><p>${escapeHtml(
            item.season_notes
          )}</p></div>`
        : isBongo && item.cultural_note
          ? `<div class="detail-box detail-box--bongo"><h2 class="detail-subheading">Cultural &amp; Storytelling Context</h2><p>${escapeHtml(
              item.cultural_note
            )}</p></div>`
          : '';

    const streamingHtml = renderStreamingLinks(item.streaming_links);
    const tmdbNotice = item.tmdb_id
      ? `<p class="tmdb-attribution">Film reference metadata retrieved via The Movie Database (TMDB). This product uses the TMDB API but is not endorsed or certified by TMDB.</p>`
      : '';

    if (heroContainer) {
      heroContainer.innerHTML = `
        ${
          backdropUrl
            ? `<div class="detail-hero__backdrop">${renderResponsiveImgTag(backdropUrl, '', {
                variant: 'backdrop',
                priority: false,
                decorative: true,
              })}</div>`
            : ''
        }
        <div class="container">
          ${buildBreadcrumbs([
            { label: 'Home', href: '/' },
            { label: backLabel, href: backHref },
            { label: item.title },
          ])}
          <div class="detail-grid">
            <div class="detail-poster">
              ${
                posterUrl
                  ? renderResponsiveImgTag(posterUrl, `${item.title} poster`, {
                      variant: 'poster',
                      priority: true,
                      sizes: '(max-width: 820px) 260px, 310px',
                      fallbackLabel: item.title || 'Poster',
                    })
                  : `<div class="poster-card__fallback">${ICONS.film}<span>${title}</span></div>`
              }
            </div>
            <div>
              <div class="detail-kicker${isBongo ? ' detail-kicker--bongo' : ''}">${escapeHtml(
                effectiveType === 'series'
                  ? 'Television Series'
                  : isBongo
                    ? 'Bongo Cinema'
                    : 'Feature Film'
              )}</div>
              <h1 class="detail-title">${title}</h1>
              ${factItems.length ? `<div class="detail-facts">${factItems.join('')}</div>` : ''}
              ${genresHtml}
              ${item.synopsis ? `<p class="detail-synopsis">${escapeHtml(item.synopsis)}</p>` : ''}
              ${specialBoxHtml}
              ${streamingHtml}
              ${tmdbNotice}
            </div>
          </div>
        </div>
      `;
    }

    if (articlesContainer) {
      if (articles.length > 0) {
        articlesContainer.innerHTML = `<div class="dispatch-list">${articles
          .map(renderArticleRow)
          .join('')}</div>`;
      } else {
        articlesContainer.innerHTML = renderEmptyState({
          kicker: 'Editorial Coverage',
          title: `No analysis essays are linked to ${item.title} yet.`,
          text: 'Check the Analysis archive for broader film criticism, character studies, and storytelling breakdowns.',
          ctaLabel: 'Explore Analysis Archive',
          ctaHref: '/analysis',
          variant: isBongo ? 'bongo' : 'default',
        });
      }
    }
  }

  loadDetail();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDetailPage);
} else {
  initDetailPage();
}
