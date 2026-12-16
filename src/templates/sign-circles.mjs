import { SITE_URL } from '../../config/site.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { districts, districtOf } from '../sign-circle-districts.mjs';
import { pageSize, renderSlot, sortByStart } from '../assets/sign-circles.js';
import { loadSlots, blocks, circleRoot, circleAreas, mapPaths, mapLeaders } from '../sign-circles.mjs';
import { renderHead, renderGlobalHeader, renderSkipLink, renderFooter, jsonLdScript } from './partials.mjs';

const contact = '/submit/?form=contact&amp;scope=site#contact';
const symbols = {
  bookmark:'M6 3h12v18l-6-4-6 4z',
  calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M8 3v4m8-4v4M8 14h.1m4 0h.1m4 0h.1M8 17h.1m4 0h.1',
  reset:'M3 5v6h6M3.5 11a8.5 8.5 0 1 1 2 7',
  check:'M4 12.5 9.5 18 20 6',
  flag:'M4 21 2 4c6-3 11 3 18-1l2 11c-7 4-12-2-19 1',
  am:'M2 17h20M5 20h14M6 17a6 6 0 0 1 12 0M12 3v4M3 8l2 2M21 8l-2 2M12 3 10 5m2-2 2 2',
  pm:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 19l-1.5-1.5M19 5l-1.5 1.5M5 19l1.5-1.5',
  night:'M20 14.8A9 9 0 0 1 9.2 4 9 9 0 1 0 20 14.8ZM17 3v6m-3-3h6',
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
    <summary>${icon('map')}<span>地図<span class="sc-mobile">・地域</span>から探す</span>${icon('down')}</summary>
    <div class="sc-atlas">
      <svg viewBox="-60 -90 2160 2180" aria-hidden="true" focusable="false" class="sc-japan">
        ${blocks.map(b=>`<g data-shape="${b.id}">${b.prefs.map(p=>`<path data-area="${p}" d="${mapPaths[p]}"><title>${p}</title></path>`).join('')}</g>`).join('')}
        <path class="sc-lines" d="${mapLeaders}"/>
      </svg>
      ${blocks.map(b=>`<button type="button" data-block="${b.id}" style="left:${(b.x+60)/21.6}%;top:${(b.y+90)/21.8}%" aria-pressed="false" aria-label="${b.label}${rows.some(s=>s.block===b.id)?'':'（掲載準備中）'}">${b.label}</button>`).join('')}
    </div>
    <p class="sc-hint">地域名でブロックを、地図の色の部分で都道府県を選べます。</p>
  </details>`;
}

function regions(rows) {
  return `<div class="sc-place">
    <div class="sc-area-head"><h2 id="sc-area-title" tabindex="-1">${icon("pin")}<span>地域から探す</span></h2>
      <button type="button" hidden id="sc-all">全国へ</button>
    </div>
    <div class="sc-blocks" id="sc-blocks" role="group" aria-label="地域を選ぶ">
      ${blocks.map((b,i)=>`<button type="button" data-choose="${b.id}">
        <span class="sc-scene sc-motif" aria-hidden="true" data-scene="${i}"></span>
        <span>${b.label}<small>${rows.filter(s=>s.block===b.id).length}件</small></span>
      </button>`).join('')}
    </div>
    <div id="sc-prefs" class="sc-prefs" role="group" aria-label="都道府県で絞り込む">
      ${blocks.map(b=>b.prefs.map(p=>{
        const n=count(rows,p);
        return `<button type="button" data-pref="${p}" data-owner="${b.id}" aria-pressed="false">${p==='北海道'?'北海道全域':p}<small>${n?`${n}件`:'準備中'}</small></button>`;
      }).join('')).join('')}
    </div>
    <div id="sc-districts" hidden role="group" aria-label="エリアで絞り込む">
      <p>東京都のエリア</p>
      ${districts.map(({id,pref,label,examples})=>`<button type="button" data-district="${id}" data-parent="${pref}" aria-pressed="false" hidden>
        <span>${label}<small>${rows.filter(s=>s.district===id).length}件</small></span>
        <small>${examples}</small>
      </button>`).join('')}
    </div>
    <div class="sc-area-actions">
      <button class="sc-clear-pref" hidden type="button"></button>
      <button type="button" id="sc-remember" hidden>${icon('bookmark')}<span></span></button>
      <button type="button" id="sc-home" hidden></button>
    </div>
    <p class="sc-hint" role="status" id="sc-area-message"></p>
  </div>`;
}

function districtOptions(pref) {
  return districts.filter(d=>d.pref===pref).map(({id,label})=>{
    const name = pref==='北海道'?'北海道・'+label:'東京'+label;
    return `<option value="${id}" aria-label="${name}">${label}</option>`;
  }).join('');
}

function filters(rows) {
  const days = ['すべて', ...'月火水木金土日'];
  return `<form id="sc-filters" class="sc-width" hidden role="search" aria-label="活動条件で絞り込む">
    <div class="sc-fields" id="sc-conditions" tabindex="-1">
      <div class="sc-field sc-search">${icon('search')}<input type="search" name="q" maxlength="100" aria-label="市区町村・サークル名・会場" placeholder="サークル名・地域・会場名で検索…" autocomplete="off"></div>
      <div class="sc-field sc-region">
        ${icon('pin')}<select id="sc-region" name="region" aria-label="地域・都道府県">
          <option value="">全国</option>
          ${blocks.map(b=>`<optgroup label="${b.label}">
            <option value="${b.id}">${b.label}全域</option>
            ${b.prefs.filter(p=>count(rows,p)).map(p=>{
              const option = p==='北海道' ? '' : `<option value="${p}">${p}</option>`;
              return option+districtOptions(p);
            }).join('')}
          </optgroup>`).join('')}
        </select>${icon('down')}
      </div>
      <div class="sc-field sc-time">
        ${icon('clock')}<select name="time" aria-label="開始時間帯"><option value="" data-short="全時間帯">すべての時間帯</option><option value="am" data-short="午前 12時前">午前（12時前）</option><option value="pm" data-short="午後 12時〜">午後（12〜17時前）</option><option value="night" data-short="夜 17時〜">夜（17時以降）</option></select>${icon('down')}
      </div>
    </div>
    <div class="sc-schedule">
      <span id="sc-day-label">${icon('calendar')}曜日</span>
      <div role="radiogroup" aria-labelledby="sc-day-label" class="sc-days">
        ${days.map((d,i)=>`<label data-day="${i || ''}">
          <input type="radio" name="day" value="${i || ''}"${i?'':' checked'}>
          <span>${icon('check')}<b>${d}</b><small></small></span>
        </label>`).join('')}
      </div>
      <button id="sc-reset" type="button">${icon('reset')}条件をクリア</button>
    </div>
    <p class="sc-hint" id="sc-message" role="status"></p>
  </form>`;
}

function timeOfDay(s) {
  return s.start ? (s.start<'12:00'?'am':s.start<'17:00'?'pm':'night') :
    (/午前/.test(s.when)?'am':/午後/.test(s.when)?'pm':/夜/.test(s.when)?'night':'');
}

// Retain a usable, grouped directory when scripting is disabled.
function fallback(rows) {
  return blocks.flatMap(b=>b.prefs).map(p=>{
    const entries=rows.filter(s=>s.pref===p);
    if (!entries.length) return '';
    return `<details><summary>${p}　${entries.length}件</summary><ul>${entries.map(s=>`<li data-slot="${s.id}" data-time="${s.time}"><b>${e([s.city,s.name].filter(Boolean).join(' '))}</b>　${e([s.venue,s.when,[s.start,s.end].filter(Boolean).join('〜'),s.note].filter(Boolean).join(' '))}<br><a href="${e(s.url)}" rel="noreferrer">${e(s.source)}</a>　参照日 ${date(s.checked)}${s.asOf?'　資料の時点 '+e(s.asOf):''}</li>`).join('')}</ul></details>`;
  }).join('');
}

function areaIndex(areas, current) {
  const groups=blocks.map(b=>{
    const links=areas.filter(a=>a.block===b.id).map(a=>
      `<a href="${a.href}" data-directory="${a.pref}"${current===a.href?' aria-current="page"':''}>${a.pref}</a>`);
    return links.length ? `<div><h3>${b.label}</h3><div>${links.join('')}</div></div>` : '';
  });
  return `<nav id="sc-index" class="sc-width" aria-label="都道府県別の手話サークル">
    <h2>都道府県別の手話サークル</h2>
    ${groups.join('\n    ')}
  </nav>`;
}

function areaPagination({pages,pref}, index) {
  if (pages.length===1) return '';
  return `<nav id="sc-area-pages" aria-label="${pref}の一覧ページ">
${index ? `    <a href="${pages[index-1]}#sc-results" rel="prev">前へ</a>` : ''}
    <span>${index+1} / ${pages.length} ページ</span>
${index+1<pages.length ? `    <a href="${pages[index+1]}#sc-results" rel="next">次へ</a>` : ''}
  </nav>`;
}

function regionalDescription(pref,visible,index,total) {
  const cities=[...new Set(visible.map(s=>s.city).filter(Boolean))].slice(0,3);
  const location=cities.length ? `${pref}の${cities.join('・')}${cities.length===3?'など':''}` : pref;
  const range=total>pageSize ? `（全${total}件のうち${index*pageSize+1}〜${index*pageSize+visible.length}件目）` : '';
  const details=[visible.some(s=>s.days.length||s.when)&&'活動日',visible.some(s=>s.start)&&'時間帯',visible.some(s=>s.venue)&&'会場'].filter(Boolean);
  const info=details.length ? `公開資料で確認できた${details.join('・')}を、参照元と参照日付きで紹介します。` :
    '団体名と参照元、参照日を掲載しています。日程や会場は主催者にご確認ください。';
  return `${location}で活動する手話サークルの一覧${range}。${info}`;
}

function structuredData({url,name,description,image,area,index,visible,areas}) {
  const root=new URL(circleRoot,SITE_URL).href;
  const crumbs=[['ホーム',SITE_URL],['手話サークル',root]];
  if (area) crumbs.push([area.pref,new URL(area.href,SITE_URL).href]);
  if (index) crumbs.push([`${index+1}ページ目`,url]);
  const items=area ? visible.map(s=>({name:[s.city,s.name,s.when,s.start].filter(Boolean).join(' ')})) :
    areas.map(a=>({name:a.pref+'の手話サークル',url:new URL(a.href,SITE_URL).href}));
  return jsonLdScript({
    '@context':'https://schema.org','@type':'CollectionPage','@id':url+'#webpage',url,name,description,image,
    inLanguage:'ja-JP', isPartOf:{'@id':area ? root+'#webpage' : SITE_URL+'#website'},
    spatialCoverage:{'@type':area?'AdministrativeArea':'Country',name:area?.pref||'日本'},
    breadcrumb:{'@type':'BreadcrumbList',itemListElement:crumbs.map(([name,item],i)=>({
      '@type':'ListItem',position:i+1,name,item,
    }))},
    mainEntity:{'@type':'ItemList',name:area?'掲載中の活動':'都道府県別の手話サークル',
      numberOfItems:items.length,itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,...item}))},
  });
}

export function renderSignCircles(rows=loadSlots(), areas=circleAreas(rows), area=null, index=0) {
  const path=area ? area.pages[index] : circleRoot;
  const url=new URL(path,SITE_URL).href;
  const published=areas.length===47 ? '全国47都道府県' : blocks.filter(b=>areas.some(a=>a.block===b.id)).map(b=>b.label).join('・');
  const directory=rows.map(s=>({...s,district:districtOf(s.pref,s.city),time:timeOfDay(s),motif:blocks.findIndex(b=>b.id===s.block)}));
  const entries=area ? directory.filter(s=>s.pref===area.pref) : directory;
  const visible=area ? sortByStart(entries).slice(index*pageSize,(index+1)*pageSize) : [];
  const name=(area ? area.pref : '全国')+'の手話サークル一覧'+(index ? `（${index+1}ページ目）` : '');
  const title=area ? name+' | Deaf Navi' : name+'｜地域・曜日・時間帯から探す | Deaf Navi';
  const image=new URL(area ? 'circle-'+area.block+'.webp' : 'sign-circle.webp',SITE_URL).href;
  const description=area ? regionalDescription(area.pref,visible,index,entries.length) :
    `${published}の手話サークルを地図や市区町村、曜日、時間帯から探せます。活動日や会場のほか、自治体や団体の公開資料へのリンクと参照日も確認できます。`;
  return `<!doctype html>
<html lang="ja">
<head>
${renderHead({
  title,description,canonical:url,ogUrl:url,basePath:'/',
  ogWidth:1280,ogHeight:427,ogImage:image,ogImageAlt:'手話で会話する人たちのイラスト',
  extraHead:'\n  <link rel="stylesheet" href="/sign-circles.css?v=20261216area">',
  jsonLd:structuredData({url,name,description,image,area,index,visible,areas}),
})}
</head>
<body>
${renderSkipLink()}
${renderGlobalHeader({current:'circles',homeHref:'/',nav:{newsHref:'/',worldHref:'/deaf-navi-world-jp.html',connectHref:'/connect/sign-cafe/',guideHref:'/guide.html',toolHref:'/otomado/',aboutHref:'/about.html'}})}
<main class="sc" id="main"${area ? ` data-prefecture="${area.pref}" data-page="${index+1}"` : ''}>
  <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute"><defs>${Object.entries(symbols).map(([k,d])=>`<symbol id="sc-icon-${k}" viewBox="0 0 24 24"><path d="${d}"/></symbol>`).join('')}</defs></svg>
  <div class="sc-hero">
    <div class="sc-width">
      <div class="sc-welcome">
        ${area ? `<h1><span>${area.pref}</span>の<br><em>手話サークル</em></h1>
        <p class="sc-crumb"><a href="${circleRoot}">全国の一覧</a> › ${index ? `<a href="${area.href}" id="sc-caption">${area.pref}</a> › <span>${index+1}ページ目</span>` : `<span id="sc-caption">${area.pref}</span>`}</p>` :
        `<h1><span>手話</span>でつながる、<br><em>地域の輪。</em>
          <span class="sc-subject"><span id="sc-caption">${published}</span>の<span>手話サークル</span><span class="sc-find">を探そう。</span></span>
        </h1>`}
        <a href="#sc-about">掲載・お問い合わせ</a>
      </div>
      <img id="sc-landscape" alt="" width="1280" height="427" src="/circle-${area?.block||'kanto'}.webp" fetchpriority="high">
    </div>
  </div>
  ${filters(rows)}
  <div class="sc-width sc-columns">
    <aside id="sc-areas" hidden aria-label="地域の選択">${map(rows)}${regions(directory)}</aside>
    <div class="sc-main">
      <div class="sc-head" id="sc-results" tabindex="-1">
        <h2 aria-live="polite" aria-atomic="true">${icon("flag")}<span id="sc-location">${area?.pref||'掲載中'}</span> <span id="sc-number">${entries.length}件</span></h2>
        <div class="sc-actions">
          <div id="sc-order" role="radiogroup" aria-label="開始時刻の並び順" hidden>
            <span>開始時刻</span>
            <div class="sc-order-options">
              <label><input type="radio" name="sort" form="sc-filters" value="asc" checked><span>${icon('am')}早い順</span></label>
              <label><input type="radio" name="sort" form="sc-filters" value="desc"><span>${icon('night')}遅い順</span></label>
            </div>
          </div>
          <button type="button" id="sc-saved" aria-pressed="false" hidden>${icon("heart")}お気に入り <span id="sc-saved-count">0</span></button>
        </div>
      </div>
      <p class="sc-advice">同じ団体も日時・会場別に掲載しています。見学の前に、主催者へ日程と参加条件をご確認ください。</p>
${area ? '' : `      <noscript><p>都道府県を開くと掲載一覧を確認できます。絞り込みと並べ替えにはJavaScriptが必要です。</p>${fallback(sortByStart(entries))}</noscript>`}
      <script id="sc-directory" type="application/json">${JSON.stringify(entries).replaceAll('<','\\u003c')}</script>
      <ul id="sc-list">${visible.map(s=>renderSlot(s,false,false)).join('\n')}</ul>
${area ? areaPagination(area,index) : ''}
      <div id="sc-empty" hidden><h3></h3><p></p>${contactLink}</div>
      <nav id="sc-pages" aria-label="活動一覧のページ" hidden>
        <button type="button" id="sc-prev">前へ</button><span></span><button type="button" id="sc-next">次へ</button>
      </nav>
      <a class="sc-back" href="#main">ページの先頭へ ↑</a>
    </div>
  </div>
  ${areaIndex(areas,path)}
  <section class="sc-width" id="sc-about">
    <h2>掲載について・お問い合わせ</h2>
    <p>Deaf Naviの運営者が個人で作成した非公式の案内です。自治体や関係団体、各サークルの公式サイトではありません。運営者が活動を主催したり、参加を仲介したりするものではありません。</p>
    <p>団体や自治体などの公開情報をもとにまとめています。各項目の「参照日」は資料を閲覧した日です。活動の継続や会員募集を確認した日とは限りません。掲載のない地域や団体もあります。休止・変更の可能性があるため、最新の情報は参照元へ。会場名のリンクはGoogle マップでの検索結果です。</p>
    <h3>掲載に不都合がある方、情報をお持ちの方へ</h3>
    <p>${contactLink}はDeaf Navi運営者まで。地域、サークル名、ご希望の対応と、あれば公開された案内のURLをお知らせください。第三者の個人情報は記入しないでください。</p>
    <p class="sc-hint">北海道と東京都では、道内・都内のエリアまで絞り込めます。「この地域を保存」で、次回から最初に開く地域を1つ選べます。地域指定のリンクを開くときはリンク先を優先します。保存した地域とお気に入りはこのブラウザー内だけに記録されます。</p>
  </section>
</main>
${renderFooter()}
<script src="/ui-controls.js?v=20261216shared" defer></script>
<script type="module" src="/sign-circles.js?v=20261216area"></script>
</body>
</html>
`;
}
