import { SITE_URL } from '../../config/site.mjs';
import { renderHead, renderSkipLink, renderGlobalHeader, renderFooter } from './partials.mjs';
import { methods, scenes, conditions } from '../assets/event-notice-text.js';

const nav = { newsHref: '/', worldHref: '/deaf-navi-world-jp.html', eventsHref: '/events.html', guideHref: '/guide.html', connectHref: '/connect/sign-cafe/', toolHref: '/otomado/', aboutHref: '/about.html' };

function deadlineFields(id, general) {
  const title = general ? '一般の参加申込' : '配慮希望者からの連絡';
  return `<fieldset class="notice-deadline" id="${id}">
    <legend>${title}</legend>
    <label>${general ? '申込締切' : '配慮の連絡期限'}<select data-mode>
      <option value="">記載しない</option><option value="date">期日を指定</option>
      <option value="undecided">期日は未定</option>
      <option value="none">${general ? '事前申込は不要' : '期限の指定なし'}</option></select></label>
    <div class="notice-pair" data-dates hidden><label>日付<input type="date" data-date></label>
      <label>時刻（任意）<input type="time" data-time></label></div>
    <label>${general ? '申込方法（任意）' : '配慮の連絡先・連絡方法'}<input type="text" data-contact placeholder="${general ? '例：公式サイトの申込フォーム' : '例：問い合わせフォームのURL、メール'}"></label>
  </fieldset>`;
}

export function renderEventNoticePage() {
  const title = 'イベントの案内文を作る';
  const description = '手話通訳・字幕・要約筆記を利用できる場面と、参加申込・配慮の連絡期限を分けて書ける主催者向けツールです。';
  const canonical = new URL('tools/event-notice/', SITE_URL).href;
  return `<!doctype html><html lang="ja"><head>${renderHead({ title: title + ' | Deaf Navi', description, canonical, ogUrl: canonical, basePath: '/', extraHead: '<link rel="stylesheet" href="./notice.css">' })}</head><body>
    ${renderSkipLink()}${renderGlobalHeader({ current: 'events', homeHref: '/', nav })}
    <main class="notice-main" id="main">
      <nav class="site-breadcrumb" aria-label="パンくず"><a href="/">ホーム</a> / <a href="/events.html">イベント</a></nav>
      <header class="notice-intro"><h1>${title}</h1><p>${description}</p></header>
      <noscript><p>案内文の作成にはJavaScriptを有効にしてください。</p></noscript>
      <div class="notice-workspace" id="notice-app" hidden>
        <div class="notice-editor">
          <a class="notice-shortcut" href="#notice-preview">作成した案内文へ ↓</a>
          <section class="notice-section" aria-labelledby="notice-basics"><h2 id="notice-basics">イベント情報</h2>
            <label>イベント名（任意）<input id="notice-title" type="text" placeholder="例：展覧会のギャラリートーク"></label>
            <details class="notice-extra"><summary>開催日時・会場も記載する</summary>
              <div class="notice-pair"><label>開催日<input id="notice-date" type="date"></label><label>開始時刻<input id="notice-time" type="time"></label></div>
              <label>会場<input id="notice-venue" type="text"></label>
            </details>
          </section>
          <section class="notice-section" aria-labelledby="notice-support"><h2 id="notice-support">情報保障と利用できる場面</h2>
            <p>案内に載せる支援を選んでください。同じ支援でも、場面によって条件が違うときは分けて追加できます。</p>
            <div class="notice-methods">${methods.map(method => `<button type="button" data-add="${method}" aria-label="${method}を追加">＋ ${method}</button>`).join('')}</div>
            <div id="notice-rows"></div>
          </section>
          <section class="notice-section" aria-labelledby="notice-deadlines"><h2 id="notice-deadlines">申込と配慮の連絡</h2>
            ${deadlineFields('general', true)}${deadlineFields('accommodation', false)}
          </section>
          <a class="notice-jump" href="#notice-preview">作成した案内文へ ↓</a>
        </div>
        <section class="notice-preview" id="notice-preview" aria-labelledby="notice-output-title">
          <h2 id="notice-output-title"><label for="notice-output">作成した案内文</label></h2>
          <p>入力内容を反映します。コピーして、メールやSNSなどの告知に使えます。</p>
          <textarea id="notice-output" rows="12" readonly aria-describedby="notice-issues" placeholder="ここに案内文が表示されます。"></textarea>
          <div role="status" aria-atomic="true"><ul id="notice-issues" hidden></ul></div>
          <button class="notice-copy" type="button" id="notice-copy">案内文をコピー</button>
          <p id="notice-feedback" role="status" aria-atomic="true"></p>
          <small>入力内容はこの端末のブラウザー内で処理されます。</small>
        </section>
      </div>
      <template id="notice-row"><fieldset class="notice-row"><legend></legend>
        <label>対応状況<select data-condition><option value="">選んでください</option>${Object.entries(conditions).map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>
        <fieldset class="notice-scenes"><legend>該当する場面（複数選択可）</legend><div>${scenes.map(scene => `<label><input type="checkbox" value="${scene}">${scene}</label>`).join('')}</div></fieldset>
        <label>その他の場面（任意）<input type="text" data-custom placeholder="例：終演後のトーク"></label>
        <button type="button" data-remove>この条件を削除</button>
      </fieldset></template>
    </main>
    ${renderFooter({ year: new Date().getFullYear(), links: [{ href: '/events.html', label: 'イベント一覧' }, { href: '/about.html', label: 'Deaf Naviについて' }] })}
    <script src="/ui-controls.js" defer></script><script type="module" src="./notice.js"></script></body></html>`;
}
