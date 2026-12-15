import { SITE_URL } from '../../config/site.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { loadSlots, blocks, mapPaths } from '../sign-circles.mjs';
import { renderHead, renderGlobalHeader, renderSkipLink, renderFooter, jsonLdScript } from './partials.mjs';

const contact = '/submit/?form=contact&amp;scope=site#contact';
const symbols = {
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  heart:'M20 5c-2.4-2.6-6.5-1.7-8 1C10.5 3.3 6.4 2.4 4 5c-5 5.5 1 11 8 16 7-5 13-10.5 8-16Z',
  link:'M9 5H4v15h15v-5M10 14 21 3M13 3h8v8',
  down:'M5 9l7 7 7-7',
};
const icon = key => `<svg class="sc-icon" aria-hidden="true" width="20" height="20"><use href="#sc-icon-${key}"/></svg>`;
const date = value => `<time datetime="${value}">${value.replace(/-(\d+)-(\d+)/,(_,m,d)=>`年${+m}月${+d}日`)}</time>`;
const contactLink = `<a href="${contact}">修正・追加・削除のご連絡</a>`;
const count = (rows,pref) => rows.filter(s=>s.pref===pref).length;

function map(rows) {
  return `<details class="sc-map" id="sc-map">
    <summary>${icon('map')}地図から探す${icon('down')}</summary>
    <div class="sc-atlas">
      <svg viewBox="-60 -90 2160 2180" aria-hidden="true" focusable="false" class="sc-japan">
        ${blocks.map(b=>`<g data-shape="${b.id}">${b.prefs.map(p=>`<path data-area="${p}" d="${mapPaths[p]}"><title>${p}</title></path>`).join('')}</g>`).join('')}
        <path class="sc-lines" d="M278 820V1490M480 1260V1430M843 1240V1460M1000 940L1200 1220M1300 1640L1160 1480M1650 1265H1540M630 1800V1660"/>
      </svg>
      ${blocks.map(b=>`<button type="button" data-block="${b.id}" style="left:${(b.x+60)/21.6}%;top:${(b.y+90)/21.8}%" aria-pressed="false" aria-label="${b.label}${rows.some(s=>s.block===b.id)?'':'（掲載準備中）'}">${b.label}</button>`).join('')}
    </div>
    <p class="sc-hint">地域名でブロックを、地図の色の部分で都道府県を選べます。</p>
  </details>`;
}

function regions(rows) {
  return `<div class="sc-place">
    <label for="sc-region">${icon('pin')}地域から探す</label>
    <select id="sc-region" name="region">
      <option value="">全国</option>
      ${blocks.map(b=>`<option value="${b.id}">${b.label}${rows.some(s=>s.block===b.id)?'':'（掲載準備中）'}</option>`).join('')}
    </select>
    <div class="sc-prefs" role="group" aria-label="都道府県で絞り込む">
      ${blocks.map(b=>b.prefs.map(p=>{
        const n=count(rows,p);
        return `<button type="button" data-pref="${p}" data-owner="${b.id}" aria-pressed="false">${p}<small>${n?`${n}件`:'準備中'}</small></button>`;
      }).join('')).join('')}
    </div>
    <button class="sc-clear-pref" hidden type="button">都道府県の選択を解除</button>
  </div>`;
}

function slot(s) {
  const time = s.start ? s.start+'〜'+(s.end || '') : (s.end?'〜'+s.end:'');
  const older = /^(?:201\d|202[0-4])年/.test(s.asOf||'');
  const kind = s.start ? (s.start<'12:00'?'am':s.start<'17:00'?'pm':'night') :
    (/午前/.test(s.when)?'am':/午後/.test(s.when)?'pm':/夜/.test(s.when)?'night':'');
  // A multi-venue meeting is not a single map destination.
  const venue = s.venue && !/(?:／|または|ほか|など|ほぼ|他|各所|未定|オンライン|要確認|異な|不定|市内$|・.*館)/.test(s.venue) ?
    `<a class="sc-route" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(s.pref+(s.city||'')+' '+s.venue.replace(/^主に/,'') )}" rel="noreferrer">${e(s.venue)}${icon('link')}</a>` : e(s.venue||'会場は要確認');
  return `<li data-slot="${s.id}" data-prefecture="${s.pref}" data-region="${s.block}" data-days="${s.days.join(',')}" data-time="${kind}">
    <article>
      <div class="sc-name"><p><b>${s.pref}</b>${e(s.city||'')}</p><h3>${e(s.name)}</h3></div>
      <div class="sc-activity">
        <p>${icon('clock')}<span>${e(s.when||'日程は要確認')}${time?` <strong>${time}</strong>`:''}</span></p>
        <p>${icon('pin')}<span>${venue}</span></p>
      </div>
      <button class="sc-save" hidden type="button" aria-label="${e(s.name)} ${e(s.when||'')} ${time}をお気に入りに登録" aria-pressed="false">${icon('heart')}</button>
${older?`      <p class="sc-note sc-old">${e(s.asOf)}の資料です。現在の活動状況は主催者にご確認ください。</p>`:''}
${s.note?`      <p class="sc-note">${e(s.note)}</p>`:''}
      <details class="sc-ref"><summary>参照元・参照日${icon('down')}</summary>
        <p><a href="${e(s.url)}" rel="noreferrer">${e(s.source)}${icon('link')}</a></p>
        <p>参照日 ${date(s.checked)}${s.asOf?`　資料の時点　${e(s.asOf)}`:''}</p>
        ${contactLink}
      </details>
    </article>
  </li>`;
}

export function renderSignCircles(rows=loadSlots()) {
  const url = new URL('connect/sign-circle/',SITE_URL).href;
  const areas=blocks.filter(b=>rows.some(s=>s.block===b.id));
  const published=areas.map(b=>b.label).join('・');
  const description=`手話サークルの活動場所や曜日、時間帯を地図や地域から探せます。${published}の活動情報を、参照元と参照日付きで掲載しています。`;
  return `<!doctype html>
<html lang="ja">
<head>
${renderHead({
  title:'手話サークルを探す | Deaf Navi',description,canonical:url,ogUrl:url,basePath:'/',
  ogWidth:1280,ogHeight:427,ogImage:new URL('sign-circle.webp',SITE_URL).href,ogImageAlt:'手話で会話する人たちのイラスト',
  extraHead:'\n  <link rel="stylesheet" href="/sign-circles.css?v=20261215">',
  jsonLd:jsonLdScript({'@context':'https://schema.org','@type':'CollectionPage',name:'手話サークルを探す',url,description}),
})}
</head>
<body>
${renderSkipLink()}
${renderGlobalHeader({current:'circles',homeHref:'/',nav:{newsHref:'/',worldHref:'/deaf-navi-world-jp.html',connectHref:'/connect/sign-cafe/',guideHref:'/guide.html',toolHref:'/otomado/',aboutHref:'/about.html'}})}
<main class="sc" id="main">
  <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${Object.entries(symbols).map(([k,d])=>`<symbol id="sc-icon-${k}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('')}</defs></svg>
  <div class="sc-hero">
    <div class="sc-width">
      <div><h1>手話サークル<wbr>を探す</h1>
        <p>地域や曜日から、手話で交流できる場を探せます。</p>
        <p class="sc-coverage">${published}の情報を掲載中　<a href="#sc-about">掲載・ご連絡</a></p>
      </div>
      <img alt="" width="1280" height="427" src="/sign-circle.webp" fetchpriority="high">
    </div>
  </div>
  <div class="sc-width sc-columns">
    <aside id="sc-areas" hidden aria-label="地域の選択">${map(rows)}${regions(rows)}</aside>
    <div class="sc-main">
      <form id="sc-filters" hidden role="search" aria-label="活動条件で絞り込む">
        <div class="sc-search">${icon('search')}<input type="search" name="q" maxlength="100" aria-label="市区町村・サークル名・会場" placeholder="市区町村・サークル名・会場" autocomplete="off"></div>
        <div class="sc-schedule">
          <div role="group" aria-label="活動曜日" class="sc-days">${Array.from('月火水木金土日',(d,i)=>`<button data-day="${i+1}" type="button" aria-label="${d}曜日" aria-pressed="false">${d}</button>`).join('')}</div>
          <select name="time" aria-label="開始時間帯"><option value="">全時間帯</option><option value="am">午前（12時前）</option><option value="pm">午後（12〜17時前）</option><option value="night">夜（17時以降）</option></select>
          <button type="button" id="sc-saved" aria-pressed="false">${icon('heart')}お気に入り</button>
        </div>
        <p class="sc-hint" id="sc-message" role="status"></p>
      </form>
      <div class="sc-head" id="sc-results" tabindex="-1">
        <h2 aria-live="polite" aria-atomic="true"><span id="sc-location">掲載中</span> <span id="sc-number">${rows.length}件</span></h2>
        <button type="button" id="sc-reset" hidden>条件をクリア</button>
      </div>
      <p class="sc-advice">同じ団体も日時・会場別に掲載しています。見学の前に、主催者へ日程と参加条件をご確認ください。</p>
      <noscript>全件を表示しています。絞り込みにはJavaScriptが必要です。</noscript>
      <ul id="sc-list">${rows.map(slot).join('\n')}</ul>
      <div id="sc-empty" hidden><h3></h3><p></p>${contactLink}</div>
      <nav id="sc-pages" aria-label="活動一覧のページ" hidden>
        <button type="button" id="sc-prev">前へ</button><span></span><button type="button" id="sc-next">次へ</button>
      </nav>
      <a class="sc-back" href="#main">検索条件に戻る ↑</a>
    </div>
  </div>
  <section class="sc-width" id="sc-about">
    <h2>掲載について・お問い合わせ</h2>
    <p>Deaf Naviの運営者が個人で作成した非公式の案内です。自治体や関係団体、各サークルの公式サイトではありません。運営者が活動を主催したり、参加を仲介したりするものではありません。</p>
    <p>団体や自治体などの公開情報をもとにまとめています。各項目の「参照日」は資料を閲覧した日です。活動の継続や会員募集を確認した日とは限りません。掲載のない地域や団体もあります。休止・変更の可能性があるため、最新の情報は参照元へ。会場名のリンクはGoogle マップでの検索結果です。</p>
    <h3>掲載に不都合がある方、情報をお持ちの方へ</h3>
    <p>${contactLink}はDeaf Navi運営者まで。地域、サークル名、ご希望の対応と、あれば公開された案内のURLをお知らせください。第三者の個人情報は記入しないでください。</p>
    <p class="sc-hint">お気に入りはこのブラウザー内だけに保存されます。地図は地域選択用の略図です。<a href="https://github.com/lalamalink/japan-map-svg" rel="noreferrer">地図原図 lalamalink（CC0）</a></p>
  </section>
</main>
${renderFooter({year:new Date().getFullYear(),links:[{href:'/connect/sign-cafe/',label:'手話カフェ'},{href:'/about.html',label:'サイトについて'},{href:'/sitemap.html',label:'サイトマップ'}]})}
<script src="/ui-controls.js" defer></script>
<script src="/sign-circles.js?v=20261215" defer></script>
</body>
</html>
`;
}
