(function () {
  'use strict';

  const INITIAL_VISIBLE = 40;

  const regionButtons = Array.from(document.querySelectorAll('[data-filter-region]'));
  const topicButtons = Array.from(document.querySelectorAll('[data-filter-topic]'));
  const articlesContainer = document.getElementById('articles');
  const articles = Array.from(document.querySelectorAll('.world-card'));
  const emptyMsg = document.getElementById('empty-msg');
  const visibleCountEl = document.getElementById('visible-count');
  const totalCountEl = document.getElementById('total-count');
  const loadMoreBtn = document.getElementById('load-more-btn');
  const loadMoreRemainEl = document.getElementById('load-more-remain');
  const isEnglish = document.documentElement.lang === 'en';
  const search = document.getElementById('world-search');
  const filterDetails = document.querySelector('.world-filter-details');
  const showResults = document.getElementById('world-show-results');
  const heading = document.getElementById('articles-heading');
  const pageHeading = heading?.textContent;
  const reset = document.querySelector('.articles-head [data-world-reset]');
  const filterSummary = document.getElementById('world-filter-summary');
  const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();
  const order = document.getElementById('world-order');
  // Index the article, without relative timestamps, share actions or other UI labels.
  const fields = '.chip, .card__title, .card__summary, .card__original, .card__source';
  const index = new Map(articles.map(card => [card, {
    text: normalize(Array.from(card.querySelectorAll(fields), node => node.textContent).join(' ')),
    published: Date.parse(card.querySelector('time[datetime]')?.dateTime) || 0,
  }]));
  const latest = articles.slice().sort((a,b) => index.get(b).published - index.get(a).published);
  const indexed = articles.slice().sort((a, b) => cardIndex(a) - cardIndex(b));
  let displayed = [];
  const relative = new Intl.RelativeTimeFormat(isEnglish ? 'en' : 'ja', { numeric: 'auto' });
  function updateTimes() {
    displayed.forEach(card => {
      const time = card.querySelector('time[datetime]');
      if (!time) return;
      const seconds = Math.max(0, (Date.now() - Date.parse(time.dateTime)) / 1000);
      if (!Number.isFinite(seconds)) return;
      const [unit, divisor] = seconds >= 86400 ? ['day', 86400] : seconds >= 3600 ? ['hour', 3600] : ['minute', 60];
      time.textContent = relative.format(-Math.floor(seconds / divisor), unit);
    });
  }

  let currentRegion = 'all';
  let currentTopic = 'all';
  let limit = INITIAL_VISIBLE;
  let query = '';

  function setActive(buttons, activeButton) {
    buttons.forEach((button) => {
      const active = button === activeButton;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function cardIndex(card) {
    const value = Number.parseInt(card.getAttribute('data-index') || '', 10);
    return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
  }

  function balanceAllRegionCards(cards) {
    const regionOrder = ['asia_oceania', 'americas', 'europe_cis', 'middle_east_africa', 'unknown'];
    const groups = new Map(regionOrder.map((region) => [region, []]));
    const fallbackRegion = 'unknown';

    for (const card of cards) {
      const region = card.dataset.region;
      groups.get(groups.has(region) ? region : fallbackRegion).push(card);
    }

    const ordered = [];
    while ([...groups.values()].some((items) => items.length)) {
      const active = regionOrder
        .map((region) => groups.get(region))
        .filter((items) => items?.length)
        .sort((a, b) => cardIndex(a[0]) - cardIndex(b[0]));
      active.forEach((items) => ordered.push(items.shift()));
    }
    return ordered;
  }

  function orderedMatches() {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const byDate = order?.value === 'latest';
    const matches = (byDate ? latest : indexed).filter(card =>
      (currentRegion === 'all' || card.dataset.region === currentRegion) &&
      (currentTopic === 'all' || card.dataset.topic === currentTopic) &&
      words.every(word => index.get(card).text.includes(word))
    );
    return byDate || currentRegion !== 'all' ? matches : balanceAllRegionCards(matches);
  }

  function remainingText(count) {
    return isEnglish ? `(${count} more)` : `（あと ${count} 件）`;
  }

  function apply(updateUrl = true) {
    const matchedCards = orderedMatches();
    const matched = matchedCards.length;
    const next = matchedCards.slice(0, limit);
    const shown = next.length;
    const visible = new Set(next);
    for (const card of displayed) if (!visible.has(card)) card.hidden = true;
    // Keep hidden articles in place. A repeated search or "more" leaves existing rows intact.
    let anchor = articlesContainer.firstElementChild;
    for (const card of next) {
      if (card !== anchor) articlesContainer.insertBefore(card, anchor);
      if (card.hidden) card.hidden = false;
      anchor = card.nextElementSibling;
    }
    displayed = next;

    if (visibleCountEl) visibleCountEl.textContent = String(shown);
    if (totalCountEl) totalCountEl.textContent = String(matched);
    if (emptyMsg) emptyMsg.hidden = matched > 0;
    const selected = [
      currentRegion !== 'all' && regionButtons.find(b => b.dataset.filterRegion === currentRegion)?.textContent.trim(),
      currentTopic !== 'all' && topicButtons.find(b => b.dataset.filterTopic === currentTopic)?.textContent.trim(),
    ].filter(Boolean);
    if (filterSummary) filterSummary.textContent = selected.join(' / ') || (isEnglish ? 'Region / topic' : '地域・カテゴリ');
    const searching = selected.length > 0 || Boolean(query.trim());
    if (heading) heading.textContent = searching ? (isEnglish ? 'Search results' : '検索結果') : pageHeading;
    if (reset) reset.hidden = !searching && order?.value !== 'latest';
    if (showResults) showResults.textContent = isEnglish ? `Show results (${matched})` : `${matched}件を表示`;
    const params = new URLSearchParams(location.search);
    for (const [key, value] of [['region', currentRegion], ['topic', currentTopic], ['q', query]]) {
      if (value && (key === 'q' || value !== 'all')) params.set(key, value); else params.delete(key);
    }
    if (order?.value === 'latest') params.set('order', 'latest'); else params.delete('order');
    // URLSearchParams.size is missing in older Safari and Chrome; it dropped every filter from the URL.
    const nextSearch = params.toString();
    if (updateUrl) history.replaceState(null, '', `${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${location.hash}`);
    document.querySelectorAll('.world-language-switch a').forEach(link => {
      const url = new URL(link.href); url.search = nextSearch; link.href = url.href;
    });

    if (loadMoreBtn) {
      const remaining = matched - shown;
      loadMoreBtn.hidden = remaining <= 0;
      if (loadMoreRemainEl) loadMoreRemainEl.textContent = remainingText(Math.max(0, remaining));
    }
    updateTimes();
  }

  regionButtons.forEach((button) => {
    button.addEventListener('click', () => {
      currentRegion = button.getAttribute('data-filter-region') || 'all';
      limit = INITIAL_VISIBLE;
      setActive(regionButtons, button);
      apply();
    });
  });

  topicButtons.forEach((button) => {
    button.addEventListener('click', () => {
      currentTopic = button.getAttribute('data-filter-topic') || 'all';
      limit = INITIAL_VISIBLE;
      setActive(topicButtons, button);
      apply();
    });
  });

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      const added = displayed.length;
      limit += INITIAL_VISIBLE;
      apply();
      // The button disappears on the last page. Move focus to the first added article instead of losing it.
      if (loadMoreBtn.hidden) displayed[added]?.querySelector('.card__title a')?.focus({ preventScroll: true });
    });
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    currentRegion = regionButtons.some(b => b.dataset.filterRegion === params.get('region')) ? params.get('region') : 'all';
    currentTopic = topicButtons.some(b => b.dataset.filterTopic === params.get('topic')) ? params.get('topic') : 'all';
    if (order) order.value = params.get('order') === 'latest' ? 'latest' : 'balanced';
    query = (params.get('q') || '').slice(0, 200);
    if (search) search.value = query;
    setActive(regionButtons, regionButtons.find(b => b.dataset.filterRegion === currentRegion));
    setActive(topicButtons, topicButtons.find(b => b.dataset.filterTopic === currentTopic));
    limit = INITIAL_VISIBLE;
    apply(false);
  }
  function jumpToResults(event) {
    event.preventDefault();
    if (filterDetails) filterDetails.open = false;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  }
  search?.form?.addEventListener('submit', jumpToResults);
  showResults?.addEventListener('click', jumpToResults);
  order?.addEventListener('change', () => { limit = INITIAL_VISIBLE; apply(); });
  search?.addEventListener('input', () => { query = search.value; limit = INITIAL_VISIBLE; apply(); });
  document.querySelectorAll('[data-world-reset]').forEach(button => button.addEventListener('click', () => {
    if (filterDetails) filterDetails.open = false;
    if (order) order.value = 'balanced';
    currentRegion = currentTopic = 'all'; query = ''; if (search) search.value = '';
    setActive(regionButtons, regionButtons[0]); setActive(topicButtons, topicButtons[0]);
    limit = INITIAL_VISIBLE; apply(); search?.focus();
  }));
  window.addEventListener('popstate', restore);
  displayed = articles.filter(card => !card.hidden);
  restore();
  setInterval(() => { if (!document.hidden) updateTimes(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateTimes(); });
})();
