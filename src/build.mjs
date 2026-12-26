/**
 * 静的サイトビルド 2.0。
 *
 * docs/articles.json（curate.mjs の出力）からページを生成する。
 * ページの見た目・構造は src/templates/ 配下、サイト定数は config/ 配下を編集する。
 *
 * 使い方:
 *   node src/build.mjs          # 本番
 *   node src/build.mjs --dev    # dev 変種（index-dev.html 等を生成）
 */

import { copyFile, cp, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { buildAppAPI } from './app-api-build.mjs';
import { cafeRelated } from './lib/cafe-related.mjs';
import { SITE_KEYWORDS } from '../config/site.mjs';
import { prepareDomesticPublication, prepareDomesticArchivePublication } from './lib/publication-quality.mjs';
import { readPublicationLedger, savePublicationLedger } from './lib/publication-ledger.mjs';
import { injectCloudflareAnalytics } from './lib/analytics.mjs';
import { injectAccessVisit } from './lib/access-visit.mjs';
import { renderHomePage } from './templates/home.mjs';
import { renderFooter } from './templates/partials.mjs';
import {
  groupArticlesByMonth,
  renderArchiveIndexPage,
  renderArchiveMonthPage,
} from './templates/archive.mjs';
import { renderAboutPage } from './templates/about.mjs';
import { renderGuidePage } from './templates/guide.mjs';
import { renderEventsPage } from './templates/events.mjs';
import { validEvent, publicEventSnapshot, providedEventPoster } from './lib/events.mjs';
import { renderEventDetail, renderRetiredEvent } from './templates/event-detail.mjs';
import { renderGuideTopics } from './templates/guide-topics.mjs';
import { blocks as circleBlocks, circleAreas, loadSlots, mapPaths, mapLeaders } from './sign-circles.mjs';
import { renderSignCircles } from './templates/sign-circles.mjs';
import { renderGuesthousesPage } from './templates/guesthouses.mjs';
import { renderHearingDisasterPage } from './templates/hearing-disaster.mjs';
import { GUESTHOUSES } from './guesthouses-data.mjs';
import {assertPublicCopy} from './lib/public-copy.mjs';
import { lodgingSnapshot } from './lib/lodging-snapshot.mjs';
import { renderNewsSections } from './templates/news-sections.mjs';
import { ENTRY_REDIRECTS, renderEntryRedirect, renderEntryRedirectsCaddy } from './templates/entry-redirect.mjs';
import { renderConnectPages, renderNotFoundPage } from './templates/connect.mjs';
import {
  renderRobots,
  renderRss,
  renderSitemapHtmlPage,
  renderSitemapXml,
} from './templates/feeds.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DOCS = join(ROOT, 'docs');
const ASSETS = join(__dirname, 'assets');

const VARIANT = getVariant();
const IS_DEV = VARIANT === 'dev';
const SUFFIX = IS_DEV ? '-dev' : '';

const FILES = {
  articlesJson: `articles${SUFFIX}.json`,
  oldArticlesJson: `articles-old${SUFFIX}.json`,
  index: `index${SUFFIX}.html`,
  oldIndex: `index-old${SUFFIX}.html`,
  about: `about${SUFFIX}.html`,
  guide: `guide${SUFFIX}.html`,
  styles: `styles${SUFFIX}.css`,
  app: `app${SUFFIX}.js`,
  guideJs: `guide${SUFFIX}.js`,
  feed: `feed${SUFFIX}.xml`,
  sitemap: `sitemap${SUFFIX}.xml`,
  sitemapHtml: `sitemap${SUFFIX}.html`,
  robots: `robots${SUFFIX}.txt`,
  og: `og-image${SUFFIX}.svg`,
};

function getVariant() {
  if (process.env.CURATION_VARIANT === 'dev') return 'dev';
  if (process.argv.includes('--dev')) return 'dev';
  const variantArg = process.argv.find((arg) => arg.startsWith('--variant='));
  return variantArg?.split('=')[1] === 'dev' ? 'dev' : 'prod';
}

async function fileExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function writeDoc(file, content) {
  await mkdir(dirname(join(DOCS, file)), { recursive: true });
  const output = file.toLowerCase().endsWith('.html')
    ? injectAccessVisit(injectCloudflareAnalytics(content))
    : content;
  await writeFile(join(DOCS, file), output, 'utf8');
  console.log(`書き出し: ${file}`);
}

async function copyAsset(src, destFile) {
  if (!(await fileExists(src))) return false;
  await mkdir(dirname(join(DOCS, destFile)), { recursive: true });
  await copyFile(src, join(DOCS, destFile));
  console.log(`コピー: ${destFile}`);
  return true;
}

async function getClientAssetVersion() {
  const clientFiles = ['styles.css', 'assets/site-shell.css', 'assets/home.css', 'assets/news-list.css', 'assets/browse.css', 'assets/info.css', 'assets/support.css', 'ui-controls.js', 'app.js', 'webmcp.js', 'guide.js', 'events.js', 'event-deadline.js', 'assets/events.css', 'assets/event-detail.js'];
  const contents = await Promise.all(
    clientFiles.map((file) => readFile(join(__dirname, file))),
  );
  const hash = createHash('sha256');
  for (const content of contents) hash.update(content);
  return hash.digest('hex').slice(0, 12);
}

async function buildCircleDirectory() {
  const rows=loadSlots();
  const areas=circleAreas(rows);
  await writeDoc('connect/sign-circle/index.html', renderSignCircles(rows, areas));
  if (IS_DEV) return areas;
  const live=new Set();
  for (const area of areas) {
    for (const [i,path] of area.pages.entries()) {
      live.add(path);
      await writeDoc(path.slice(1)+'index.html',renderSignCircles(rows,areas,area,i));
    }
  }
  // A correction may remove the last results on a page. Do not keep serving
  // removed records from a previous build. Only prune our own generated pages.
  const sitemap=join(DOCS,FILES.sitemap);
  if (await fileExists(sitemap)) {
    const old=await readFile(sitemap,'utf8');
    for (const [,path] of old.matchAll(/<loc>https:\/\/deafnavi\.com(\/connect\/sign-circle\/area\/[a-z]+\/(?:page\/[1-9]\d*\/)?)<\/loc>/g)) {
      if (live.has(path)) continue;
      const previous=join(DOCS,path.slice(1),'index.html');
      if (!await fileExists(previous)) continue;
      if (await realpath(previous)!==previous || !(await readFile(previous,'utf8')).includes('<script id="sc-directory"')) {
        throw Error('Unexpected file in the circle directory: '+path);
      }
      await rm(previous);
    }
  }
  return areas;
}

async function main() {
  console.log(`Build variant: ${VARIANT}`);
  const savedData = JSON.parse(await readFile(join(DOCS, FILES.articlesJson), 'utf8'));
  const domesticLedger = await readPublicationLedger(ROOT,'domestic');
  const data = prepareDomesticPublication(savedData,{ledger:domesticLedger});
  await savePublicationLedger(ROOT, 'domestic', domesticLedger, savedData, data);
  if (data !== savedData) await writeFile(join(DOCS, FILES.articlesJson), JSON.stringify(data, null, 2) + '\n');
  let oldData;
  try {
    oldData = JSON.parse(await readFile(join(DOCS, FILES.oldArticlesJson), 'utf8'));
  } catch {
    oldData = { generatedAt: data.generatedAt, count: 0, articles: [] };
  }
  const reviewedOldData = prepareDomesticArchivePublication(oldData,{ledger:domesticLedger});
  if (reviewedOldData !== oldData) {
    oldData = reviewedOldData;
    await writeFile(join(DOCS, FILES.oldArticlesJson), JSON.stringify(oldData, null, 2) + '\n');
  }

  const eventSnapshot = JSON.parse(await readFile(join(ROOT, '.state/events.json'), 'utf8'));
  assertPublicCopy(eventSnapshot.events??[],'event');
  assertPublicCopy(GUESTHOUSES,'lodging');
  await mkdir(DOCS, { recursive: true });
  await mkdir(join(DOCS, 'archive'), { recursive: true });
  await mkdir(join(DOCS, 'icons'), { recursive: true });

  // 同一世代のCSS/JSを必ず取得できるよう、内容hashを共有URLへ付ける。
  // 旧Service Workerが制御中でも未キャッシュURLとなり、新旧JSの混在を防ぐ。
  const clientAssetVersion = await getClientAssetVersion();
  const opts = { isDev: IS_DEV, files: FILES, keywords: SITE_KEYWORDS, clientAssetVersion };

  // ---- ページ生成 ----
  await writeDoc(FILES.index, renderHomePage(data, opts));

  const groups = groupArticlesByMonth(oldData.articles ?? []);

  // 前回ビルドの月別ページのうち、今回存在しない月を削除（世代管理）
  const expectedPages = new Set(groups.map(([key]) => `${key}${SUFFIX}.html`));
  const monthPattern = IS_DEV ? /^(\d{4}-\d{2}|legacy)-dev\.html$/ : /^(\d{4}-\d{2}|legacy)\.html$/;
  for (const existing of await readdir(join(DOCS, 'archive'))) {
    if (monthPattern.test(existing) && !expectedPages.has(existing)) {
      await rm(join(DOCS, 'archive', existing));
      console.log(`削除: archive/${existing}`);
    }
  }
  await writeDoc(FILES.oldIndex, renderArchiveIndexPage({
    generatedAt: oldData.generatedAt ?? data.generatedAt,
    count: oldData.count ?? (oldData.articles ?? []).length,
    groups,
    ...opts,
  }));
  for (const [key, items] of groups) {
    await writeDoc(join('archive', `${key}${SUFFIX}.html`), renderArchiveMonthPage({
      key,
      items,
      generatedAt: oldData.generatedAt ?? data.generatedAt,
      ...opts,
    }));
  }

  await writeDoc(FILES.about, renderAboutPage({ generatedAt: data.generatedAt, ...opts }));
  await writeDoc(FILES.guide, renderGuidePage(opts));
  await writeDoc('events.html', renderEventsPage(eventSnapshot, opts));
  const currentEvents=(eventSnapshot.events||[]).filter(validEvent);
  for (const event of currentEvents) {
    const poster = providedEventPoster(event);
    if (poster && !await copyAsset(join(ASSETS,poster.path),poster.path)) {
      throw new Error(`Missing supplied event poster: ${poster.path}`);
    }
  }
  const detailIds=new Set(currentEvents.map(event=>event.id));
  let previousDetailIds=[];
  try { previousDetailIds=JSON.parse(await readFile(join(DOCS,'events','page-ids.json'),'utf8')); } catch(error) { if(error.code!=='ENOENT')throw error; }
  for(const event of currentEvents)await writeDoc(`events/${event.id}/index.html`,renderEventDetail(event));
  // Retain previously published URLs without retaining outdated upcoming claims.
  for(const id of previousDetailIds){
    if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{1,120}$/.test(id))throw new Error('Invalid event page manifest');
    if(!detailIds.has(id))await writeDoc(`events/${id}/index.html`,renderRetiredEvent(`/events/${id}/`));
    detailIds.add(id);
  }
  await writeDoc('events/page-ids.json',JSON.stringify([...detailIds].sort(),null,2)+'\n');
  await writeDoc('events.json', JSON.stringify(publicEventSnapshot(eventSnapshot), null, 2) + '\n');
  const [places, signCafes, starbucksEntries] = await Promise.all([
    readFile(join(ROOT, 'content', 'connect', 'places.json'), 'utf8').then(JSON.parse),
    readFile(join(ROOT, 'content', 'connect', 'sign-cafes.json'), 'utf8').then(JSON.parse),
    readFile(join(ROOT, 'content', 'connect', 'starbucks-entries.json'), 'utf8').then(JSON.parse),
  ]);
  // Retired page: remove only this known generated file on incremental builds.
  await rm(join(DOCS, 'connect', 'sign-cafe', 'starbucks', 'index.html'), { force: true });
  for (const page of renderConnectPages({ places, signCafes, starbucksEntries })) {
    await writeDoc(page.file, page.html);
  }
  for(const page of renderGuideTopics(clientAssetVersion))await writeDoc(page.file,page.html);
  const areas=await buildCircleDirectory();
  // One geography for the static circle directory and PHP cafe finder.
  await writeFile(join(ROOT, 'server', 'cafe-japan.json'), JSON.stringify({blocks:circleBlocks,mapPaths,mapLeaders})+'\n');
  for (const asset of ['cafe-finder.css','cafe-finder.js']) await copyAsset(join(ASSETS, asset), asset);
  for (const asset of ['sign-circle.webp','sign-circles.css','sign-circles.js','circle-scenes.webp','circle-regions.webp',...circleBlocks.map(b=>'circle-'+b.id+'.webp'),'circle-rounded.woff2','circle-rounded-OFL.txt']) await copyAsset(join(ASSETS, asset), asset);
  const guesthousesPage = renderGuesthousesPage();
  await writeDoc(guesthousesPage.file, guesthousesPage.html);
  await writeDoc('guesthouses.json', JSON.stringify(lodgingSnapshot(GUESTHOUSES), null, 2) + '\n');
  if (!IS_DEV) for (const page of renderNewsSections(data)) await writeDoc(page.file, page.html);
  if (!IS_DEV) {
    const disasterPage = renderHearingDisasterPage(data);
    await writeDoc(disasterPage.file, disasterPage.html);
  }
  for(const redirect of ENTRY_REDIRECTS)await writeDoc(redirect.from.slice(1)+'index.html',renderEntryRedirect(redirect));
  await copyFile(join(ROOT,'config','entry-redirects.json'),join(ROOT,'server','entry-redirects.json'));
  await writeFile(join(ROOT,'server','entry-redirects.caddy'),renderEntryRedirectsCaddy(),'utf8');
  await writeDoc('404.html', renderNotFoundPage());
  await writeDoc(FILES.sitemapHtml, renderSitemapHtmlPage({
    areas,
    generatedAt: data.generatedAt,
    count: data.count ?? data.articles.length,
    ...opts,
  }));
  await writeDoc(FILES.sitemap, renderSitemapXml({
    areas,
    generatedAt: data.generatedAt,
    archiveMonths: groups.map(([key]) => key),
    events: currentEvents,
    ...opts,
  }));
  await writeDoc(FILES.robots, renderRobots(opts));
  await writeDoc(FILES.feed, renderRss({
    generatedAt: data.generatedAt,
    articles: data.articles,
    ...opts,
  }));

  if (!IS_DEV) await writeDoc('cafe-related.json', JSON.stringify({articles:cafeRelated(data.articles)},null,2)+'\n');
  await copyAsset(join(__dirname, 'access-engagement.js'), 'access-engagement.js');
  for (const asset of ['stories.css','stories.js','stories-editor.js','stories-related.js']) await copyAsset(join(__dirname, 'assets', asset), asset);
  // ---- アセットコピー ----
  await copyAsset(join(__dirname, 'content-share.js'), 'content-share.js');
  for (const asset of ['content-share.css','content-share-ui.js']) await copyAsset(join(ASSETS, asset), asset);
  await copyAsset(join(__dirname, 'access-visit.js'), 'access-visit.js');
  await copyAsset(join(__dirname, 'styles.css'), FILES.styles);
  await copyAsset(join(ASSETS, 'site-shell.css'), 'site-shell.css');
  await copyAsset(join(ASSETS, 'home.css'), 'home.css');
  for (const asset of ['news-list.css', 'scene-news.svg', 'scene-events.svg', 'scene-stories.svg', 'scene-guide.svg']) {
    await copyAsset(join(ASSETS, asset), asset);
  }
  await copyAsset(join(ASSETS, 'browse.css'), 'browse.css');
  await copyAsset(join(ASSETS, 'info.css'), 'info.css');
  await copyAsset(join(ASSETS, 'about.css'), 'about.css');
  await copyAsset(join(ASSETS, 'contact-form.css'), 'contact-form.css');
  await copyAsset(join(ASSETS, 'contact-form.js'), 'contact-form.js');
  await copyAsset(join(ASSETS, 'support.css'), 'support.css');
  await copyFile(join(ROOT, 'config', 'site-navigation.json'), join(ROOT, 'server', 'site-navigation.json'));
  const footers = Object.fromEntries(['ja', 'en'].map(locale => [
    locale, renderFooter({ year: '{{year}}', locale }),
  ]));
  await writeFile(join(ROOT, 'server', 'site-footer.json'), JSON.stringify(footers, null, 2) + '\n');
  await copyAsset(join(ASSETS, 'directory.css'), 'directory.css');
  await copyAsset(join(ASSETS, 'world-cafes.css'), 'world-cafes.css');
  await copyAsset(join(ASSETS, 'world-cafes.js'), 'world-cafes.js');
  await copyAsset(join(ASSETS, 'directory-safety.js'), 'directory-safety.js');
  await copyAsset(join(ASSETS, 'admin-passkey.js'), 'admin-passkey.js');
  await copyAsset(join(ASSETS, 'directory-ui.js'), 'directory-ui.js');
  await copyAsset(join(ASSETS, 'directory-community.css'), 'directory-community.css');
  await copyAsset(join(ASSETS, 'cafe-welcome.css'), 'cafe-welcome.css');
  await copyAsset(join(ASSETS, 'cafe-guide.css'), 'cafe-guide.css');
  await copyAsset(join(ASSETS, 'cafe-polish.css'), 'cafe-polish.css');
  await copyAsset(join(ASSETS, 'cafe-search.js'), 'cafe-search.js');
  await copyAsset(join(ASSETS, 'cafe-preferences.js'), 'cafe-preferences.js');
  await cp(join(ASSETS, 'cafe-art'), join(DOCS, 'cafe-art'), {recursive: true});
  await copyAsset(join(ASSETS, 'admin-dashboard.css'), 'admin-dashboard.css');
  await copyAsset(join(ASSETS, 'admin-icons.css'), 'admin-icons.css');
  await copyAsset(join(ASSETS, 'access-analytics.css'), 'access-analytics.css');
  for (const asset of [
    'admin-steampunk.css', 'admin-zeppelin.webp', 'admin-compass.svg',
    'admin-skyline.webp', 'admin-airship.webp',
    'admin-metropolis.webp', 'admin-optic.svg',
  ]) {
    await copyFile(join(ASSETS, asset), join(DOCS, asset));
  }
  await copyAsset(join(ASSETS, 'access-report-retry.js'), 'access-report-retry.js');
  await copyAsset(join(ASSETS, 'admin-theme.js'), 'admin-theme.js');
  // Leaflet remains in use by the separate overseas directory.
  await cp(join(ASSETS, 'cafe-map', 'leaflet'), join(DOCS, 'cafe-map', 'leaflet'), {recursive: true});
  await copyAsset(join(__dirname, 'app.js'), FILES.app);
  await copyAsset(join(__dirname, 'webmcp.js'), 'webmcp.js');
  await copyAsset(join(__dirname, 'guide.js'), FILES.guideJs);
  await copyAsset(join(__dirname, 'events.js'), 'events.js');
  await copyAsset(join(__dirname, 'event-deadline.js'), 'event-deadline.js');
  await copyAsset(join(__dirname, 'event-cafe-feed.js'), 'event-cafe-feed.js');
  await copyAsset(join(ASSETS, 'events.css'), 'events.css');
  await copyAsset(join(ASSETS, 'event-detail.js'), 'event-detail.js');
  await copyAsset(join(ASSETS, 'reader.css'), 'reader.css');
  await copyAsset(join(ASSETS, 'guesthouses.js'), 'guesthouses.js');
  await copyAsset(join(__dirname, 'ui-controls.js'), 'ui-controls.js');
  await copyAsset(join(__dirname, 'og-image.svg'), FILES.og);
  await copyAsset(join(ROOT, 'content', 'connect', 'places.json'), join('data', 'connect', 'places.json'));
  await copyAsset(join(ROOT, 'content', 'connect', 'sign-cafes.json'), join('data', 'connect', 'sign-cafes.json'));
  await copyAsset(join(ROOT, 'content', 'connect', 'starbucks-entries.json'), join('data', 'connect', 'starbucks-entries.json'));

  // PWA・アイコン類（本番/devで共通名）
  await copyAsset(join(ASSETS, 'favicon.svg'), 'favicon.svg');
  await copyAsset(join(ASSETS, 'favicon.ico'), 'favicon.ico');
  await copyAsset(join(ASSETS, 'manifest.webmanifest'), 'manifest.webmanifest');
  const offlineHtml = join(ASSETS, 'offline.html');
  if (await fileExists(offlineHtml)) {
    await writeDoc('offline.html', await readFile(offlineHtml, 'utf8'));
  }
  await copyAsset(join(ASSETS, 'og-image.png'), 'og-image.png');
  await copyAsset(join(ASSETS, 'deaf-navi-ios-app-icon.png'), 'deaf-navi-ios-app-icon.png');
  await copyAsset(join(ASSETS, 'deaf-navi-ios-app-icon-20261030.jpg'), 'deaf-navi-ios-app-icon-20261030.jpg');
  if (await fileExists(join(ASSETS, 'icons'))) {
    for (const icon of await readdir(join(ASSETS, 'icons'))) {
      await copyAsset(join(ASSETS, 'icons', icon), join('icons', icon));
    }
    for (const name of ['apple-touch-icon.png','apple-touch-icon-precomposed.png']) {
      await copyAsset(join(ASSETS, 'icons', 'apple-touch-icon.png'), name);
    }
  }

  // Service Worker はビルドIDを埋め込んでキャッシュを世代管理する
  const swSrc = join(ASSETS, 'sw.js');
  if (await fileExists(swSrc)) {
    const generatedAt = data.generatedAt ?? new Date().toISOString();
    const sw = (await readFile(swSrc, 'utf8'))
      .replaceAll('__BUILD_ID__', `${generatedAt}-${clientAssetVersion}`)
      .replaceAll('__ASSET_VERSION__', clientAssetVersion);
    await writeDoc('sw.js', sw);
  }
  // Every production build, including event recovery, publishes the same app snapshot.
  if (!IS_DEV) await buildAppAPI();
}

main().catch((err) => {
  console.error('ビルド失敗:', err);
  process.exit(1);
});
