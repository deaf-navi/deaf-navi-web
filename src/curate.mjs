/**
 * 国内ニュースのキュレーション実行スクリプト。
 *
 * 役割: フィード取得（I/O）→ lib/curation の純関数でスコア・選定 → JSON書き出し。
 * 情報源・語彙・しきい値の定義は config/ 配下を編集する。
 *
 * 使い方:
 *   node src/curate.mjs             # 本番 (docs/articles.json)
 *   node src/curate.mjs --dev       # dev  (docs/articles-dev.json)
 *   CURATION_PROFILE=legacy         # prod実行を旧・縮小プロファイルへ切替（dev実行は常に拡張。v1互換の挙動）
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { dirname, join,resolve } from 'node:path';

import { CURATE_USER_AGENT } from '../config/site.mjs';
import { CURATION_LIMITS } from '../config/scoring.mjs';
import {
  DIRECT_FEEDS,
  EXPANDED_DIRECT_FEEDS,
  EXPANDED_KEYWORD_GROUPS,
  KEYWORD_GROUPS,
  SOCIAL_FEEDS,
} from '../config/sources.domestic.mjs';
import { fetchWithTimeout } from './lib/fetch-retry.mjs';
import { collectDomesticPages } from './lib/domestic-pages.mjs';
import {applyNewsAssistance,missingNewsFallbacks} from './lib/news-assistance.mjs';
import {buildNewsReviewQueue} from './lib/news-review-queue.mjs';
import { parseFeedEntries } from './lib/feed-parser.mjs';
import { enrichNewsThumbnails } from './lib/news-thumbnails.mjs';
import {
  buildArticle,
  curateArticles,
  hydratePreviousArticle,
  isRelevantArticle,
  isWithinFallbackWindow,
  mergeOldArticles,
  splitVisibleArticles,
  stripInternal,
} from './lib/curation.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DATA_DIR = join(ROOT, 'docs');

const VARIANT = getVariant();
const IS_DEV = VARIANT === 'dev';
const USE_EXPANDED_PROFILE = process.env.CURATION_PROFILE === 'legacy' ? IS_DEV : true;
const SUFFIX = IS_DEV ? '-dev' : '';
const DATA_FILE = join(DATA_DIR, `articles${SUFFIX}.json`);
const OLD_DATA_FILE = join(DATA_DIR, `articles-old${SUFFIX}.json`);

function getVariant() {
  if (process.env.CURATION_VARIANT === 'dev') return 'dev';
  if (process.argv.includes('--dev')) return 'dev';
  const variantArg = process.argv.find((arg) => arg.startsWith('--variant='));
  return variantArg?.split('=')[1] === 'dev' ? 'dev' : 'prod';
}

function buildGoogleNewsUrl(query) {
  const encoded = encodeURIComponent(query);
  return `https://news.google.com/rss/search?q=${encoded}&hl=ja&gl=JP&ceid=JP:ja`;
}

async function fetchFeedXml(url) {
  return fetchWithTimeout(url, { headers: { 'User-Agent': CURATE_USER_AGENT } });
}

async function loadSnapshot(file) {
  try {
    const raw = await readFile(file, 'utf8');
    const data = JSON.parse(raw);
    if (Array.isArray(data.articles)) return data;
  } catch {
    // No earlier snapshot available.
  }
  return { articles: [] };
}

// Count separate collection runs. A refusal must not trigger a retry on the same run.
export function recordDirectDenials(current, previous) {
  for (const failure of current.failed) {
    if (failure.status !== 403) continue;
    const last = previous?.failed?.find(f => f.sourceName === failure.sourceName && f.status === 403);
    failure.consecutive403 = last ? (last.consecutive403 ?? 1) + 1 : 1;
  }
}

export async function collectArticles() {
  const allArticles = [];
  const directFeeds = USE_EXPANDED_PROFILE
    ? [...DIRECT_FEEDS, ...EXPANDED_DIRECT_FEEDS, ...SOCIAL_FEEDS]
    : DIRECT_FEEDS;
  const sourceHealth = {
    direct: { requested: directFeeds.length, succeeded: 0, empty: [], failed: [] },
    discovery: { requested: 0, succeeded: 0, failed: [] },
  };

  for (const feed of directFeeds) {
    try {
      const res = await fetchFeedXml(feed.url);
      if (!res.ok) {
        console.warn(`[skip] ${feed.sourceName}: HTTP ${res.status}`);
        sourceHealth.direct.failed.push({ sourceName: feed.sourceName, status: res.status });
        continue;
      }
      const xml = await res.text();
      if (!/<(?:rss|feed|rdf:RDF)\b/i.test(xml) || /<html\b/i.test(xml.slice(0, 256)) ||
          (feed.headlineOnly && new URL(res.url || feed.url).origin !== new URL(feed.url).origin)) {
        sourceHealth.direct.failed.push({sourceName: feed.sourceName, error: 'InvalidFeed'});
        console.warn(`[skip] ${feed.sourceName}: invalid feed`);
        continue;
      }
      const items = parseFeedEntries(xml, feed).map((entry) => buildArticle(entry, feed));
      if (!items.length) sourceHealth.direct.empty.push(feed.sourceName);
      console.log(`[direct] ${feed.sourceName}: ${items.length} items`);
      sourceHealth.direct.succeeded += 1;
      allArticles.push(...items);
    } catch (err) {
      console.warn(`[fail] ${feed.sourceName}: ${err.message}`);
      sourceHealth.direct.failed.push({ sourceName: feed.sourceName, error: err.name ?? 'Error' });
    }
  }

  const keywordGroups = USE_EXPANDED_PROFILE ? EXPANDED_KEYWORD_GROUPS : KEYWORD_GROUPS;
  sourceHealth.discovery.requested = keywordGroups.length;
  for (const { query } of keywordGroups) {
    try {
      const res = await fetchFeedXml(buildGoogleNewsUrl(query));
      if (!res.ok) {
        console.warn(`[skip] "${query}": HTTP ${res.status}`);
        sourceHealth.discovery.failed.push({ query, status: res.status });
        continue;
      }
      const xml = await res.text();
      const items = parseFeedEntries(xml, null).map((entry) => buildArticle(entry, null));
      console.log(`[google] "${query}": ${items.length} items`);
      sourceHealth.discovery.succeeded += 1;
      allArticles.push(...items);
    } catch (err) {
      console.warn(`[fail] "${query}": ${err.message}`);
      sourceHealth.discovery.failed.push({ query, error: err.name ?? 'Error' });
    }
  }

  if(USE_EXPANDED_PROFILE){
    const pages=await collectDomesticPages();
    allArticles.push(...pages.articles.map(article=>({...article,category:buildArticle(article).category})));
    sourceHealth.pages=pages.health;
  }
  return { allArticles, directFeeds, sourceHealth };
}

async function loadNews() {
  const { allArticles, directFeeds, sourceHealth } = await collectArticles();

  const directFeedByName = new Map(directFeeds.map((feed) => [feed.sourceName, feed]));
  const { articles: previousArticles, quality } = await loadSnapshot(DATA_FILE);
  recordDirectDenials(sourceHealth.direct, quality?.sourceHealth?.direct);
  const fallbackArticles = missingNewsFallbacks(allArticles,previousArticles)
    .filter((article) => isWithinFallbackWindow(article))
    .map((article) => hydratePreviousArticle(article, directFeedByName));
  allArticles.push(...fallbackArticles);

  if (allArticles.length === 0) {
    throw new Error('全フィード取得失敗。処理を中断します。');
  }

  if (USE_EXPANDED_PROFILE) {
    let reviews=[];
    try{reviews=JSON.parse(await readFile(join(ROOT,'content/news/assisted.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
    const assisted=applyNewsAssistance(allArticles,reviews);
    const result=curateArticles(assisted.articles, {
      fallbackCandidateCount: fallbackArticles.length,
      sourceHealth,
    });
    result.report.assistance={applied:assisted.applied,mode:'reviewed-content-only'};
    // No source bodies, contact details, or API prompts enter this recall queue.
    const queuePath=join(ROOT,'.state/news-review-candidates.json');
    let previousQueue={};
    try{previousQueue=JSON.parse(await readFile(queuePath,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
    const queue=buildNewsReviewQueue(allArticles,[...result.articles,...result.oldArticles],{previous:previousQueue});
    await mkdir(join(ROOT,'.state'),{recursive:true});
    await writeFile(queuePath,JSON.stringify(queue,null,2)+'\n');
    return result;
  }

  // 旧・縮小プロファイル: 関連キーワード一致とURL単位の重複除去のみ
  const directSourceNames = new Set(directFeeds.map((f) => f.sourceName));
  const filtered = allArticles.filter(
    (a) => directSourceNames.has(a.sourceName) || isRelevantArticle(a.title, a.summary),
  );

  const seen = new Set();
  const deduped = filtered.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });

  deduped.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
  const { visibleArticles } = splitVisibleArticles(deduped);

  return {
    articles: visibleArticles,
    oldArticles: [],
    report: null,
  };
}

async function main() {
  console.log(`Deaf Navi Web: キュレーション開始 (${VARIANT})`);
  const { articles, oldArticles, report } = await loadNews();
  const thumbnails = await enrichNewsThumbnails(articles, {
    cacheFile: join(ROOT, '.state', `thumbnails-domestic${SUFFIX}.json`),
  });
  console.log('[thumbnails]', JSON.stringify(thumbnails));
  if (report) report.thumbnails = thumbnails;
  console.log(`合計: ${articles.length}件（${USE_EXPANDED_PROFILE ? '品質フィルタ・近似重複除去後' : '重複除去・関連性フィルタ後'}）`);

  await mkdir(DATA_DIR, { recursive: true });
  const previousOldArticles = USE_EXPANDED_PROFILE ? (await loadSnapshot(OLD_DATA_FILE)).articles : [];
  const stripOptions = { keepScores: IS_DEV };
  const mergedOldArticles = USE_EXPANDED_PROFILE
    ? mergeOldArticles(oldArticles.map((a) => stripInternal(a, stripOptions)), previousOldArticles)
    : [];

  const generatedAt = new Date().toISOString();
  const payload = USE_EXPANDED_PROFILE
    ? {
      generatedAt,
      variant: VARIANT,
      profile: 'expanded',
      count: articles.length,
      quality: report,
      articles: articles.map((a) => stripInternal(a, stripOptions)),
    }
    : {
      generatedAt,
      count: articles.length,
      articles: articles.map((a) => stripInternal(a, stripOptions)),
    };
  await writeFile(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`書き出し: ${DATA_FILE}`);

  if (USE_EXPANDED_PROFILE) {
    const oldPayload = {
      generatedAt,
      variant: VARIANT,
      profile: 'expanded',
      count: mergedOldArticles.length,
      source: {
        currentOverflowCount: oldArticles.length,
        previousOldCount: previousOldArticles.length,
        maxOldArticles: CURATION_LIMITS.MAX_OLD_ARTICLES,
      },
      articles: mergedOldArticles,
    };
    await writeFile(OLD_DATA_FILE, JSON.stringify(oldPayload, null, 2), 'utf8');
    console.log(`書き出し: ${OLD_DATA_FILE}`);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch((err) => {
  console.error('キュレーション失敗:', err);
  process.exit(1);
});
