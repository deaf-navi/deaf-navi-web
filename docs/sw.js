/**
 * Deaf Navi Web Service Worker。
 *
 * 方針:
 * - ページ・データ(JSON)はネットワーク優先。オフライン時のみキャッシュを返す
 *   （古いニュースを「最新」と誤認させない。鮮度表示はページ側の最終更新時刻が担う）
 * - 静的アセット(CSS/JS/画像)はキャッシュ優先 + 背景更新
 * - 暮らしのガイドは災害時利用を想定してプリキャッシュ
 *
 * 2026-12-26T16:11:35.521Z-d844d31fb3b5 と d844d31fb3b5 はビルド時に置換され、キャッシュ世代を切り替える。
 */

const BUILD_ID = '2026-12-26T16:11:35.521Z-d844d31fb3b5';
const ASSET_VERSION = 'd844d31fb3b5';
const CACHE_NAME = `deaf-navi-${BUILD_ID}`;

self.addEventListener('message', (event) => {
  if (event.data === 'DEAFNAVI_DIRECTORY_SAFETY' && event.ports[0]) {
    event.ports[0].postMessage('NO_DIRECTORY_CACHE');
  }
});

const PRECACHE_URLS = [
  './',
  './site-shell.css?v=20261222press',
  `./styles.css?v=${ASSET_VERSION}`,
  `./home.css?v=${ASSET_VERSION}`,
  `./news-list.css?v=${ASSET_VERSION}`,
  './scene-news.svg',
  './scene-guide.svg',
  `./ui-controls.js?v=${ASSET_VERSION}`,
  `./app.js?v=${ASSET_VERSION}`,
  `./webmcp.js?v=${ASSET_VERSION}`,
  './guide.html',
  `./guide.js?v=${ASSET_VERSION}`,
  `./info.css?v=${ASSET_VERSION}`,
  `./browse.css?v=${ASSET_VERSION}`,
  './reader.css?v=20261017seo',
  './otomado/',
  './offline.html',
  './favicon.ico?v=20261028logo',
  './icons/nav-news.svg',
  './icons/nav-world.svg',
  './icons/nav-event.svg',
  './icons/nav-cafe.svg',
  './icons/nav-circle.svg',
  './icons/nav-story.svg',
  './icons/nav-guide.svg',
  './icons/nav-tool.svg',
  './icons/nav-about.svg',
  './icons/favicon-48.png?v=20261028logo',
  './icons/icon-192.png?v=20261028logo',
  './icons/icon-512.png?v=20261028logo',
  './manifest.webmanifest?v=20261028logo',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 1件の失敗で全体を止めない（addAllは使わない）
    await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(new Request(new URL(url,self.location.href), {
      headers: {'X-DeafNavi-Client': 'automation'},
    }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter((key) => key.startsWith('deaf-navi-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key)),
    );
    await self.clients.claim();
  })());
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok && !/no-store|private/i.test(response.headers.get('Cache-Control') || '')) await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (cached) return cachedFallback(cached);
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl);
      if (fallback) return cachedFallback(fallback);
    }
    throw err;
  }
}

function cachedFallback(response) {
  const headers = new Headers(response.headers);
  headers.set('X-DeafNavi-Cache', 'fallback');
  return new Response(response.body, {
    status: response.status, statusText: response.statusText, headers,
  });
}

async function cacheFirstWithRefresh(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  // Cache refreshes are background work; preserve the original cache key and request mode.
  const refreshUrl = new URL(request.url);
  if (cached) refreshUrl.searchParams.set('dn_client','automation');
  const refresh = fetch(cached ? new Request(refreshUrl,request) : request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone()).catch(() => {});
      return response;
    })
    .catch(() => null);
  return cached ?? (await refresh) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // フォント等の外部リソースはブラウザ任せ
  // App Storeへの転送はネットワークに任せ、応答や遷移先を保存しない。
  if (/^\/go\/ios(?:\/|$)/.test(url.pathname)) return;
  // 管理画面・投稿・DB連動ページをオフラインキャッシュに保存しない。
  if (/^\/(?:stories(?:\/|$)|admin(?:\/|$)|submit(?:\/|$)|connect\/sign-cafe(?:\/|$)|directory-sitemap\.xml$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './offline.html'));
    return;
  }

  if (url.pathname.endsWith('.json')) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirstWithRefresh(request));
});
