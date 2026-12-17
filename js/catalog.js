/**
 * ReelScope Catalog Controller
 * Drives /movies, /series, and /bongo-movies with search, genre filtering, sorting, and URL sync.
 */

import { SITE_CONFIG } from './config.js';
import { fetchCatalog, fetchBongoArticles } from './supabase.js';
import {
  renderPosterCard,
  renderArticleRow,
  renderGenrePills,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
} from './ui.js';

function initCatalogPage() {
  const main = document.querySelector('[data-catalog-type]');
  if (!main) return;

  const catalogType = main.getAttribute('data-catalog-type') || 'movies';
  const searchInput = document.getElementById('catalog-search');
  const sortSelect = document.getElementById('catalog-sort');
  const resetBtn = document.getElementById('catalog-reset');
  const pillsContainer = document.getElementById('catalog-genre-pills');
  const resultsSummary = document.getElementById('catalog-results-summary');
  const gridContainer = document.getElementById('catalog-grid-container');
  const bongoAnalysisContainer = document.getElementById('bongo-analysis-container');

  const params = new URLSearchParams(window.location.search);
  const state = {
    search: params.get('q') || '',
    genre: params.get('genre') || '',
    sort: params.get('sort') || 'newest',
  };

  if (searchInput) searchInput.value = state.search;
  if (sortSelect) sortSelect.value = state.sort;

  let debounceTimer = null;
  let requestCounter = 0;

  function syncUrl() {
    const nextParams = new URLSearchParams();
    if (state.search.trim()) nextParams.set('q', state.search.trim());
    if (state.genre) nextParams.set('genre', state.genre);
    if (state.sort && state.sort !== 'newest') nextParams.set('sort', state.sort);

    const qs = nextParams.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }

  function bindGenrePills(genres) {
    if (!pillsContainer) return;
    const genreList = genres.length > 0 ? genres : SITE_CONFIG.defaultGenres;
    pillsContainer.innerHTML = renderGenrePills(genreList, state.genre);

    pillsContainer.querySelectorAll('[data-genre]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.genre = btn.getAttribute('data-genre') || '';
        syncUrl();
        loadCatalog();
      });
    });
  }

  function resetFilters() {
    state.search = '';
    state.genre = '';
    state.sort = 'newest';
    if (searchInput) searchInput.value = '';
    if (sortSelect) sortSelect.value = 'newest';
    syncUrl();
    loadCatalog();
  }

  async function loadCatalog() {
    const currentRequest = ++requestCounter;
    const skeletonCount = catalogType === 'series' ? 3 : 4;
    if (gridContainer) gridContainer.innerHTML = renderLoadingSkeleton(skeletonCount);

    const { configured, error, items, genres } = await fetchCatalog({
      type: catalogType,
      search: state.search,
      genre: state.genre,
      sort: state.sort,
    });

    if (currentRequest !== requestCounter) return;

    bindGenrePills(genres);

    if (error) {
      if (resultsSummary) resultsSummary.textContent = 'Unable to retrieve records.';
      if (gridContainer) {
        gridContainer.innerHTML = renderErrorState(error, 'catalog');
        const retryBtn = gridContainer.querySelector('[data-retry="catalog"]');
        if (retryBtn) retryBtn.addEventListener('click', loadCatalog);
      }
      return;
    }

    const hasActiveFilter = Boolean(state.search.trim() || state.genre);
    const labelNoun =
      catalogType === 'series'
        ? 'series'
        : catalogType === 'bongo_movies'
          ? 'Bongo movies'
          : 'movies';

    if (resultsSummary) {
      if (!configured) {
        resultsSummary.textContent =
          'Awaiting Supabase database connection — filter controls are ready.';
      } else if (items.length === 0) {
        resultsSummary.textContent = hasActiveFilter
          ? `0 ${labelNoun} match the current filter.`
          : `0 published ${labelNoun} in archive yet.`;
      } else {
        const filterNote = state.genre ? ` in ${state.genre}` : '';
        resultsSummary.textContent = `Showing ${items.length} ${labelNoun}${filterNote}.`;
      }
    }

    if (items.length > 0) {
      const gridClass =
        catalogType === 'series' ? 'poster-grid poster-grid--3' : 'poster-grid';
      const variant =
        catalogType === 'series'
          ? 'series'
          : catalogType === 'bongo_movies'
            ? 'bongo'
            : 'movie';

      gridContainer.innerHTML = `<div class="${gridClass}">${items
        .map((item) => {
          const href =
            catalogType === 'series'
              ? `/series-detail?slug=${encodeURIComponent(item.slug)}`
              : catalogType === 'bongo_movies'
                ? `/movie?type=bongo&slug=${encodeURIComponent(item.slug)}`
                : `/movie?slug=${encodeURIComponent(item.slug)}`;
          const badge =
            catalogType === 'series' && item.seasons_count
              ? `${item.seasons_count} ${item.seasons_count === 1 ? 'Season' : 'Seasons'}`
              : catalogType === 'bongo_movies'
                ? 'Bongo Cinema'
                : item.is_trending
                  ? 'Trending'
                  : '';
          return renderPosterCard(item, { href, variant, badgeText: badge });
        })
        .join('')}</div>`;
      return;
    }

    const isBongo = catalogType === 'bongo_movies';
    if (hasActiveFilter) {
      gridContainer.innerHTML = renderEmptyState({
        kicker: 'No Matching Titles',
        title: `No ${labelNoun} match your current filter.`,
        text: configured
          ? 'Try clearing your search term or selecting All Genres to inspect the full archive.'
          : 'No live records are connected yet. Clear your filter or return to the homepage.',
        variant: isBongo ? 'bongo' : 'default',
      });
      const emptyBox = gridContainer.querySelector('.empty-state');
      if (emptyBox) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'btn btn--outline';
        clearBtn.textContent = 'Reset Filters';
        clearBtn.addEventListener('click', resetFilters);
        emptyBox.appendChild(clearBtn);
      }
      return;
    }

    const emptyCopy = {
      movies: {
        kicker: configured ? 'Movies Index' : 'Curated Film Index',
        title: 'No movies have been published yet.',
        text: configured
          ? 'Films published through the ReelScope Admin Studio will appear here with posters, genres, streaming links, and linked essays.'
          : 'Connect Supabase to publish film records and TMDB-assisted metadata into the Movies catalog.',
        ctaLabel: 'Browse Analysis Disciplines',
        ctaHref: '/analysis',
      },
      series: {
        kicker: configured ? 'Television Index' : 'Television Studies',
        title: 'No series have been published yet.',
        text: configured
          ? 'Series published through the ReelScope Admin Studio will appear here with season counts, descriptions, and episode essays.'
          : 'Connect Supabase to publish television series records and season breakdowns.',
        ctaLabel: 'Explore Analysis',
        ctaHref: '/analysis',
      },
      bongo_movies: {
        kicker: 'Tanzanian Cinema',
        title: 'No Bongo Movies have been published yet.',
        text: configured
          ? 'Tanzanian films curated in the Admin Studio will appear here with director credits, cultural context, and analysis.'
          : 'Connect Supabase to publish curated Bongo Movies and Swahili cinema essays.',
        ctaLabel: 'Back to Homepage',
        ctaHref: '/',
      },
    };

    const copy = emptyCopy[catalogType] || emptyCopy.movies;
    gridContainer.innerHTML = renderEmptyState({
      ...copy,
      variant: isBongo ? 'bongo' : 'default',
    });
  }

  async function loadBongoArticles() {
    if (!bongoAnalysisContainer) return;
    const { configured, error, articles } = await fetchBongoArticles();
    if (error) {
      bongoAnalysisContainer.innerHTML = renderErrorState(error);
      return;
    }
    if (articles.length > 0) {
      bongoAnalysisContainer.innerHTML = `<div class="dispatch-list">${articles
        .map(renderArticleRow)
        .join('')}</div>`;
      return;
    }
    bongoAnalysisContainer.innerHTML = renderEmptyState({
      kicker: configured ? 'Bongo Cinema Criticism' : 'Editorial Archive',
      title: 'Bongo Movie essays will appear here once published.',
      text: 'Character studies, storytelling breakdowns, and cultural essays linked to Tanzanian cinema are surfaced here automatically.',
      ctaLabel: 'Visit Analysis Archive',
      ctaHref: '/analysis',
      variant: 'bongo',
    });
  }

  // Initial pills so filter controls are immediately responsive
  bindGenrePills([]);

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        state.search = searchInput.value;
        syncUrl();
        loadCatalog();
      }, 220);
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      state.sort = sortSelect.value || 'newest';
      syncUrl();
      loadCatalog();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', resetFilters);
  }

  loadCatalog();
  if (catalogType === 'bongo_movies') {
    loadBongoArticles();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCatalogPage);
} else {
  initCatalogPage();
}
