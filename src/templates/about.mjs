/**
 * 「Deaf Naviについて」ページ。
 */

import {
  APP_STORE_URL,
  SITE_NAME,
  SITE_URL,
} from '../../config/site.mjs';
import { WEB_REGION_ORDER, REGION_UI } from '../../config/regions.mjs';
import { CATEGORY_ORDER, CATEGORY_UI } from '../../config/categories.mjs';
import { escapeHtml } from '../lib/text.mjs';
import {
  EXTERNAL_ARROW_SVG,
  jsonLdScript,
  renderFooter,
  renderHead,
  renderSkipLink,
  renderSiteHeader,
} from './partials.mjs';

const sections = [
  ['about-concept', 'サイトの使い方'],
  ['about-policy', 'ニュースの選び方'],
  ['about-update', '更新・配信'],
  ['ios-app', 'iOSアプリ'],
  ['about-operator', '運営者'],
  ['about-correction', '訂正・問い合わせ'],
  ['about-privacy', 'プライバシー'],
  ['updates', '更新履歴'],
];

const categoryExamples = {
  policy: '法律・条例・給付・雇用・助成など',
  accessibility: '手話通訳・要約筆記・字幕・合理的配慮・窓口対応など',
  relay: '電話リレーサービス・ヨメテル・手話リンクなど',
  medical: '病院・治療・補聴器・人工内耳・診断など',
  education: '学校・大学・授業・入試・研究など',
  technology: '音声認識・自動字幕・手話翻訳・支援技術・アプリなど',
  culture: 'ろう演劇・ろう映画・手話パフォーマンス・ろうアート・手話狂言など',
  sports: 'デフリンピック・競技団体・選手・大会情報など',
  safety: '災害情報・避難・緊急通報・警察/消防対応など',
  event: '手話講座・講演会・セミナー・体験会・交流会など',
  local: '都道府県・市区町村単位のローカル情報',
  general: '上記以外の関連トピック',
};

const serviceIcons = {
  news: 'M5 4h14v14a3 3 0 0 0 3 3H5a3 3 0 0 1-3-3V8h3m0-4v13m4-9h6m-6 4h6m-6 4h4M19 9h3v12',
  meet: 'M3 4h18v16H3zM7 2v4m10-4v4M3 9h18m-13 4h2m4 0h2m-8 4h2',
  guide: 'M12 6C9 4 6 3 2 4v14c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2v14',
  talk: 'M5 3h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9l-5 4v-4a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3ZM7 8h10M7 13h6',
};

function serviceIcon(key) {
  return `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${serviceIcons[key]}"/></svg>`;
}

function contents() {
  const links = sections.map(([id, label]) =>
    `<a href="#${id}">${label}</a>`);
  return `<nav class="about-menu" id="about-menu" tabindex="-1" aria-label="このページの目次">
      <h2>このページの目次</h2>
      <div class="about-menu__links">${links.join('')}</div>
    </nav>`;
}

function heading(id, title) {
  return `<div class="about-heading">
          <h2 id="${id}" tabindex="-1">${title}</h2>
          <a href="#about-menu" class="about-return">目次</a>
        </div>`;
}

function categoryLinks(indexHref) {
  return CATEGORY_ORDER.filter(key => key !== 'all').map(key => {
    const label = CATEGORY_UI[key];
    const example = categoryExamples[key];
    return `<li><a href="${indexHref}?category=${encodeURIComponent(key)}">${escapeHtml(label)}</a>${example ? `<span>${escapeHtml(example)}</span>` : ''}</li>`;
  }).join('\n            ');
}

export function renderAboutPage({ generatedAt, isDev, files, clientAssetVersion = '20261016info' }) {
  const aboutTitle = `${isDev ? '[DEV] ' : ''}Deaf Naviについて | ${SITE_NAME}`;
  const aboutUrl = `${SITE_URL}${files.about}`;
  const indexHref = isDev ? './index-dev.html' : './';
  const robots = isDev ? 'noindex,nofollow,noarchive' : 'index,follow';
  const aboutJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': aboutUrl,
    url: aboutUrl,
    name: aboutTitle,
    description: 'Deaf Navi Web と Deaf Navi World-JP/Original のコンセプト・情報源・更新頻度・運営者情報。',
    inLanguage: 'ja-JP',
    isPartOf: { '@id': `${SITE_URL}#website` },
    mainEntity: {
      '@type': 'MobileApplication',
      name: 'Deaf Navi',
      operatingSystem: 'iOS',
      applicationCategory: 'LifestyleApplication',
      url: APP_STORE_URL,
      image: `${SITE_URL}deaf-navi-ios-app-icon-20261030.jpg`,
      description: '聴覚障害のある方、ろう者・難聴者、その家族や支援者のために、制度・イベント・ニュースとコミュニケーション支援をまとめたiOSアプリ。',
    },
  };

  return `<!DOCTYPE html>
<html lang="ja">
<head>
${renderHead({
    title: aboutTitle,
    description: 'Deaf Navi Web、Deaf Navi World、iOSアプリ「Deaf Navi」の機能、コンセプト、情報源、更新頻度、運営者についてのご案内。',
    canonical: isDev ? `${SITE_URL}about.html` : aboutUrl,
    robots,
    ogType: 'article',
    ogUrl: aboutUrl,
    stylesFile: files.styles,
    feedUrl: `${SITE_URL}${files.feed}`,
    jsonLd: jsonLdScript(aboutJsonLd),
  })}
  <link rel="stylesheet" href="./browse.css?v=${escapeHtml(clientAssetVersion)}">
  <link rel="stylesheet" href="./info.css?v=${escapeHtml(clientAssetVersion)}">
  <link rel="stylesheet" href="./contact-form.css?v=20261023">
  <link rel="stylesheet" href="./about.css?v=20261216read">
  <script src="./contact-form.js?v=20261216read" defer></script>
</head>
<body class="browse-page about-page">
  ${renderSkipLink()}

${renderSiteHeader({
    subLabel: `について${isDev ? ' DEV' : ''}`,
    lead: 'ろう者・難聴者・中途失聴者と、ご家族や支援者のための無料の情報サイトです。きこえと手話に関するニュースや、交流の場を紹介します。',
    current: 'about',
    nav: {
      newsHref: indexHref,
      guideHref: `./${files.guide}`,
      aboutHref: `./${files.about}`,
    },
  })}

  <main id="main" class="container about-layout">
    ${contents()}
    <div class="about-body">
      <section aria-labelledby="about-concept">
        ${heading('about-concept', 'サイトの使い方')}
        <dl class="about-services">
          <div>
            <dt>${serviceIcon('news')}ニュースを読む</dt>
            <dd>国内の話題と、海外の記事を日本語訳や原文で読めます。</dd>
            <dd class="about-links"><a href="${indexHref}">国内ニュース</a><a href="./deaf-navi-world-jp.html">World 日本語</a><a href="./deaf-navi-world-original.html">World 原文</a></dd>
          </div>
          <div>
            <dt>${serviceIcon('meet')}交流の場を探す</dt>
            <dd>地域や開催日から、手話で交流できる場所や催しを探せます。</dd>
            <dd class="about-links"><a href="./events.html">イベント</a><a href="./connect/sign-circle/">手話サークル</a><a href="./connect/sign-cafe/">全国の手話カフェ一覧</a><a href="./connect/sign-cafe/events/">手話カフェイベント</a></dd>
          </div>
          <div>
            <dt>${serviceIcon('guide')}暮らしの情報を調べる</dt>
            <dd>緊急通報、医療、教育、就労、電話サービスの相談先や、制度の解説を読めます。</dd>
            <dd class="about-links"><a href="./${files.guide}">暮らしのガイド</a><a href="./stories/">読みもの</a><a href="./guide/hearing-disaster/">聞こえと防災</a><a href="./guide/guesthouses/">ろう者が営む宿</a></dd>
          </div>
          <div>
            <dt>${serviceIcon('talk')}筆談や字幕を使う</dt>
            <dd>「おとまど」では、筆談ボード、リアルタイム字幕、周囲の音を画面で知らせる機能を無料で使えます。</dd>
            <dd class="about-links"><a href="./otomado/">おとまどを開く</a></dd>
          </div>
        </dl>
      </section>

      <section id="about-policy" tabindex="-1" aria-labelledby="about-policy-heading">
        ${heading('about-policy-heading', 'ニュースの選定方針')}
        <p>国内ニュースは自動で集め、分類して掲載します。同じ話題の記事が複数あるときは、公式団体や専門機関、公的機関、主要な報道機関の発信を優先します。</p>
        <p class="about-caution">すべての記事を人が事前に確認しているわけではありません。医療・制度・災害に関する情報は、必ず公式情報や元記事で最新の内容をご確認ください。</p>
        <h3>ニュースに付く情報源のラベル</h3>
        <dl class="about-tiers">
          <div><dt><span class="source-tier source-tier--official">一次情報</span></dt><dd>公式団体や公的機関が直接発信した情報です。公式の配信元やGoogle Newsから取得します。</dd></div>
          <div><dt><span class="source-tier source-tier--specialist">専門情報</span></dt><dd>聴覚障害、手話、医療、教育、デフスポーツなどを専門とする団体や媒体の情報です。</dd></div>
          <div><dt><span class="source-tier source-tier--news">報道・発見</span></dt><dd>Google Newsで見つけた報道や公開情報から、テーマとの関連性や出典を基に選びます。</dd></div>
          <div><dt><span class="source-tier source-tier--broad">関連媒体</span></dt><dd>周辺分野を扱う媒体のうち、テーマとの関連性が掲載基準を満たした記事です。</dd></div>
        </dl>
        <h3 id="about-sources" tabindex="-1">主な情報源</h3>
        <details class="about-fold">
          <summary>国内の団体・メディア</summary>
          <h4 class="about__h4">公式・専門媒体（直接RSS/Atom）</h4>
          <ul>
            <li><a href="https://www.jfd.or.jp/" target="_blank" rel="noopener noreferrer">全日本ろうあ連盟</a> — 全国規模の連盟公式情報（制度・手話言語法を含む）</li>
            <li><a href="https://www.tfd.deaf.tokyo/" target="_blank" rel="noopener noreferrer">東京都聴覚障害者連盟</a> — 地域連盟の活動情報</li>
            <li><a href="https://shikaku.in/" target="_blank" rel="noopener noreferrer">しかくタイムズ</a> — ろう者・難聴者向けイベント情報</li>
            <li><a href="https://co-coco.jp/" target="_blank" rel="noopener noreferrer">こここ</a> — マガジンハウス運営の福祉クリエイティブマガジン</li>
            <li><a href="https://ameblo.jp/jtd2009/" target="_blank" rel="noopener noreferrer">日本ろう者劇団</a> — 手話狂言・公演情報</li>
            <li><a href="https://www.jfd.or.jp/sc/" target="_blank" rel="noopener noreferrer">全日本ろうあ連盟スポーツ委員会</a>、<a href="https://jdba.sakura.ne.jp/" target="_blank" rel="noopener noreferrer">日本デフバスケットボール協会</a>、<a href="https://www.deafswim.or.jp/" target="_blank" rel="noopener noreferrer">日本デフ水泳協会</a> — 国内デフスポーツ情報</li>
            <li>北海道・札幌・兵庫・鹿児島・沖縄の聴覚障害者情報センター、地域団体の公式フィード — 講座・交流会・相談会などの地域イベント情報</li>
          </ul>
          <h4 class="about__h4">その他の公式・専門媒体</h4>
          <ul>
            <li><a href="https://www.zennancho.or.jp/" target="_blank" rel="noopener noreferrer">全日本難聴者・中途失聴者団体連合会</a>、<a href="https://www.com-sagano.com/" target="_blank" rel="noopener noreferrer">全国手話研修センター</a>、<a href="https://www.jyoubun-center.or.jp/" target="_blank" rel="noopener noreferrer">聴力障害者情報文化センター</a> ほか</li>
            <li><a href="https://www.nftrs.or.jp/" target="_blank" rel="noopener noreferrer">電話リレーサービス</a>、<a href="https://zentsuken.cocolog-nifty.com/blog/" target="_blank" rel="noopener noreferrer">全通研NOW!!</a>、<a href="https://audiology-japan.jp/" target="_blank" rel="noopener noreferrer">日本聴覚医学会</a> ほか</li>
            <li>YouTube公式チャンネル、note、UDCast、Palabra、Silent Voice などの公開RSS/Atom</li>
            <li>これらの媒体やSNSでは、関連する言葉のスコアが一定以上の記事を掲載候補にします。</li>
          </ul>
          <h4 class="about__h4">主要報道機関・公的機関（Google News RSS）</h4>
          <ul>
            <li>朝日新聞・読売新聞・NHK系記事・自治体/公的機関・PR TIMES など、Google News RSS に掲載される国内ニュースを参照します。</li>
            <li>検索には次の語などを使います。<br>聴覚障害 / 難聴 / ろう者 / 手話 / 情報保障 / アクセシビリティ / 防災 / 技術・AI / イベント・講座 / 電話リレー / ヨメテル / 補聴器 / 人工内耳 / ろう学校 / デフスポーツ / ろう文化・芸能 ほか</li>
            <li>電話リレー・ヨメテル系の記事は専用カテゴリで表示し、トップの「すべて」からは除外しています。</li>
          </ul>
        </details>
        <details class="about-fold">
          <summary>Worldの海外メディアと翻訳方法</summary>
          <ul>
            <li>Google News RSSから、海外の主要メディアの記事と、多言語で検索した地域ごとの記事を集めます。</li>
            <li><strong>アジア・オセアニア</strong><br>ABC News Australia、SBS News、The Guardian、RNZ、CNA、The Japan Times、The Korea Herald ほか</li>
            <li><strong>北米・中南米</strong><br>AP News、Reuters、NPR、The New York Times、The Washington Post、CBC News、El Pais、Folha de S.Paulo ほか</li>
            <li><strong>ヨーロッパ・CIS</strong><br>BBC News、Reuters、Deutsche Welle、France 24、Euronews、POLITICO Europe、Le Monde、The Kyiv Independent ほか</li>
            <li><strong>中東・アフリカ</strong><br>Al Jazeera、The National、Arab News、Africanews、News24、Daily Maverick、Nation Africa ほか</li>
            <li>英語に加えて、スペイン語、ポルトガル語、フランス語、ドイツ語、イタリア語、トルコ語、韓国語、中国語、アラビア語などの検索語を使い、鮮度を優先しながら地域が偏りすぎないように並べています。</li>
            <li>Deaf Navi World-JP は自動翻訳後に「ろう」「難聴」「手話」「補聴器」「Auslan」などの用語補正を行い、翻訳取得に失敗した記事は専用のAI処理で補完します。Deaf Navi World-Original では翻訳せず、各ソースの原文タイトル・要約を表示します。</li>
      </ul>
          </ul>
        </details>
        <h3 id="about-categories" tabindex="-1">カテゴリと地域の絞り込み</h3>
        <p>見出しと要約からカテゴリを判定します。「電話リレー・ヨメテル」は「すべて」の対象外です。専用のカテゴリからご覧ください。</p>
        <details class="about-fold">
          <summary>カテゴリ別の国内ニュース</summary>
          <ul class="about-topics">
            ${categoryLinks(indexHref)}
          </ul>
        </details>
        <details class="about-fold">
          <summary>地域の分け方</summary>
          <p>見出しや要約にある都道府県名から、国内ニュースを次の地域に分けます。</p>
          <p>${WEB_REGION_ORDER.filter(key => key !== 'nationwide').map(key => escapeHtml(REGION_UI[key])).join('／')}</p>
          <p>複数の地域に関する記事や、所在地を読み取れない記事には、地域を付けない場合があります。</p>
        </details>
      </section>

      <section aria-labelledby="about-update">
        ${heading('about-update', 'ニュースの更新・配信')}
        <p>国内とWorldのニュースは、毎日<strong>6時10分、12時10分、18時10分ごろ</strong>（日本時間）に収集します。定時の収集のほかに、翻訳の補完や情報の確認・修正も行います。</p>
        <p>Worldの日本語版は自動翻訳を含みます。過去の記事もあるため、制度の内容や募集の状況は掲載日と配信元をご確認ください。</p>
        <details class="about-fold">
          <summary>掲載件数と自動更新の仕組み</summary>
          <h3>国内ニュース</h3>
          <p>GitHub ActionsでRSSを収集します。一時的なエラーが出た場合は再試行し、前回取得した45日以内の記事を補完候補にします。</p>
          <p>公開から180日以内の記事を中心に、関連性、鮮度、出典、カテゴリを判定します。見出しに加え、URL、日付、数字を比べて重複を整理します。見出しとほぼ同じ要約や配信システムの定型文は表示しません。</p>
          <p>「電話リレー・ヨメテル」を除く通常のカテゴリで最大400件を保持します。最初は20話題を表示し、20話題ずつ追加できます。検索や絞り込みは全件が対象です。</p>
          <h3>World</h3>
          <p>海外の記事を最大600件保持します。日本語版（World-JP）と原文版（World-Original）を切り替えて読めます。</p>
        </details>
        <h3 id="about-feeds" tabindex="-1">RSS配信</h3>
        <div class="about-links"><a href="${SITE_URL}${files.feed}">国内（最新50件）</a><a href="${SITE_URL}feed-world.xml">World 日本語</a><a href="${SITE_URL}feed-world-original.xml">World 原文</a></div>
        <p>記事の本文・要約は各発信元からの抜粋です。記事のリンクを開くと、発信元のサイトへ移動します。著作権は各発信元に帰属します。</p>
      </section>

      <section id="ios-app" tabindex="-1" aria-labelledby="about-ios-app">
        ${heading('about-ios-app', 'iOSアプリ')}
        <div class="about-download">
          <img src="./deaf-navi-ios-app-icon-20261030.jpg" width="80" height="80" loading="lazy" decoding="async" alt="Deaf Navi iOSアプリのアイコン">
          <div>
            <h3>Deaf Navi</h3>
            <a class="about-app__store-link" href="/go/ios/about" target="_blank" rel="noopener noreferrer" aria-label="App Storeで見る（Deaf Navi、新しいタブで開く）">App Storeで見る ${EXTERNAL_ARROW_SVG}</a>
          </div>
        </div>
        <p>Web版と同じニュースや暮らしのガイドに加え、日常のコミュニケーションを支える機能を手元で使えます。</p>
        <details class="about-fold">
          <summary>アプリの主な機能</summary>
          <h3 id="about-app-news">ニュース・イベント</h3>
          <p>国内ニュース、Deaf Navi World、関係団体のイベントをまとめて確認できます。</p>
          <h3 id="about-app-guide">暮らしのガイド</h3>
          <p>制度、医療、教育、就労、災害・緊急時の公式情報と、暮らしに役立つツールを探せます。</p>
          <h3 id="about-app-tools">情報保障ツール</h3>
          <p>緊急カード、コミュニケーションボード、筆談・音声、周囲の音などを場面に合わせて使えます。作成した緊急カードは端末内に保存し、ウィジェットから開けます。</p>
        </details>
      </section>

      <section aria-labelledby="about-operator">
        ${heading('about-operator', '運営者')}
        <p>Deaf Navi WebとiOSアプリ「Deaf Navi」は、<strong>TAMA</strong>が運営しています。Deaf Naviは、TAMAによる独立系ソフトウェア・AIスタジオ<a href="https://flamenut.com/">FlameNut</a>のプロジェクトです。</p>
        <p><a href="mailto:info@flamenut.com">info@flamenut.com</a></p>
        <p><a class="about-instagram" href="https://www.instagram.com/deafnavi/" target="_blank" rel="noopener noreferrer" aria-label="Instagram @deafnavi（新しいタブ）"><svg class="about-instagram__icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg><span class="about-instagram__text"><strong>Instagram</strong><span>@deafnavi</span></span><span aria-hidden="true">↗</span></a></p>
      </section>

      <section id="about-correction" tabindex="-1" aria-labelledby="about-correction-heading">
        ${heading('about-correction-heading', '訂正・お問い合わせ')}
        <p>誤訳や分類の誤り、古い情報にお気づきのときは、フォームかメールでお知らせください。確認できた内容に基づいて修正します。</p>
        <h3>訂正の際にお知らせいただきたいこと</h3>
        <ul>
          <li>該当するページのURL</li>
          <li>訂正が必要な箇所とその内容</li>
          <li>確認に使える公式情報のリンクなど</li>
        </ul>
        <div data-contact-form id="contact" tabindex="-1"><p><a href="/submit/?form=contact&amp;scope=site#contact">お問い合わせフォームを開く</a></p></div>
        <p>メールでのご連絡は <a href="mailto:info@flamenut.com?subject=Deaf%20Navi%20掲載情報の訂正">info@flamenut.com</a> へ。</p>
        <p>手話カフェの情報は、各掲載ページの「この情報の修正を知らせる」からもご連絡いただけます。</p>
      </section>

      <section aria-labelledby="about-privacy">
        ${heading('about-privacy', 'プライバシー')}
        <h3>アクセス解析で記録する情報</h3>
        <p>アクセス状況の分析と自動アクセスの識別のため、運営サーバーでは次の情報を非公開で記録します。</p>
        <ul>
          <li>URLのパス、日時、応答結果</li>
          <li>接続IP、User-Agent、ブラウザーの通信種別</li>
          <li>参照元のドメイン</li>
        </ul>
        <h3>アクセス解析で記録しない情報</h3>
        <p>Cookie、認証ヘッダー、フォームの入力内容、音声、URLの検索条件、参照元の検索語は記録しません。利用者数の計測にCookieや端末への識別子の保存は使いません。</p>
        <p>手話カフェへの情報提供やお問い合わせは、フォームに記載した目的と保存条件に従って別途受け付けます。</p>
        <details class="about-fold">
          <summary>利用者数の集計と記録の保管</summary>
          <p>日別の利用者数は、接続IPとブラウザー情報をサーバー内で日ごとにHMAC化し、重複を除いた推定値です。既知のbotや自動操作は通常の集計から除外します。</p>
          <p>管理者が閲覧するのは直近6か月の記録です。それ以前の分は月1回、上半期・下半期別に圧縮して非公開で保管します。</p>
        </details>
        <details class="about-fold">
          <summary>Cloudflareによるアクセス解析</summary>
          <p>サイトの利用状況と表示性能を把握するため、<a href="https://www.cloudflare.com/web-analytics/" target="_blank" rel="noopener noreferrer">Cloudflare Web Analytics</a> を利用しています。ページのURLパス、参照元、国・地域、デバイス、ブラウザ、OS、表示性能などを集計し、サイト改善に使用します。</p>
          <p>Cloudflareの公式仕様では、このアクセス解析はCookieやlocalStorageなどのクライアント側状態を使用せず、IPアドレスやUser-Agentによる個人の継続追跡・フィンガープリントを行いません。クエリ文字列も解析画面には記録されません。解析用スクリプトが通信できない場合も、Deaf Naviの表示・PWA・情報保障ツールはそのまま利用できます。</p>
        </details>
      </section>

      <section id="updates" tabindex="-1" aria-labelledby="about-updates">
        ${heading('about-updates', '更新履歴')}
        <article class="release-note">
          <header class="release-note__head">
            <time datetime="2026-12-16">2026年12月16日</time>
            <h3>スマートフォンでの検索と記事の表示を改善</h3>
          </header>
          <p>国内ニュースとWorldの絞り込み、イベントの日程表示、読みものの目次を見直しました。暮らしのガイドでは6つの場面から情報を探せます。</p>
        </article>
        <details class="about-fold">
          <summary>これまでの更新履歴</summary>
          <article class="release-note">
            <header class="release-note__head">
              <time datetime="2026-10-16">2026年10月16日</time>
              <h3>ニュースの掲載品質と使いやすさを改善</h3>
            </header>
            <p>World、イベント、ガイド、おとまど、関連ページの使いやすさを改善しました。</p>
          </article>
          <article class="release-note">
            <header class="release-note__head">
              <time datetime="2026-08-14">2026年8月14日</time>
              <h3>暮らしのガイドにCUP ORDERを追加</h3>
            </header>
            <ul>
              <li>カフェの注文内容を画面にまとめ、店員さんへ見せたり指さしたりして伝えられる注文支援ツールへの案内を追加</li>
              <li>非公式の試作ツールであること、入力内容と保存データが端末のブラウザ内で処理されることを明記</li>
            </ul>
          </article>
          <article class="release-note">
            <header class="release-note__head">
              <time datetime="2026-08-14">2026年8月14日</time>
              <h3>情報保障ツール「おとまど」を追加</h3>
            </header>
            <ul>
              <li>周囲の音を画面と振動で知らせる「おとセンサー」、リアルタイム字幕、筆談ボードを追加</li>
              <li>Deaf Navi Web の表示設計に合わせ、Aurora・ダーク・ライト・グリーンの4テーマに対応</li>
              <li>音検知は端末内処理を基本とし、字幕の音声処理方式は利用ブラウザにより異なることを画面内で案内</li>
            </ul>
          </article>
          <article class="release-note">
            <header class="release-note__head">
              <time datetime="2026-08-13">2026年8月13日</time>
              <h3>Deaf Navi Web 2.0 公開</h3>
            </header>
            <ul>
              <li>トップページを再設計。緊急通報・防災・制度への近道と「注目（公式・専門の新着）」を追加</li>
              <li>期間・地域での絞り込みを追加し、検索を高速化。ページ容量を約5分の1に軽量化</li>
              <li>ダーク表示・文字サイズ切替・ホーム画面への追加（PWA）・オフライン閲覧に対応</li>
              <li>過去アーカイブを月別ページに分割し、スマートフォンでも快適に閲覧可能に</li>
            </ul>
          </article>
          <article class="release-note">
            <header class="release-note__head">
              <time datetime="2026-08-05">2026年8月5日</time>
              <h3>暮らしのガイドと公式イベント情報を追加</h3>
            </header>
            <ul>
              <li>110番アプリ、NET118、補聴器の医療費控除、就業・生活支援センターなど、公式情報16項目をまとめた「暮らしのガイド」を追加</li>
              <li>北海道・札幌・兵庫・鹿児島・沖縄の公式フィードを追加し、地域の講座・上映会・公演・相談会などを発見しやすく改善</li>
              <li>ニュース検索、情報源区分、取得再試行、前回記事の短期補完、180日以内の鮮度判定を維持しながらWeb版とアプリ版の内容を同期</li>
            </ul>
          </article>
        </details>
      </section>
      <nav class="about-end" aria-label="ページ末尾のリンク">
        <a href="${indexHref}">トップページに戻る</a>
        <a href="${SITE_URL}${files.sitemapHtml}">サイトマップ</a>
      </nav>
    </div>
  </main>

${renderFooter({
    year: new Date().getFullYear(),
    updateScheduleAt: generatedAt,
  })}

  <script src="./ui-controls.js" defer></script>
</body>
</html>
`;
}
