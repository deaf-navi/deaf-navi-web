/**
 * 暮らしのガイドページ。掲載データは src/guide-data.mjs で管理する。
 */

import { SITE_NAME, SITE_URL } from '../../config/site.mjs';
import { GUIDE_LAST_REVIEWED, GUIDE_SECTIONS } from '../guide-data.mjs';
import { GUIDE_TOPICS } from '../guide-topics.mjs';
import { GUESTHOUSE_GUIDE } from '../guesthouses-data.mjs';
import { HEARING_DISASTER } from '../hearing-disaster-data.mjs';

const readingGuides = [
  ...GUIDE_TOPICS.map(topic => ({ ...topic, path: `/guide/${topic.slug}/` })),
  { ...GUESTHOUSE_GUIDE, hint: '宿ごとの会話方法、料金、予約のしかた' },
  { ...HEARING_DISASTER, hint: '災害時の情報の受け取り方と支援資料' },
];

function readingLink(guide) {
  const sections = guide.sections ?? [];
  const text = [guide.title, guide.label, guide.hint, guide.description,
    ...sections.flatMap(s => [s.title, s.text, s.example, ...(s.items ?? [])])].join(' ');
  return `<a href="${escapeHtml(guide.path)}" data-guide-reading data-guide-search="${escapeHtml(text)}">
        <strong>${escapeHtml(guide.label ?? guide.title)}</strong><span>${escapeHtml(guide.hint)}</span>
      </a>`;
}
import { escapeHtml } from '../lib/text.mjs';
import { formatDateJaJST } from '../lib/dates.mjs';
import {
  jsonLdScript,
  renderFooter,
  renderHead,
  renderSkipLink,
  renderSiteHeader,
} from './partials.mjs';

function renderGuideItem(item, sectionLabel) {
  const searchText = [sectionLabel, item.title, item.summary, item.detail, ...(item.steps||[]), ...(item.relatedLinks||[]).map(link=>link.label)].join(' ');
  const linkLabel = item.linkLabel ?? '公式情報を見る';
  const recommended = item.recommended
    ? '\n            <span class="guide-card__badge">まず確認</span>'
    : '';
  return `
        <article class="guide-card" data-guide-item data-guide-search="${escapeHtml(searchText)}">
          <div class="guide-card__head">
            <h3 class="guide-card__title">${escapeHtml(item.title)}</h3>${recommended}
          </div>
          <p class="guide-card__summary">${escapeHtml(item.summary)}</p>
          <p class="guide-card__detail">${escapeHtml(item.detail)}</p>
${item.steps?.length ? `          <ol class="guide-card__steps" aria-label="利用の手順">${item.steps.map(step=>`<li>${escapeHtml(step)}</li>`).join('')}</ol>` : ''}
          ${item.reviewedAt ? `<p class="guide-card__reviewed">掲載説明の確認: <time datetime="${escapeHtml(item.reviewedAt)}">${escapeHtml(item.reviewedAt)}</time></p>` : ''}
          <a class="guide-card__link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(item.title)}の${escapeHtml(linkLabel)}（新しいタブで開く）">
            ${escapeHtml(linkLabel)} <span aria-hidden="true">↗</span>
          </a>
${(item.relatedLinks||[]).map(link=>/^\/(?!\/)/.test(link.url)
    ? `          <a class="guide-card__link guide-card__related" href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a>`
    : `          <a class="guide-card__link guide-card__related" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(link.label)}（新しいタブで開く）">${escapeHtml(link.label)} <span aria-hidden="true">↗</span></a>`).join('')}
        </article>`;
}

export function renderGuidePage({ isDev, files, clientAssetVersion = '20261016info' }) {
  const guideTitle = `暮らしのガイド | ${SITE_NAME}`;
  const guideUrl = `${SITE_URL}${files.guide}`;
  const description = '聴覚障害・難聴・ろう者の暮らしに役立つ緊急通報、医療、教育、就労、電話サービス、デフスポーツの公的情報と実用ツールを検索できるガイド。';
  const totalItems = GUIDE_SECTIONS.reduce((total, section) => total + section.items.length, 0);
  const reviewedLabel = formatDateJaJST(GUIDE_LAST_REVIEWED);
  const sectionsHtml = GUIDE_SECTIONS.map((section) => `
    <section class="guide-section" data-guide-section aria-labelledby="guide-${escapeHtml(section.id)}">
      <div class="guide-section__head">
        <h2 id="guide-${escapeHtml(section.id)}">${escapeHtml(section.label)}</h2>
        <span class="guide-section__count" data-guide-section-count>${section.items.length}件</span>
      </div>
      <p class="guide-section__summary">${escapeHtml(section.summary)}</p>
      <div class="guide-grid">
${section.items.map((item) => renderGuideItem(item, section.label)).join('\n')}
      </div>
${section.id === 'emergency' ? `      <aside class="guide-app-note" aria-labelledby="guide-app-heading">
        <h3 id="guide-app-heading">伝えたい内容を、iPhoneに保存しておく</h3>
        <p>Deaf Naviアプリでは、必要な情報を緊急カードにまとめて端末内に保存し、大きな文字で提示できます。ウィジェットからカードを開くこともできます。</p>
        <p class="guide-app-note__detail">無料のiPhoneアプリです。緊急通報の方法や登録は、上の各サービスの公式案内をご確認ください。</p>
        <a href="/go/ios/guide" target="_blank" rel="noopener noreferrer" aria-label="App Storeで見る（新しいタブで開く）">App Storeで見る <span aria-hidden="true">↗</span></a>
      </aside>` : ''}
    </section>`).join('\n');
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

${renderSiteHeader({
    subLabel: '暮らしのガイド',
    lead: '暮らしの場面に合わせて、伝え方の例文や相談先を探せます。',
    current: 'guide',
  })}

  <main id="main" class="container guide" role="main">
    <section class="guide-search" aria-labelledby="guide-search-heading">
      <div class="guide-search__head">
        <div>
          <h2 id="guide-search-heading">ガイドを検索</h2>
        </div>
        <p class="guide-search__meta" aria-live="polite">解説 <strong id="guide-reading-count">${readingGuides.length}</strong>件　窓口・ツール <strong id="guide-visible-count">${totalItems}</strong>件</p>
      </div>
      <label class="sr-only" for="guide-search">キーワード</label>
      <div class="guide-search-row"><input class="guide-search__input" id="guide-search" name="q" type="search" inputmode="search" autocomplete="off" placeholder="例：手話通訳 申込"><button type="button" class="filter" id="guide-clear" hidden>検索をクリア</button></div>
      <p class="guide-search__reviewed">窓口・ツールの最終更新: <time datetime="${GUIDE_LAST_REVIEWED}">${escapeHtml(reviewedLabel)}</time>（確認日は各項目に記載）</p>
    </section>

    <nav class="guide-topics" aria-label="場面から探す">${GUIDE_SECTIONS.map(section => `<a href="#guide-${escapeHtml(section.id)}">${escapeHtml(section.label)}</a>`).join('')}</nav>

    <section class="guide-reading" aria-labelledby="guide-reading-heading">
      <h2 id="guide-reading-heading">場面別の解説</h2>
      <nav class="guide-destinations" aria-label="目的別ガイド">${readingGuides.map(readingLink).join('\n')}</nav>
    </section>

    <aside class="guide-alert" aria-label="緊急通報に関する注意">
      <strong>緊急時に備えて、事前登録と操作確認を。</strong>
      <span>サービスごとに登録条件や対応地域が異なります。実際の緊急時には、利用できる手段ですぐに通報してください。</span>
    </aside>

${sectionsHtml}
    <p id="guide-empty" class="empty" role="status" hidden>該当するガイドがありません。別のキーワードで検索してください。</p>

    <p class="guide-related">会話の補助に <a href="./otomado/#/board">おとまどの筆談</a> ／ 出かける場所を探すなら <a href="./connect/sign-cafe/">手話カフェ</a></p>
    <p class="guide-disclaimer">掲載内容は公的情報や実用ツールへの入口です。制度・受付期間・対応地域・サービス内容は変更される場合があるため、申請や利用の前にリンク先の最新情報をご確認ください。</p>
    <p class="about__back"><a href="./">← ニュースへ戻る</a></p>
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
</html>`;
}
