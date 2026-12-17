/**
 * ReelScope Analysis Archive & Long-Form Article Reader Controller
 * Drives /analysis (?category=&q=) and /article (?slug=).
 */

import { SITE_CONFIG } from './config.js';
import { fetchAnalysisList, fetchArticleDetail } from './supabase.js';
import {
  escapeHtml,
  safeUrl,
  formatDate,
  buildBreadcrumbs,
  renderMarkdown,
  renderFeaturedAnalysis,
  renderArticleRow,
  renderLinkedTitleCard,
  renderResponsiveImgTag,
  renderLoadingSkeleton,
  renderEmptyState,
  renderErrorState,
  updateSeoMetadata,
} from './ui.js';

function initAnalysisArchive() {
  const archiveRoot = document.querySelector('[data-analysis-archive]');
  if (!archiveRoot) return;

  const tabsContainer = document.getElementById('analysis-category-tabs');
  const searchInput = document.getElementById('analysis-search');
  const resetBtn = document.getElementById('analysis-reset');
  const resultsSummary = document.getElementById('analysis-results-summary');
  const leadContainer = document.getElementById('analysis-lead-container');
  const listContainer = document.getElementById('analysis-list-container');

  const params = new URLSearchParams(window.location.search);
  const state = {
    category: params.get('category') || '',
    search: params.get('q') || '',
  };

  if (searchInput) searchInput.value = state.search;
  let debounceTimer = null;
  let requestCounter = 0;

  function syncUrl() {
    const nextParams = new URLSearchParams();
    if (state.category) nextParams.set('category', state.category);
    if (state.search.trim()) nextParams.set('q', state.search.trim());
    const qs = nextParams.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }

  function renderCategoryTabs(categories) {
    if (!tabsContainer) return;
    const list = categories.length > 0 ? categories : SITE_CONFIG.analysisCategories;
    const allBtn = `<button type="button" class="filter-pill${
      !state.category ? ' is-active' : ''
    }" data-category="">All Analysis</button>`;

    const catBtns = list
      .map((cat) => {
        const active = state.category === cat.slug ? ' is-active' : '';
        return `<button type="button" class="filter-pill${active}" data-category="${escapeHtml(
          cat.slug
        )}">${escapeHtml(cat.name)}</button>`;
      })
      .join('');

    tabsContainer.innerHTML = allBtn + catBtns;
    tabsContainer.querySelectorAll('[data-category]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.getAttribute('data-category') || '';
        syncUrl();
        loadArchive();
      });
    });
  }

  function resetFilters() {
    state.category = '';
    state.search = '';
    if (searchInput) searchInput.value = '';
    syncUrl();
    loadArchive();
  }

  async function loadArchive() {
    const currentRequest = ++requestCounter;
    if (listContainer) listContainer.innerHTML = renderLoadingSkeleton(3);
    if (leadContainer) leadContainer.innerHTML = '';

    const { configured, error, categories, articles } = await fetchAnalysisList({
      categorySlug: state.category,
      search: state.search,
    });

    if (currentRequest !== requestCounter) return;
    renderCategoryTabs(categories);

    if (error) {
      if (resultsSummary) resultsSummary.textContent = 'Unable to load analysis essays.';
      if (listContainer) {
        listContainer.innerHTML = renderErrorState(error, 'analysis');
        const retryBtn = listContainer.querySelector('[data-retry="analysis"]');
        if (retryBtn) retryBtn.addEventListener('click', loadArchive);
      }
      return;
    }

    const activeCatObj = (categories.length ? categories : SITE_CONFIG.analysisCategories).find(
      (c) => c.slug === state.category
    );

    if (resultsSummary) {
      if (!configured) {
        resultsSummary.textContent =
          'Awaiting Supabase database connection — editorial categories are ready.';
      } else if (articles.length === 0) {
        resultsSummary.textContent = activeCatObj
          ? `0 published essays in ${activeCatObj.name}.`
          : '0 published essays found.';
      } else {
        resultsSummary.textContent = `Showing ${articles.length} ${
          articles.length === 1 ? 'essay' : 'essays'
        }${activeCatObj ? ` in ${activeCatObj.name}` : ''}.`;
      }
    }

    if (articles.length > 0) {
      const showLead = !state.search.trim() && articles.length > 1;
      if (showLead && leadContainer) {
        leadContainer.innerHTML = renderFeaturedAnalysis(articles[0]);
        listContainer.innerHTML = `<div class="dispatch-list">${articles
          .slice(1)
          .map(renderArticleRow)
          .join('')}</div>`;
      } else {
        if (leadContainer) leadContainer.innerHTML = '';
        listContainer.innerHTML = `<div class="dispatch-list">${articles
          .map(renderArticleRow)
          .join('')}</div>`;
      }
      return;
    }

    const hasActiveFilter = Boolean(state.category || state.search.trim());
    if (hasActiveFilter) {
      listContainer.innerHTML = renderEmptyState({
        kicker: activeCatObj ? activeCatObj.name : 'Filtered Search',
        title: 'No analysis essays match this filter yet.',
        text: configured
          ? 'Try another category or clear your search term to read all published ReelScope essays.'
          : 'Once Supabase is connected and essays are published, they will filter cleanly by discipline.',
      });
      const emptyBox = listContainer.querySelector('.empty-state');
      if (emptyBox) {
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'btn btn--outline';
        clearBtn.textContent = 'View All Disciplines';
        clearBtn.addEventListener('click', resetFilters);
        emptyBox.appendChild(clearBtn);
      }
      return;
    }

    listContainer.innerHTML = renderEmptyState({
      kicker: 'Editorial Archive',
      title: 'No analysis articles have been published yet.',
      text: 'Reviews, character studies, plot explanations, endings explained, and symbolism essays published from the Admin Studio appear here.',
      ctaLabel: 'Return Home',
      ctaHref: '/',
    });
  }

  renderCategoryTabs([]);

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        state.search = searchInput.value;
        syncUrl();
        loadArchive();
      }, 220);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', resetFilters);
  }

  loadArchive();
}

function initArticleReader() {
  const articleRoot = document.querySelector('[data-article-reader]');
  if (!articleRoot) return;

  const progressBar = document.getElementById('reading-progress-bar');
  const articleContainer = document.getElementById('article-reader-container');
  const relatedContainer = document.getElementById('article-related-container');
  const params = new URLSearchParams(window.location.search);
  const slug = (params.get('slug') || '').trim();

  if (progressBar) {
    const updateProgress = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        progressBar.style.width = '0%';
        return;
      }
      const pct = Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100));
      progressBar.style.width = `${pct.toFixed(1)}%`;
    };
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress();
  }

  async function loadArticle() {
    if (!slug) {
      if (articleContainer) {
        articleContainer.innerHTML = renderEmptyState({
          kicker: 'ReelScope Analysis',
          title: 'No essay was selected.',
          text: 'Choose an article from the Analysis Archive to read the full long-form piece.',
          ctaLabel: 'Open Analysis Archive',
          ctaHref: '/analysis',
        });
      }
      if (relatedContainer) relatedContainer.innerHTML = '';
      return;
    }

    if (articleContainer) articleContainer.innerHTML = renderLoadingSkeleton(2);
    if (relatedContainer) relatedContainer.innerHTML = '';

    const { configured, error, article, relatedTitle, relatedTitleType, relatedArticles } =
      await fetchArticleDetail(slug);

    if (error) {
      if (articleContainer) {
        articleContainer.innerHTML = renderErrorState(error, 'article');
        const retryBtn = articleContainer.querySelector('[data-retry="article"]');
        if (retryBtn) retryBtn.addEventListener('click', loadArticle);
      }
      return;
    }

    if (!configured || !article) {
      if (articleContainer) {
        articleContainer.innerHTML = renderEmptyState({
          kicker: configured ? 'Essay Not Found' : 'Database Not Connected',
          title: configured
            ? 'This essay could not be found.'
            : 'Article reader is awaiting database connection.',
          text: configured
            ? 'The essay may still be in draft status or the link may have changed.'
            : 'Once Supabase is connected and articles are published, full essays render here with long-form typography.',
          ctaLabel: 'Browse Analysis Archive',
          ctaHref: '/analysis',
        });
      }
      return;
    }

    const categoryName = article.categories?.name || 'Film Analysis';
    const categorySlug = article.categories?.slug || '';
    const author = article.author_name || SITE_CONFIG.defaultAuthor;
    const dateStr = formatDate(article.published_at || article.created_at);
    const readingTime = article.reading_time_minutes
      ? `${article.reading_time_minutes} min read`
      : '';
    const coverUrl = article.cover_image_url ? safeUrl(article.cover_image_url, '') : '';
    updateSeoMetadata({
      title: `${article.title} — ReelScope`,
      description:
        article.excerpt ||
        article.subtitle ||
        `${article.title} — Long-form ${categoryName.toLowerCase()} published by ${author} on ReelScope.`,
      canonicalPath: `/article?slug=${encodeURIComponent(article.slug || slug)}`,
      ogType: 'article',
      imageUrl: coverUrl,
      imageAlt: `${article.title} — ReelScope Analysis`,
    });

    if (articleContainer) {
      articleContainer.innerHTML = `
        <article class="article-shell">
          ${buildBreadcrumbs([
            { label: 'Home', href: '/' },
            { label: 'Analysis', href: '/analysis' },
            ...(categorySlug
              ? [{ label: categoryName, href: `/analysis?category=${encodeURIComponent(categorySlug)}` }]
              : []),
            { label: article.title },
          ])}

          <header class="article-header">
            <div class="article-header__meta">
              <span>${escapeHtml(categoryName)}</span>
              ${readingTime ? `<span>&middot;</span><span>${escapeHtml(readingTime)}</span>` : ''}
            </div>
            <h1 class="article-header__title">${escapeHtml(article.title)}</h1>
            ${
              article.subtitle
                ? `<p class="article-header__subtitle">${escapeHtml(article.subtitle)}</p>`
                : ''
            }
            <div class="article-header__byline">
              <span>By ${escapeHtml(author)}</span>
              ${dateStr ? `<span>Published ${escapeHtml(dateStr)}</span>` : ''}
            </div>
          </header>

          ${
            coverUrl
              ? `<figure class="article-cover">
                  ${renderResponsiveImgTag(coverUrl, article.title || 'Article cover', {
                    variant: 'wide',
                    priority: true,
                    sizes: '(max-width: 900px) 100vw, 820px',
                    fallbackLabel: article.title || 'Article cover',
                  })}
                  ${
                    article.cover_caption
                      ? `<figcaption>${escapeHtml(article.cover_caption)}</figcaption>`
                      : ''
                  }
                </figure>`
              : ''
          }

          <div class="article-prose">
            ${renderMarkdown(article.content || '')}
          </div>

          ${relatedTitle ? renderLinkedTitleCard(relatedTitle, relatedTitleType) : ''}
        </article>
      `;
    }

    if (relatedContainer) {
      if (relatedArticles.length > 0) {
        relatedContainer.innerHTML = `<div class="dispatch-list">${relatedArticles
          .map(renderArticleRow)
          .join('')}</div>`;
      } else {
        relatedContainer.innerHTML = renderEmptyState({
          kicker: 'Continue Reading',
          title: 'Explore more essays across ReelScope.',
          text: 'Browse reviews, character studies, plot explanations, and symbolism analyses.',
          ctaLabel: 'All Analysis',
          ctaHref: '/analysis',
        });
      }
    }
  }

  loadArticle();
}

function init() {
  initAnalysisArchive();
  initArticleReader();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
