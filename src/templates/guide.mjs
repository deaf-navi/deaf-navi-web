/**
 * 暮らしのガイド。内容・確認日は guide-data と各解説ページを参照する。
 */
import { SITE_NAME, SITE_URL } from '../../config/site.mjs';
import { GUIDE_LAST_REVIEWED, GUIDE_SECTIONS } from '../guide-data.mjs';
import { GUIDE_TOPICS } from '../guide-topics.mjs';
import { GUESTHOUSE_GUIDE } from '../guesthouses-data.mjs';
import { HEARING_DISASTER } from '../hearing-disaster-data.mjs';
import { escapeHtml } from '../lib/text.mjs';
import { formatDateJaJST } from '../lib/dates.mjs';
import { guideIcon, guideIllustration } from './guide-art.mjs';
import { jsonLdScript, renderFooter, renderHead, renderSkipLink, renderGlobalHeader } from './partials.mjs';

const readingGuides = [
  ...GUIDE_TOPICS.map(topic => ({ ...topic, path: `/guide/${topic.slug}/` })),
  { ...GUESTHOUSE_GUIDE, hint: '宿ごとの会話方法、料金、予約のしかた' },
  { ...HEARING_DISASTER, hint: '災害時の情報の受け取り方と支援資料' },
];

// One reading can be useful in several situations. The unfiltered list counts it once.
const readingTopics = {
  '/guide/life/': ['medical', 'phone'],
  '/guide/systems/': ['employment', 'education'],
  '/guide/accessibility/': ['phone', 'education', 'employment', 'life'],
  [GUESTHOUSE_GUIDE.path]: ['life'],
  [HEARING_DISASTER.path]: ['emergency'],
};

function readingLink(guide) {
  const sections = guide.sections ?? [];
  const topics = readingTopics[guide.path] ?? [];
  const text = [guide.title, guide.label, guide.hint, guide.description,
    ...sections.flatMap(s => [s.title, s.text, s.example, ...(s.items ?? [])])].join(' ');
  const icon = guide.path === GUESTHOUSE_GUIDE.path ? 'stay'
    : guide.path === HEARING_DISASTER.path ? 'disaster'
    : guide.slug === 'accessibility' ? 'speech' : topics[0] || 'life';
  return `<a href="${escapeHtml(guide.path)}" data-guide-reading data-guide-search="${escapeHtml(text)}" data-scenes="${topics.join(' ')}">
        <span class="guide-mark guide-mark--${icon}">${guideIcon(icon)}</span>
        <span class="guide-reading-copy"><strong>${escapeHtml(guide.label ?? guide.title)}</strong><span>${escapeHtml(guide.hint)}</span></span>
        ${guideIcon('next')}
      </a>`;
}

function renderTopic(section) {
  const label = section.id === 'phone' ? '電話・通訳' : section.label;
  return `<a href="#guide-${section.id}" data-scene="${section.id}">
          ${guideIcon(section.id)}<span>${escapeHtml(label)}</span>${guideIcon('next')}
        </a>`;
}

function renderLinks(item) {
  const linkLabel = item.linkLabel ?? '公式情報を見る';
  const related = (item.relatedLinks || []).map(link => /^\/(?!\/)/.test(link.url)
    ? `<a class="guide-card__link guide-card__related" href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a>`
    : `<a class="guide-card__link guide-card__related" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(link.label)}（新しいタブで開く）">${escapeHtml(link.label)} <span aria-hidden="true">↗</span></a>`);
  return `<div class="guide-links">
            <a class="guide-card__link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.title)}の${escapeHtml(linkLabel)}（新しいタブで開く）">
              ${escapeHtml(linkLabel)} <span aria-hidden="true">↗</span>
            </a>
            ${related.join('\n            ')}
          </div>`;
}

function renderGuideItem(item, section) {
  const text = [section.label, item.title, item.summary, item.detail, ...(item.steps || []),
    ...(item.relatedLinks || []).map(link => link.label)].join(' ');
  const title = escapeHtml(item.title).replace(/、(.+)$/u, '、<span class="guide-card__phrase">$1</span>');
  const heading = `<h3 class="guide-card__title">${title}${item.recommended ? ' <span class="guide-card__badge">まず確認</span>' : ''}</h3>`;
  const body = `<p class="guide-card__summary">${escapeHtml(item.summary)}</p>
          <p class="guide-card__detail">${escapeHtml(item.detail)}</p>
          ${item.steps?.length ? `<ol class="guide-card__steps" aria-label="利用の手順">${item.steps.map(step => `<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''}
          ${renderLinks(item)}
          ${item.reviewedAt ? `<p class="guide-card__reviewed">掲載説明の確認日　<time datetime="${escapeHtml(item.reviewedAt)}">${escapeHtml(item.reviewedAt)}</time></p>` : ''}`;
  // Keep the instructions, warnings and outgoing links immediately accessible in emergencies.
  const content = section.id === 'emergency'
    ? `${heading}\n          ${body}`
    : `<details>
            <summary>${heading}</summary>
            <div class="guide-card__body">${body}</div>
          </details>`;
  return `<article class="guide-card" data-guide-item data-guide-search="${escapeHtml(text)}">
          ${content}
        </article>`;
}

function renderSection(section) {
  const emergency = section.id === 'emergency';
  return `<section class="guide-section" data-guide-section="${section.id}" aria-labelledby="guide-${section.id}">
      <div class="guide-section__head">
        <h2 id="guide-${section.id}" tabindex="-1">${guideIcon(section.id)}<span>${escapeHtml(section.label)}</span></h2>
        <span class="guide-section__count" data-guide-section-count>${section.items.length}件</span>
        <a class="guide-scene-reset" href="#guide-all" data-guide-reset hidden>すべて表示</a>
      </div>
      <p class="guide-section__summary">${escapeHtml(section.summary)}</p>
      ${emergency ? `<aside class="guide-alert" aria-label="緊急通報に関する注意">
        <strong>緊急時に備えて、事前登録と操作確認を。</strong>
        <span>サービスごとに登録条件や対応地域が異なります。実際の緊急時には、利用できる手段ですぐに通報してください。</span>
      </aside>` : ''}
      <div class="guide-resources">
        ${section.items.map(item => renderGuideItem(item, section)).join('\n        ')}
      </div>
${emergency ? `      <aside class="guide-app-note" aria-labelledby="guide-app-heading">
        <h3 id="guide-app-heading">伝えたい内容を、iPhoneに保存しておく</h3>
        <p>Deaf Naviアプリでは、必要な情報を緊急カードにまとめて端末内に保存し、大きな文字で提示できます。ウィジェットからカードを開くこともできます。</p>
        <p class="guide-app-note__detail">無料のiPhoneアプリです。緊急通報の方法や登録は、上の各サービスの公式案内をご確認ください。</p>
        <a href="/go/ios/guide" target="_blank" rel="noopener noreferrer" aria-label="App Storeで見る（新しいタブで開く）">App Storeで見る <span aria-hidden="true">↗</span></a>
      </aside>` : ''}
      <a class="guide-section-back" href="#guide-picker-heading">場面を選び直す${guideIcon('top')}</a>
    </section>`;
}

export function renderGuidePage({ isDev, files, clientAssetVersion = '20261016info' }) {
  const guideTitle = `暮らしのガイド | ${SITE_NAME}`;
  const guideUrl = `${SITE_URL}${files.guide}`;
  const description = '聴覚障害・難聴・ろう者の暮らしに役立つ緊急通報、医療、教育、就労、電話サービス、デフスポーツの公的情報と実用ツールを検索できるガイド。';
  const totalItems = GUIDE_SECTIONS.reduce((total, section) => total + section.items.length, 0);
  const reviewedLabel = formatDateJaJST(GUIDE_LAST_REVIEWED);
  const guideJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': guideUrl,
    url: guideUrl,
    name: guideTitle,
    description,
    inLanguage: 'ja-JP',
    dateModified: GUIDE_LAST_REVIEWED,
    isPartOf: { '@id': `${SITE_URL}#website` },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: totalItems,
      itemListElement: GUIDE_SECTIONS.flatMap((section) => section.items).map((item, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: item.title,
        url: item.url,
      })),
    },
  };

  return `<!DOCTYPE html>
<html lang="ja">
<head>
${renderHead({
    title: guideTitle,
    description,
    canonical: guideUrl,
    robots: isDev ? 'noindex,nofollow,noarchive' : 'index,follow,max-image-preview:large,max-snippet:-1',
    ogUrl: guideUrl,
    stylesFile: files.styles,
    jsonLd: jsonLdScript(guideJsonLd),
  })}
  <link rel="stylesheet" href="./browse.css?v=${escapeHtml(clientAssetVersion)}">
  <link rel="stylesheet" href="./info.css?v=${escapeHtml(clientAssetVersion)}">
  <link rel="stylesheet" href="./reader.css?v=20261017seo">
</head>
<body class="browse-page guide-page">
  ${renderSkipLink()}

${renderGlobalHeader({ current: 'guide' })}

  <main id="main" role="main" class="guide">
    <div class="guide-intro">
      <div class="container guide-intro__inner">
        <div class="guide-intro__text">
          <h1>暮らしのガイド</h1>
          <p>伝え方の文例や相談先を、場面ごとに探せます。</p>
        </div>
        ${guideIllustration}
        <div class="guide-finder" role="search" aria-label="暮らしのガイド" hidden>
          <label class="sr-only" for="guide-search">解説や窓口をキーワードで検索</label>
          ${guideIcon('search')}
          <input id="guide-search" type="search" name="q" autocomplete="off" inputmode="search" enterkeyhint="search" aria-controls="guide-results" placeholder="例：手話通訳、病院">
          <button id="guide-clear" type="button" aria-label="検索をクリア" hidden>${guideIcon('close')}</button>
        </div>
      </div>
    </div>

    <div class="container guide-layout">
      <nav class="guide-picker" aria-labelledby="guide-picker-heading">
        <div class="guide-picker__head">
          <h2 id="guide-picker-heading" tabindex="-1">場面から探す</h2>
        </div>
        <div class="guide-topics" id="guide-all">
          ${GUIDE_SECTIONS.map(renderTopic).join('\n          ')}
        </div>
      </nav>
      <div id="guide-results" tabindex="-1">
        <p id="guide-status" role="status" class="sr-only" aria-atomic="true"></p>
        <div class="guide-result-bar" hidden>
          <strong>検索結果</strong>
          <a href="#guide-all" data-guide-reset>すべて表示</a>
        </div>
        <section class="guide-reading" aria-labelledby="guide-reading-heading">
          <div class="guide-list-head">
            <h2 id="guide-reading-heading">解説・文例</h2>
            <span><span id="guide-reading-count">${readingGuides.length}</span>件</span>
          </div>
          <nav class="guide-destinations" aria-label="目的別ガイド">
            ${readingGuides.map(readingLink).join('\n            ')}
          </nav>
        </section>

        <div id="guide-directory">
          <div class="guide-list-head">
            <h2>窓口・ツール</h2>
            <span><span id="guide-visible-count">${totalItems}</span>件</span>
          </div>
          ${GUIDE_SECTIONS.map(renderSection).join('\n          ')}
        </div>
        <div id="guide-empty" hidden>
          <h2>該当するガイドが見つかりません</h2>
          <p>キーワードを短くするか、別の言葉で検索してください。</p>
          <button type="button" data-guide-reset>検索をクリア</button>
        </div>
        <a class="guide-back" href="#main">${guideIcon('top')}検索・場面選択に戻る</a>
        <aside class="guide-notes" aria-label="掲載情報について">
          <p class="guide-search__reviewed">窓口・ツールの最終更新　<time datetime="${GUIDE_LAST_REVIEWED}">${escapeHtml(reviewedLabel)}</time></p>
          <p class="guide-disclaimer">掲載内容は公的情報や実用ツールへの入口です。制度・受付期間・対応地域・サービス内容は変更される場合があるため、申請や利用の前にリンク先の最新情報をご確認ください。</p>
        </aside>
        <nav class="guide-related" aria-label="関連ページ">
          <a href="./otomado/#/board">おとまどの筆談</a>
          <a href="./connect/sign-cafe/">手話カフェ</a>
          <a href="./">ニュースへ戻る</a>
        </nav>
      </div>
    </div>
  </main>

${renderFooter({
    year: new Date().getFullYear(),
    links: [
      { href: './deaf-navi-world-jp.html', label: 'Deaf Navi World-JP' },
      { href: './otomado/', label: 'おとまど' },
      { href: './about.html', label: 'Deaf Naviについて' },
    ],
  })}

  <script src="./ui-controls.js" defer></script>
  <script src="./${files.guideJs}?v=${escapeHtml(clientAssetVersion)}" defer></script>
</body>
</html>`.replace(/^[ \t]+\r?\n/gm, '');
}
