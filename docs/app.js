/**
 * Deaf Navi Web 2.0 クライアント。
 *
 * - 初期表示はサーバ生成の20話題（JSなしでも閲覧可能）
 * - articles.json を取得後はデータ駆動で全件を検索・絞り込み
 * - カテゴリ / 情報源 / 期間 / 地域 / フリーワード + URL同期
 * - テーマ・文字サイズ切替（localStorage保存）
 * - Service Worker 登録（オフライン対応）
 *
 * 表示ラベルはビルド側 config/categories.mjs・config/regions.mjs と
 * 同期させること（test/client-labels.test.mjs が整合を検証する）。
 */
(function () {
  'use strict';

  var INITIAL_VISIBLE = 20;
  var LOAD_MORE_STEP = 20;
  var EXCLUDED_FROM_ALL = { relay: true };

  var CATEGORY_UI = {
    all: 'すべて',
    policy: '制度・政策',
    accessibility: '情報保障・アクセシビリティ',
    relay: '電話リレー・ヨメテル',
    medical: '医療',
    education: '教育',
    technology: '技術・AI',
    culture: '文化・芸能',
    sports: 'デフスポーツ',
    safety: '防災・安全',
    event: 'イベント・講座',
    local: '地域',
    general: '一般',
  };

  var SOURCE_TIER_UI = {
    official: { label: '一次情報', description: '公式団体・公的機関が発信した情報' },
    specialist: { label: '専門情報', description: '専門団体・専門媒体が発信した情報' },
    news: { label: '報道・発見', description: 'Google News等から発見した報道・公開情報' },
    broad: { label: '関連媒体', description: '関連分野を扱う媒体が発信した情報' },
  };

  /* 表示設定（テーマ・文字サイズ）と Service Worker 登録は ui-controls.js が担当 */

  /* ---------- 相対時刻の更新（ビルド時刻ズレの補正） ---------- */

  function relativeTime(iso) {
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var diff = Math.max(0, Date.now() - t);
    var mins = Math.floor(diff / 60000);
    if (mins < 1) return '今';
    if (mins < 60) return mins + '分前';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + '時間前';
    var days = Math.floor(hours / 24);
    if (days < 30) return days + '日前';
    return Math.floor(days / 30) + 'ヶ月前';
  }

  function refreshRelativeTimes(root) {
    var times = (root || document).querySelectorAll('time[data-relative-time]');
    for (var i = 0; i < times.length; i++) {
      var el = times[i];
      var rel = relativeTime(el.getAttribute('datetime'));
      if (!rel) continue;
      var span = el.querySelector('.card__time-rel');
      if (span) span.textContent = '（' + rel + '）';
    }
  }

  refreshRelativeTimes(document);

  /* ---------- オフライン表示 ---------- */

  var offlineNote = document.getElementById('offline-note');
  var dataStatus = 'idle';
  var dataGeneratedAt = offlineNote && offlineNote.getAttribute('data-generated-at');
  var connectionLost = navigator.onLine === false;
  var retryTimer = null;
  var retryCount = 0;
  var RETRY_DELAYS = [5000, 30000];
  function formatUpdate(iso) {
    var date = new Date(iso);
    if (!isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(date) + ' JST';
  }
  function syncOfflineNote() {
    if (!offlineNote) return;
    var offline = navigator.onLine === false;
    var needsNotice = offline || connectionLost || dataStatus === 'error' || dataStatus === 'cached';
    offlineNote.hidden = !needsNotice;
    offlineNote.textContent = '';
    if (!needsNotice) return;
    var message = offline
      ? 'オフラインです。この画面に読み込んだニュースを表示しています。'
      : dataStatus === 'cached'
        ? '最新情報を取得できないため、保存済みのニュースを表示しています。'
        : '最新ニュースを取得できません。読み込めた記事の範囲で表示・検索しています。';
    if (fetchPromise) message = '最新ニュースを再取得しています。読み込めた記事は引き続き読めます。';
    var updated = formatUpdate(dataGeneratedAt);
    var text = document.createElement('span');
    text.textContent = message + (updated ? '（表示データの更新: ' + updated + '）' : '');
    offlineNote.appendChild(text);
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'news-retry';
    retry.textContent = '再取得';
    retry.disabled = offline || Boolean(fetchPromise);
    retry.addEventListener('click', refreshNews);
    offlineNote.appendChild(retry);
  }
  window.addEventListener('online', function () {
    retryCount = 0;
    refreshNews();
  });
  window.addEventListener('offline', function () {
    connectionLost = true;
    clearTimeout(retryTimer);
    syncOfflineNote();
  });
  syncOfflineNote();

  /* ---------- ニュース検索・絞り込み ---------- */

  var articlesEl = document.getElementById('articles');
  if (!articlesEl) return; // ニュース一覧のないページはここまで

  // Only follow layout changes until the reader chooses how to use each panel.
  // An open desktop sidebar otherwise pushes all news below the fold on rotation.
  if (window.matchMedia) {
    var wideNews = window.matchMedia('(min-width: 1000px)');
    document.querySelectorAll('.news-resources .news-disclosure').forEach(function (item) {
      var manual = false;
      var summary = item.querySelector('summary');
      if (summary) summary.addEventListener('click', function () { manual = true; });
      function fitPanel() {
        if (!manual && !item.contains(document.activeElement)) item.open = wideNews.matches;
      }
      fitPanel();
      if (wideNews.addEventListener) wideNews.addEventListener('change', fitPanel);
    });
  }

  var cardTemplate = document.getElementById('card-template');
  var buttons = Array.prototype.slice.call(document.querySelectorAll('button.filter'));
  var emptyMsg = document.getElementById('empty-msg');
  var visibleCountEl = document.getElementById('visible-count');
  var totalCountEl = document.getElementById('total-count');
  var loadMoreBtn = document.getElementById('load-more-btn');
  var loadMoreRemainEl = document.getElementById('load-more-remain');
  var searchForm = document.getElementById('news-search-form');
  var searchInput = document.getElementById('news-search');
  var searchClear = document.getElementById('news-search-clear');
  var sourceFilter = document.getElementById('source-filter');
  var periodFilter = document.getElementById('period-filter');
  var regionFilter = document.getElementById('region-filter');
  var resetBtn = document.getElementById('filter-reset');
  var params = new URLSearchParams(window.location.search);

  var state = {
    q: params.get('q') || '',
    category: params.get('category') || 'all',
    source: params.get('source') || 'all',
    period: params.get('period') || 'all',
    region: params.get('region') || 'all',
    limit: INITIAL_VISIBLE,
  };

  var allArticles = null;   // articles.json 取得後にセット
  var searchIndex = null;   // 正規化済み検索テキスト
  var topicLookup = Object.create(null);
  var topicOrder = Object.create(null);
  try {
    var topicMap = JSON.parse(document.getElementById('news-topic-map')?.textContent || '[]');
    topicMap.forEach(function (ids, index) {
      ids.forEach(function (id, rank) { topicLookup[id] = index; topicOrder[id] = rank; });
    });
  } catch (e) { /* Older/offline HTML remains a readable, ungrouped list. */ }

  function normalize(text) {
    return String(text || '').normalize('NFKC').toLowerCase();
  }

  function matchesSource(tier) {
    if (state.source === 'official') return tier === 'official';
    if (state.source === 'specialist') return tier === 'specialist';
    if (state.source === 'primary') return tier === 'official' || tier === 'specialist';
    if (state.source === 'news') return tier === 'news';
    if (state.source === 'other') return tier !== 'official' && tier !== 'specialist' && tier !== 'news';
    return true;
  }

  function matchesPeriod(publishedAt) {
    if (state.period === 'all') return true;
    var days = parseInt(state.period, 10);
    if (!isFinite(days)) return true;
    var t = new Date(publishedAt).getTime();
    var age = Date.now() - t;
    return isFinite(t) && age >= 0 && age <= days * 86400000;
  }

  function matchesCategory(category) {
    if (state.category === 'all') return !EXCLUDED_FROM_ALL[category];
    return category === state.category;
  }

  // Also classify archived stories saved before the regional split.
  function newsRegion(region, pref) {
    if (pref === '山梨県') return 'kanto';
    if (['岐阜県','静岡県','愛知県','三重県'].includes(pref)) return 'tokai';
    if (['富山県','石川県','福井県','新潟県','長野県'].includes(pref)) return 'hokushinetsu';
    return region;
  }

  function matchesRegion(region, pref) {
    if (state.region === 'all') return true;
    if (state.region === 'chubu') return pref !== '三重県' && (pref === '山梨県' || ['chubu','hokushinetsu','tokai'].includes(region));
    return newsRegion(region, pref) === state.region;
  }

  function hasActiveFilters() {
    return Boolean(state.q) || state.category !== 'all' || state.source !== 'all'
      || state.period !== 'all' || state.region !== 'all';
  }

  function syncUrl() {
    var next = new URLSearchParams();
    if (params.get('dn_client') === 'codex') next.set('dn_client', 'codex');
    if (state.q) next.set('q', state.q);
    if (state.category !== 'all') next.set('category', state.category);
    if (state.source !== 'all') next.set('source', state.source);
    if (state.period !== 'all') next.set('period', state.period);
    if (state.region !== 'all') next.set('region', state.region);
    var query = next.toString();
    window.history.replaceState(null, '', window.location.pathname + (query ? '?' + query : ''));
  }

  /* ---- データ取得 ---- */

  var fetchPromise = null;
  var dataFailed = false;
  function refreshNews() {
    if (!articlesEl) return Promise.resolve(null);
    clearTimeout(retryTimer);
    return ensureData(true).then(function (loaded) {
      if (loaded) apply({ updateUrl: false });
    });
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    if (navigator.onLine === false || retryCount >= RETRY_DELAYS.length
      || (dataStatus !== 'error' && dataStatus !== 'cached')) return;
    retryTimer = setTimeout(refreshNews, RETRY_DELAYS[retryCount++]);
  }

  function ensureData(refresh) {
    if (fetchPromise) return fetchPromise;
    if (allArticles && dataStatus === 'ready' && !refresh) return Promise.resolve(allArticles);
    clearTimeout(retryTimer);
    dataFailed = false;
    var src = articlesEl.getAttribute('data-src') || './articles.json';
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 12000);
    var cachedResponse = false;
    fetchPromise = fetch(src, { cache: 'no-cache', signal: controller.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        cachedResponse = res.headers.get('X-DeafNavi-Cache') === 'fallback';
        return res.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.articles) || data.articles.some(function (a) {
          return !a || typeof a.title !== 'string' || typeof a.id !== 'string';
        })) throw new Error('Invalid news data');
        allArticles = data.articles;
        searchIndex = allArticles.map(function (a) {
          return normalize(a.title + ' ' + (a.summary || '') + ' ' + (a.contextLabel || '') + ' ' + a.sourceName + ' ' + (a.prefecture || '') + ' ' + ({announcement:'開催案内',report:'開催報告'}[a.newsContext] || ''));
        });
        dataStatus = cachedResponse ? 'cached' : 'ready';
        connectionLost = cachedResponse;
        if (!cachedResponse) retryCount = 0;
        if (typeof data.generatedAt === 'string' && formatUpdate(data.generatedAt)) {
          dataGeneratedAt = data.generatedAt;
          var updateTime = document.querySelector('.news-update time');
          if (updateTime) {
            updateTime.setAttribute('datetime', dataGeneratedAt);
            updateTime.textContent = formatUpdate(dataGeneratedAt);
          }
        }
        return allArticles;
      })
      .catch(function () {
        // Keep previously loaded data, or the readable SSR cards on the first failure.
        dataStatus = 'error';
        dataFailed = true;
        return null;
      })
      .finally(function () {
        clearTimeout(timeout);
        fetchPromise = null; // A failed request must not permanently block recovery.
        syncOfflineNote();
        scheduleRetry();
      });
    syncOfflineNote();
    return fetchPromise;
  }

  /** 全件データの取得待ちかどうか（relay等、SSRに存在しないカテゴリの誤「該当なし」防止） */
  function isDataPending() {
    return Boolean(fetchPromise) && !allArticles && !dataFailed;
  }

  /* ---- カード生成（<template id="card-template"> を複製） ---- */

  function buildCard(a) {
    var node = cardTemplate.content.firstElementChild.cloneNode(true);
    var tier = SOURCE_TIER_UI[a.sourceTier] ? a.sourceTier : 'news';
    var tierMeta = SOURCE_TIER_UI[tier];

    node.setAttribute('data-category', a.category);
    node.setAttribute('data-source-tier', tier);
    if (a.region) node.setAttribute('data-region', a.region);
    node.setAttribute('data-published', a.publishedAt);

    var chip = node.querySelector('.chip');
    chip.className = 'chip chip--' + a.category;
    chip.textContent = CATEGORY_UI[a.category] || '一般';
    var contextLabel = a.contextLabel || { announcement: '開催案内', report: '開催報告' }[a.newsContext];
    if (contextLabel) {
      var contextBadge = document.createElement('span');
      contextBadge.className = 'news-context';
      contextBadge.textContent = contextLabel;
      chip.insertAdjacentElement('afterend', contextBadge);
    }

    var age = Date.now() - new Date(a.publishedAt).getTime();
    var isNew = age >= 0 && age < 86400000;
    if (isNew) {
      var badge = document.createElement('span');
      badge.className = 'card__new-badge';
      badge.textContent = 'NEW';
      chip.insertAdjacentElement('afterend', badge);
    }

    var time = node.querySelector('.card__time');
    time.setAttribute('datetime', a.publishedAt);
    var abs = formatAbsolute(a.publishedAt);
    time.textContent = abs;
    var relSpan = document.createElement('span');
    relSpan.className = 'card__time-rel';
    relSpan.textContent = '（' + relativeTime(a.publishedAt) + '）';
    time.appendChild(relSpan);

    var titleLink = node.querySelector('.card__title a');
    titleLink.href = a.id;
    titleLink.textContent = a.title;
    titleLink.setAttribute('aria-label', a.title + '（元記事・新しいタブ）');
    var media = document.createElement('span');
    media.className = 'news-media';
    media.setAttribute('aria-hidden', 'true');
    var fallback = document.createElement('span');
    fallback.className = 'news-media__fallback';
    fallback.textContent = (CATEGORY_UI[a.category] || 'ニュース').split('・')[0];
    media.appendChild(fallback);
    node.querySelector('.card__content').prepend(media);
    if (a.thumbnail && window.DeafNaviThumbnails) {
      window.DeafNaviThumbnails.append(media, a.thumbnail.url);
    }

    var summary = node.querySelector('.card__summary');
    if (a.summary && !/^聴覚・手話に関わる取り組みについてのお知らせです。/.test(a.summary)) summary.textContent = a.summary;
    else summary.parentNode.removeChild(summary);

    var tierEl = node.querySelector('.source-tier');
    tierEl.className = 'source-tier source-tier--' + tier;
    tierEl.textContent = tierMeta.label;
    tierEl.title = tierMeta.description;

    var sourceLink = node.querySelector('.card__source');
    if (a.sourceUrl === a.id) {
      var sourceText = document.createElement('span');
      sourceText.className = sourceLink.className;
      sourceLink.replaceWith(sourceText);
      sourceLink = sourceText;
    } else sourceLink.href = a.sourceUrl;
    sourceLink.textContent = a.sourceName;

    // Only the selected article's public headline, source and original URL are shared.
    var share = node.querySelector('[data-content-share]');
    if (share) {
      share.dataset.contentShare = JSON.stringify({kind:'news',title:a.title,url:a.id,source:a.sourceName,publishedAt:a.publishedAt});
      share.querySelector('[data-share-x]').href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(a.title) + '&url=' + encodeURIComponent(a.id);
    }

    var regionEl = node.querySelector('.card__region');
    if (a.prefecture) {
      regionEl.hidden = false;
      regionEl.textContent = a.prefecture;
      regionEl.title = '地域: ' + a.prefecture;
    }


    return node;
  }

  function formatAbsolute(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    // JST表示（Asia/Tokyo固定）
    var parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(d);
    return parts.slice(0, 16);
  }

  /* ---- 描画 ---- */

  function groupMatchedArticles(matched) {
    if (hasActiveFilters()) return matched.map(function (a) { return [a]; });
    var groups = [], positions = Object.create(null);
    matched.forEach(function (a) {
      var key = Object.prototype.hasOwnProperty.call(topicLookup, a.id) ? 'topic:' + topicLookup[a.id] : 'article:' + a.id;
      if (positions[key] === undefined) { positions[key] = groups.length; groups.push([]); }
      groups[positions[key]].push(a);
    });
    groups.forEach(function (group) { group.sort(function (a, b) { return (topicOrder[a.id] || 0) - (topicOrder[b.id] || 0); }); });
    return groups;
  }

  function buildTopic(group) {
    var wrapper = document.createElement('div');
    wrapper.className = 'news-topic';
    wrapper.appendChild(buildCard(group[0]));
    if (group.length > 1) {
      var details = document.createElement('details');
      details.className = 'topic-related';
      var summary = document.createElement('summary');
      summary.textContent = '同じ話題の報道 ';
      var count = document.createElement('span');
      count.textContent = (group.length - 1) + '件';
      summary.appendChild(count);
      details.appendChild(summary);
      var list = document.createElement('ul');
      group.slice(1).forEach(function (a) {
        var item = document.createElement('li');
        item.appendChild(buildCard(a));
        list.appendChild(item);
      });
      details.appendChild(list);
      wrapper.appendChild(details);
    }
    return wrapper;
  }

  function applyFromData() {
    var tokens = normalize(state.q).split(/\s+/).filter(Boolean);
    var matched = [];
    for (var i = 0; i < allArticles.length; i++) {
      var a = allArticles[i];
      if (!matchesCategory(a.category)) continue;
      var tier = SOURCE_TIER_UI[a.sourceTier] ? a.sourceTier : 'news';
      if (!matchesSource(tier)) continue;
      if (!matchesPeriod(a.publishedAt)) continue;
      if (!matchesRegion(a.region, a.prefecture)) continue;
      if (tokens.length) {
        var hay = searchIndex[i];
        var ok = true;
        for (var t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) === -1) { ok = false; break; }
        }
        if (!ok) continue;
      }
      matched.push(a);
    }

    var groups = groupMatchedArticles(matched);
    var shown = Math.min(groups.length, state.limit);
    var fragment = document.createDocumentFragment();
    // A refresh may reorder stories. Restore disclosures by permalink, not position.
    var expanded = new Set();
    articlesEl.querySelectorAll('.topic-related[open]').forEach(function (details) {
      var lead = details.parentElement.querySelector('.card__title a');
      if (lead) expanded.add(lead.href);
    });
    for (var j = 0; j < shown; j++) {
      var topic = buildTopic(groups[j]);
      if (groups[j].length > 1 && expanded.has(groups[j][0].id)) topic.querySelector('.topic-related').open = true;
      fragment.appendChild(topic);
    }
    articlesEl.textContent = '';
    articlesEl.appendChild(fragment);

    updateMeta(shown, groups.length);
  }

  function applyFromDom() {
    // articles.json 取得前・取得失敗時: SSR済みカードの表示切替のみ
    var wrappers = Array.prototype.slice.call(articlesEl.querySelectorAll('.news-topic'));
    if (wrappers.length && !hasActiveFilters()) {
      wrappers.forEach(function (wrapper, index) {
        wrapper.hidden = index >= state.limit;
        wrapper.querySelectorAll('.card').forEach(function (card) { card.hidden = false; });
        var details = wrapper.querySelector('.topic-related');
        if (details) { details.open = false; details.hidden = false; }
      });
      updateMeta(Math.min(wrappers.length, state.limit), wrappers.length);
      return;
    }
    var cards = Array.prototype.slice.call(articlesEl.querySelectorAll('.card'));
    var tokens = normalize(state.q).split(/\s+/).filter(Boolean);
    var matched = 0;
    var shown = 0;

    cards.forEach(function (card) {
      var category = card.getAttribute('data-category');
      var tier = card.getAttribute('data-source-tier') || 'news';
      var region = card.getAttribute('data-region') || undefined;
      var published = card.getAttribute('data-published');
      var ok = matchesCategory(category) && matchesSource(tier)
        && matchesPeriod(published) && matchesRegion(region, card.querySelector('.card__region')?.textContent);
      if (ok && tokens.length) {
        var titleEl = card.querySelector('.card__title');
        var summaryEl = card.querySelector('.card__summary');
        var sourceEl = card.querySelector('.card__source');
        var hay = normalize(
          (titleEl ? titleEl.textContent : '') + ' '
          + (summaryEl ? summaryEl.textContent : '') + ' '
          + (sourceEl ? sourceEl.textContent : '') + ' '
          + (card.querySelector('.news-context')?.textContent || ''),
        );
        for (var t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) === -1) { ok = false; break; }
        }
      }
      if (ok) {
        var show = shown < state.limit;
        card.hidden = !show;
        if (show) shown += 1;
        matched += 1;
      } else {
        card.hidden = true;
      }
    });

    wrappers.forEach(function (wrapper) {
      wrapper.hidden = !wrapper.querySelector('.card:not([hidden])');
      var details = wrapper.querySelector('.topic-related');
      if (details) {
        details.hidden = !details.querySelector('.card:not([hidden])');
        details.open = !details.hidden;
      }
    });
    updateMeta(shown, matched);
  }

  var showResults = document.getElementById('news-show-results');
  var filterDetails = document.getElementById('news-filters');
  var resultsHeading = document.getElementById('articles-heading');
  function updateMeta(shown, matched) {
    var filtered = hasActiveFilters();
    if (resultsHeading) resultsHeading.textContent = filtered ? '検索結果' : '最新ニュース';
    var unit = document.getElementById('news-count-unit');
    if (unit) unit.textContent = filtered ? '件' : '話題';
    var groupNote = document.getElementById('news-group-note');
    if (groupNote) groupNote.hidden = filtered;
    var featured = document.getElementById('featured-news');
    if (featured) featured.hidden = filtered;
    var filterCount = document.getElementById('filter-active-count');
    if (filterCount) {
      var labels = [];
      if (state.category !== 'all') {
        var category = buttons.find(function (button) { return button.dataset.filter === state.category; });
        if (category) labels.push(category.textContent.trim());
      }
      [sourceFilter, periodFilter, regionFilter].forEach(function (select) {
        if (select && select.value !== 'all' && select.selectedOptions?.[0]) labels.push(select.selectedOptions[0].textContent.trim());
      });
      filterCount.textContent = labels.join('・');
    }
    if (showResults) showResults.textContent = isDataPending() ? '結果を見る' : matched + (filtered ? '件' : '話題') + 'を表示';
    if (visibleCountEl) visibleCountEl.textContent = String(shown);
    if (totalCountEl) totalCountEl.textContent = String(matched);
    if (emptyMsg) emptyMsg.hidden = matched > 0 || isDataPending();
    if (searchClear) searchClear.hidden = !state.q;
    if (resetBtn) resetBtn.hidden = !filtered;
    if (loadMoreBtn) {
      var remaining = matched - shown;
      loadMoreBtn.hidden = remaining <= 0;
      if (loadMoreRemainEl) loadMoreRemainEl.textContent = '（あと ' + remaining + (filtered ? ' 件）' : ' 話題）');
    }
  }

  function getVisibleResults(max) {
    var requested = Number(max);
    var limit = isFinite(requested) ? Math.max(1, Math.min(20, Math.floor(requested))) : 10;
    return Array.prototype.slice.call(articlesEl.querySelectorAll('.card'))
      .filter(function (card) { return !card.hidden && !card.closest('[hidden]') && !card.closest('details:not([open])'); })
      .slice(0, limit)
      .map(function (card) {
        var titleLink = card.querySelector('.card__title a');
        var sourceLink = card.querySelector('.card__source');
        var chip = card.querySelector('.chip');
        var time = card.querySelector('.card__time');
        return {
          id: titleLink ? titleLink.href : '',
          title: titleLink ? titleLink.textContent.trim() : '',
          category: card.getAttribute('data-category') || 'general',
          categoryLabel: chip ? chip.textContent.trim() : '一般',
          sourceType: card.getAttribute('data-source-tier') || 'news',
          sourceName: sourceLink ? sourceLink.textContent.trim() : '',
          region: card.getAttribute('data-region') || null,
          publishedAt: time ? time.getAttribute('datetime') : null,
        };
      });
  }

  function getFilterState() {
    return {
      q: state.q,
      category: state.category,
      source: state.source,
      period: state.period,
      region: state.region,
      limit: state.limit,
    };
  }

  function getViewState() {
    return {
      filters: getFilterState(),
      visibleResultCount: Number(visibleCountEl ? visibleCountEl.textContent : 0) || 0,
      matchedResultCount: Number(totalCountEl ? totalCountEl.textContent : 0) || 0,
      results: getVisibleResults(10),
      dataMode: allArticles ? 'all-data' : 'ssr-fallback',
      dataStatus: dataStatus,
    };
  }

  function apply(options) {
    var updateUrl = !options || options.updateUrl !== false;
    if (allArticles && cardTemplate) applyFromData();
    else applyFromDom();
    if (updateUrl) syncUrl();
  }

  function activateCategory(category) {
    var exists = buttons.some(function (b) { return b.getAttribute('data-filter') === category; });
    state.category = exists ? category : 'all';
    buttons.forEach(function (button) {
      var active = button.getAttribute('data-filter') === state.category;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function resetLimitAndApply() {
    state.limit = INITIAL_VISIBLE;
    ensureData().then(function () { apply(); });
    apply();
  }

  function normalizeChoice(value, allowed, aliases, fieldName) {
    var key = String(value == null ? '' : value).trim().toLowerCase();
    if (aliases && aliases[key]) key = aliases[key];
    if (allowed.indexOf(key) === -1) {
      throw new Error(fieldName + ' の値が対応範囲外です: ' + value);
    }
    return key;
  }

  function setFilters(next) {
    var input = next && typeof next === 'object' ? next : {};
    var has = Object.prototype.hasOwnProperty;
    var nextState = getFilterState();

    if (has.call(input, 'query') || has.call(input, 'q')) {
      var queryValue = has.call(input, 'query') ? input.query : input.q;
      nextState.q = String(queryValue == null ? '' : queryValue).trim().slice(0, 200);
    }
    if (has.call(input, 'category')) {
      nextState.category = normalizeChoice(
        input.category,
        Object.keys(CATEGORY_UI),
        { 'sign-language': 'accessibility', sign_language: 'accessibility', sign: 'accessibility' },
        'category',
      );
    }
    if (has.call(input, 'sourceType') || has.call(input, 'source')) {
      var sourceValue = has.call(input, 'sourceType') ? input.sourceType : input.source;
      nextState.source = normalizeChoice(
        sourceValue,
        ['all', 'official', 'specialist', 'primary', 'news', 'other'],
        { authoritative: 'official' },
        'sourceType',
      );
    }
    if (has.call(input, 'period')) {
      nextState.period = normalizeChoice(
        input.period,
        ['all', '1', '7', '30'],
        { '24h': '1', '1d': '1', '7d': '7', '30d': '30', day: '1', week: '7', month: '30' },
        'period',
      );
    }
    if (has.call(input, 'region')) {
      nextState.region = normalizeChoice(
        input.region,
        ['all', 'hokkaido_tohoku', 'kanto', 'hokushinetsu', 'tokai', 'chubu', 'kinki', 'chugoku_shikoku', 'kyushu_okinawa'],
        { nara: 'kinki', '奈良': 'kinki', '奈良県': 'kinki' },
        'region',
      );
    }

    nextState.limit = Number.isFinite(Number(input.limit))
      ? Math.max(INITIAL_VISIBLE, Math.floor(Number(input.limit)))
      : INITIAL_VISIBLE;

    // すべての入力検証が済んでから状態へ反映し、途中失敗で部分更新しない。
    state.q = nextState.q;
    state.category = nextState.category;
    state.source = nextState.source;
    state.period = nextState.period;
    state.region = nextState.region;
    state.limit = nextState.limit;
    if (searchInput) searchInput.value = state.q;
    if (sourceFilter) sourceFilter.value = state.source;
    if (periodFilter) periodFilter.value = state.period;
    if (regionFilter) regionFilter.value = state.region;
    activateCategory(state.category);

    return ensureData().then(function () {
      apply();
      return getViewState();
    });
  }

  /* ---- イベント ---- */

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      activateCategory(button.getAttribute('data-filter'));
      resetLimitAndApply();
      var top = articlesEl.getBoundingClientRect().top;
      if (top < 0) {
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        articlesEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
    });
  });

  var debounceTimer = null;
  function applyQuery() {
    clearTimeout(debounceTimer);
    var query = searchInput.value.trim();
    if (query === state.q) return;
    state.q = query;
    resetLimitAndApply();
  }
  function showNewsResults(event) {
    event.preventDefault();
    if (searchInput) applyQuery();
    if (filterDetails) filterDetails.open = false;
    if (resultsHeading) {
      resultsHeading.focus({ preventScroll: true });
      resultsHeading.scrollIntoView({ block: 'start' });
    }
  }
  if (searchForm && searchInput) searchForm.addEventListener('submit', showNewsResults);
  if (showResults) showResults.addEventListener('click', showNewsResults);
  if (searchInput) {
    searchInput.value = state.q;
    searchInput.addEventListener('input', function () {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(applyQuery, 150);
    });
  }
  if (searchClear && searchInput) {
    searchClear.addEventListener('click', function () {
      searchInput.value = '';
      applyQuery();
      searchInput.focus();
    });
  }

  function bindSelect(el, key, allowed) {
    if (!el) return;
    if (allowed.indexOf(state[key]) === -1) state[key] = 'all';
    el.value = state[key];
    el.addEventListener('change', function () {
      state[key] = el.value;
      resetLimitAndApply();
    });
  }

  bindSelect(sourceFilter, 'source', ['all', 'official', 'specialist', 'primary', 'news', 'other']);
  bindSelect(periodFilter, 'period', ['all', '1', '7', '30']);
  bindSelect(regionFilter, 'region', ['all', 'hokkaido_tohoku', 'kanto', 'hokushinetsu', 'tokai', 'chubu', 'kinki', 'chugoku_shikoku', 'kyushu_okinawa']);

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      if (filterDetails) filterDetails.open = false;
      state.q = '';
      state.source = 'all';
      state.period = 'all';
      state.region = 'all';
      if (searchInput) searchInput.value = '';
      if (sourceFilter) sourceFilter.value = 'all';
      if (periodFilter) periodFilter.value = 'all';
      if (regionFilter) regionFilter.value = 'all';
      activateCategory('all');
      resetLimitAndApply();
      if (searchInput) searchInput.focus();
    });
  }

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', function () {
      var previous = state.limit;
      state.limit += LOAD_MORE_STEP;
      var requested = state.limit;
      ensureData().then(function () {
        if (state.limit !== requested) return;
        var focused = document.activeElement === loadMoreBtn;
        apply();
        if (!focused) return;
        var added = articlesEl.querySelectorAll('.news-topic:not([hidden])')[previous];
        var link = added && added.querySelector('.card__title a');
        if (link) link.focus({ preventScroll: true });
      });
    });
  }

  // クイックアクセスのフィルタリンクはページ内で完結させる
  Array.prototype.slice.call(document.querySelectorAll('[data-quick-filter]')).forEach(function (link) {
    link.addEventListener('click', function (event) {
      event.preventDefault();
      activateCategory(link.getAttribute('data-quick-filter'));
      resetLimitAndApply();
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      articlesEl.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ---- 初期化 ---- */
  activateCategory(state.category);

  // deep link（URLパラメータ）がある場合のみ即時フィルタを適用する。
  // 無い場合は SSR の初期表示（20話題 / 全件数の表記 / もっと読むボタン）を
  // そのまま使い、全件データ取得後にカウント類を同期する。
  // （DOMモードのapplyはSSRの20話題しか見えず、件数表示を壊すため）
  function syncAfterData() {
    ensureData().then(function (loaded) {
      if (loaded) apply({ updateUrl: false });
    });
  }

  if (hasActiveFilters()) {
    syncAfterData(); // 先にfetchを開始してから適用（データ待ち中は「該当なし」を出さない）
    apply({ updateUrl: false });
  } else if ('requestIdleCallback' in window) {
    requestIdleCallback(syncAfterData, { timeout: 4000 });
  } else {
    setTimeout(syncAfterData, 2000);
  }

  // WebMCP は、この公開APIを通じて手動操作と同じ状態・描画処理を再利用する。
  window.DeafNaviApp = Object.freeze({
    getState: getFilterState,
    getViewState: getViewState,
    getResults: getVisibleResults,
    setFilters: setFilters,
    restoreState: setFilters,
  });
})();
