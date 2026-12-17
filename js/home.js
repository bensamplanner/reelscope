/**
 * ReelScope Homepage Orchestration
 * Loads live Supabase content when connected and presents poised editorial empty states.
 */

import { fetchHomepageData } from './supabase.js';
import {
  escapeHtml,
  safeUrl,
  extractYouTubeId,
  buildResponsiveImageAttrs,
  renderPosterCard,
  renderFeaturedAnalysis,
  renderArticleRow,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from './ui.js';

function applyHeroUpdate(hero) {
  if (!hero) return;
  const section = document.querySelector('.hero');
  const img = document.getElementById('hero-backdrop-img');
  const kicker = document.getElementById('hero-kicker');
  const metaWrap = document.getElementById('hero-meta');
  const metaYear = document.getElementById('hero-meta-year');
  const metaGenres = document.getElementById('hero-meta-genres');
  const heading = document.getElementById('hero-heading');
  const subtitle = document.getElementById('hero-subtitle');
  const primaryCta = document.getElementById('hero-primary-cta');
  const posterWrap = document.getElementById('hero-poster-wrap');
  const posterImg = document.getElementById('hero-poster-img');
  const asideTitle = document.getElementById('hero-aside-title');
  const asideCopy = document.getElementById('hero-aside-copy');
  const asideLink = document.getElementById('hero-aside-link');
  const asideKicker = document.getElementById('hero-aside-kicker');

  if (img && hero.imageUrl) {
    const attrs = buildResponsiveImageAttrs(hero.imageUrl, {
      variant: 'backdrop',
      priority: true,
    });
    if (attrs.src) {
      delete img.dataset.fallbackApplied;
      img.src = attrs.src;
      if (attrs.srcset) img.srcset = attrs.srcset;
      else img.removeAttribute('srcset');
      if (attrs.sizes) img.sizes = attrs.sizes;
      else img.removeAttribute('sizes');
      if (hero.title) {
        img.alt = `${hero.title} cinematic backdrop`;
      }
      section?.classList.add('hero--has-backdrop');
    }
  }

  if (hero.title) {
    if (kicker) {
      kicker.textContent = 'REELSCOPE — SEE BEYOND THE SCREEN.';
    }
    if (heading) {
      heading.textContent = hero.title;
    }
    if (subtitle && hero.subtitle) {
      subtitle.textContent = hero.subtitle;
    }

    const hasMeta = Boolean(
      hero.releaseYear || (Array.isArray(hero.genres) && hero.genres.length > 0)
    );
    if (metaWrap && hasMeta) {
      if (metaYear) {
        if (hero.releaseYear) {
          metaYear.textContent = String(hero.releaseYear);
          metaYear.hidden = false;
        } else {
          metaYear.hidden = true;
        }
      }
      if (metaGenres) {
        const genres = Array.isArray(hero.genres) ? hero.genres.slice(0, 3) : [];
        metaGenres.innerHTML = genres
          .map((g) => `<span class="hero__meta-genre">${escapeHtml(g)}</span>`)
          .join('');
      }
      metaWrap.hidden = false;
    }

    if (primaryCta) {
      const ctaSpan = primaryCta.querySelector('span');
      if (ctaSpan) {
        ctaSpan.textContent = hero.ctaText || 'Read Analysis';
      }
      if (hero.ctaUrl) {
        primaryCta.href = safeUrl(hero.ctaUrl, '/analysis');
      }
    }

    if (posterWrap && posterImg && hero.posterUrl) {
      const pAttrs = buildResponsiveImageAttrs(hero.posterUrl, { variant: 'poster' });
      if (pAttrs.src) {
        posterImg.src = pAttrs.src;
        if (pAttrs.srcset) posterImg.srcset = pAttrs.srcset;
        posterImg.alt = `${hero.title} poster`;
        posterWrap.hidden = false;
      }
    }

    if (asideTitle) {
      if (asideKicker) asideKicker.textContent = 'In The Frame';
      asideTitle.textContent = hero.title;
      if (asideCopy) {
        asideCopy.textContent =
          hero.releaseYear || (hero.genres && hero.genres.length)
            ? [hero.releaseYear, ...(hero.genres || []).slice(0, 2)].filter(Boolean).join(' · ')
            : 'Featured ReelScope selection.';
      }
      if (asideLink) {
        asideLink.href = safeUrl(hero.movieUrl || hero.ctaUrl, '/movies');
        const labelSpan = asideLink.querySelector('span');
        if (labelSpan) {
          labelSpan.textContent = 'Film Details & Streaming';
        }
      }
    }
  } else if (hero.subtitle && subtitle) {
    subtitle.textContent = hero.subtitle;
  }
}

function applyYouTubeSlot(youtubeSlot) {
  if (!youtubeSlot || !youtubeSlot.media_url) return;
  const videoId = extractYouTubeId(youtubeSlot.media_url);
  if (!videoId) return;

  const container = document.getElementById('youtube-showcase-container');
  if (!container) return;

  const title = youtubeSlot.title || 'ReelScope Video Essay';
  container.textContent = '';
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`;
  iframe.title = title;
  iframe.loading = 'lazy';
  iframe.allow =
    'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
  iframe.allowFullscreen = true;
  container.appendChild(iframe);
}

function showSkeletons() {
  const featuredEl = document.getElementById('featured-analysis-container');
  const moviesEl = document.getElementById('trending-movies-container');
  const articlesEl = document.getElementById('recent-analysis-container');
  const seriesEl = document.getElementById('popular-series-container');
  const bongoEl = document.getElementById('featured-bongo-container');

  if (featuredEl) featuredEl.innerHTML = renderLoadingSkeleton(2);
  if (moviesEl) moviesEl.innerHTML = renderLoadingSkeleton(4);
  if (articlesEl) articlesEl.innerHTML = renderLoadingSkeleton(3);
  if (seriesEl) seriesEl.innerHTML = renderLoadingSkeleton(3);
  if (bongoEl) bongoEl.innerHTML = renderLoadingSkeleton(4);
}

async function hydrateHomepage() {
  const featuredEl = document.getElementById('featured-analysis-container');
  const moviesEl = document.getElementById('trending-movies-container');
  const articlesEl = document.getElementById('recent-analysis-container');
  const seriesEl = document.getElementById('popular-series-container');
  const bongoEl = document.getElementById('featured-bongo-container');

  showSkeletons();

  const data = await fetchHomepageData();

  if (data.error) {
    const errorHtml = renderErrorState(data.error, 'homepage');
    [featuredEl, moviesEl, articlesEl, seriesEl, bongoEl].forEach((el) => {
      if (el) el.innerHTML = errorHtml;
    });
    document.querySelectorAll('[data-retry="homepage"]').forEach((btn) => {
      btn.addEventListener('click', hydrateHomepage);
    });
    return;
  }

  applyHeroUpdate(data.hero);
  applyYouTubeSlot(data.youtubeSlot);

  const notConnected = !data.configured;

  if (featuredEl) {
    featuredEl.innerHTML = data.featuredAnalysis
      ? renderFeaturedAnalysis(data.featuredAnalysis)
      : renderEmptyState({
          kicker: notConnected ? 'Editorial Publication' : 'Awaiting Featured Essay',
          title: 'Featured movie analysis will appear here once published.',
          text: notConnected
            ? 'Connect Supabase in the project configuration to publish lead analyses from the ReelScope Admin Studio.'
            : 'No lead analysis has been marked as featured yet. Visit the Analysis archive to browse essays.',
          ctaLabel: 'Browse Analysis Archive',
          ctaHref: '/analysis',
        });
  }

  if (moviesEl) {
    if (data.trendingMovies.length > 0) {
      moviesEl.innerHTML = `<div class="poster-grid">${data.trendingMovies
        .map((movie) =>
          renderPosterCard(movie, {
            href: `/movie?slug=${encodeURIComponent(movie.slug)}`,
            variant: 'movie',
            badgeText: movie.is_trending ? 'Trending' : '',
          })
        )
        .join('')}</div>`;
    } else {
      moviesEl.innerHTML = renderEmptyState({
        kicker: notConnected ? 'Curated Film Index' : 'No Trending Titles Selected',
        title: 'Trending movies have not been published yet.',
        text: 'Titles added and marked as trending by the editorial team appear here with verified release details and linked essays.',
        ctaLabel: 'Open Movies Catalog',
        ctaHref: '/movies',
      });
    }
  }

  if (articlesEl) {
    if (data.recentArticles.length > 0) {
      articlesEl.innerHTML = `<div class="dispatch-list">${data.recentArticles
        .map(renderArticleRow)
        .join('')}</div>`;
    } else {
      articlesEl.innerHTML = renderEmptyState({
        kicker: notConnected ? 'Long-Form Criticism' : 'Archive Empty',
        title: 'No analysis articles are published yet.',
        text: 'Reviews, character studies, plot explanations, endings explained, and symbolism essays will be listed here chronologically.',
        ctaLabel: 'Explore Analysis Disciplines',
        ctaHref: '/analysis',
      });
    }
  }

  if (seriesEl) {
    if (data.popularSeries.length > 0) {
      seriesEl.innerHTML = `<div class="poster-grid poster-grid--3">${data.popularSeries
        .map((show) =>
          renderPosterCard(show, {
            href: `/series-detail?slug=${encodeURIComponent(show.slug)}`,
            variant: 'series',
            badgeText: show.seasons_count ? `${show.seasons_count}S` : 'Series',
          })
        )
        .join('')}</div>`;
    } else {
      seriesEl.innerHTML = renderEmptyState({
        kicker: notConnected ? 'Television Studies' : 'No Series Published',
        title: 'Series breakdowns will appear here once published.',
        text: 'Multi-season dramas, limited series, and episode-by-episode character analyses are curated in the Series section.',
        ctaLabel: 'View Series Section',
        ctaHref: '/series',
      });
    }
  }

  if (bongoEl) {
    if (data.featuredBongo.length > 0) {
      bongoEl.innerHTML = `<div class="poster-grid">${data.featuredBongo
        .map((film) =>
          renderPosterCard(film, {
            href: `/movie?type=bongo&slug=${encodeURIComponent(film.slug)}`,
            variant: 'bongo',
            badgeText: 'Bongo Cinema',
          })
        )
        .join('')}</div>`;
    } else {
      bongoEl.innerHTML = renderEmptyState({
        kicker: 'Tanzanian Cinema',
        title: 'Featured Bongo Movies will appear here once curated.',
        text: 'ReelScope spotlights Tanzanian filmmakers, Swahili storytelling traditions, and cultural subtext in a dedicated Bongo Movies space.',
        ctaLabel: 'Visit Bongo Movies',
        ctaHref: '/bongo-movies',
        variant: 'bongo',
      });
    }
  }
}

function initHomepage() {
  hydrateHomepage();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHomepage);
} else {
  initHomepage();
}
