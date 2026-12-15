import {eventDeadlines,deadlineLabel} from '../event-deadline.js';
import { SITE_URL } from '../../config/site.mjs';
import { EVENT_KINDS, EVENT_RECHECK_MS, EVENT_COMMUNICATION } from '../../config/events.mjs';
import { eventPeriod, validEvent, eventDateLabel, eventSearchText, providedEventPoster } from '../lib/events.mjs';
import { eventDetailPath } from './event-detail.mjs';
import { WEB_PREFECTURES as PREFECTURES, REGION_UI } from '../../config/regions.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { renderHead, renderGlobalHeader, renderSkipLink, renderFooter } from './partials.mjs';
import { renderNewsThumbnail } from './thumbnail.mjs';
import { shareControl, eventShare } from '../content-share.js';
import { renderEventSource } from './event-source.mjs';

const calendarArt = `<svg class="event-art" viewBox="0 0 254 135" width="254" height="135" aria-hidden="true" fill="none" stroke="#1a4650" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M29 115C-9 90 20 41 54 53 56 12 119-4 140 37c62-42 85 8 69 37 30-3 39 28 14 41z" fill="#a8e2d7" stroke="none"/>
  <path d="M12 118h13m7 0h192m8 0h9" stroke="#31806f"/>
  <path d="m156 38 27 80H83l-2-80z" fill="#53b6a9"/>
  <path d="m59 29-16 89h103l14-89z" fill="#fffcf2"/>
  <path d="M59 29h101l-4 24H55z" fill="#ff965e"/>
  <path d="m82 19-3 19m31-19-3 19m31-19-3 19" stroke-width="6"/>
  <path d="M72 68h7m14 0h7m14 0h7M69 84h7m14 0h7m14 0h7m14 0h4m-70 16h7m14 0h7m14 0h7" stroke="#498e86" stroke-width="6"/>
  <path d="m107 84 8 7 15-19" stroke="#ed6c48" stroke-width="6"/>
  <path d="M184 109c-6-13-29-32-29-54a29 29 0 1 1 58 0c0 22-23 41-29 54z" fill="#ff845a"/>
  <circle cx="184" cy="55" r="11" fill="#fff9e9"/>
  <path d="m32 43 4 12 12 5-12 4-4 12-4-12-11-4 11-5z" fill="#ffd567" stroke-width="2.7"/>
  <path d="m218 29 10-10m-4 24 14-4M203 15l3-8M35 91 23 83" stroke="#e68e34" stroke-width="4.5"/>
</svg>`;

const eventRegionLabels = REGION_UI;
const eventPrefectures = PREFECTURES.map(p => ({
  ...p, eventRegion:p.region,
  former: ['hokushinetsu','tokai'].includes(p.region) && p.name!=='三重県' || p.name==='山梨県' ? 'chubu' : '',
}));

export function renderEventsPage(snapshot, { files, isDev=false, clientAssetVersion='20261016polish' } = {}) {
  const events=(snapshot.events||[]).filter(validEvent);
  const labels={upcoming:'開催予定',past:'過去の告知',review:'最新状況は公式案内へ',cancelled:'中止の告知'};
  const count=events.filter(event=>eventPeriod(event)==='upcoming').length;
  const regions = [...new Set(eventPrefectures.map(p => p.eventRegion))];
  const rows=events.map(event=>{
    const period=eventPeriod(event), date=eventDateLabel(event.startDate), end=event.endDate&&event.endDate!==event.startDate?`〜<time datetime="${e(event.endDate)}">${e(eventDateLabel(event.endDate))}</time>`:'';
    const heading=event.detailIntro?.heading??event.title;
    const search=[eventSearchText(event),event.detailIntro?.heading].filter(Boolean).join(' ');
    const communication=event.communication||[];
    const deadlines=eventDeadlines(event);
    const hasProvidedPoster=period==='upcoming'&&providedEventPoster(event);
    const mediaEvent=event.thumbnailPolicy==='provided'&&!hasProvidedPoster?{...event,thumbnail:null}:event;
    return `<article class="event-row" id="${e(event.id)}" data-event data-start="${e(event.startDate)}" data-end="${e(event.endDate||event.startDate)}" data-verified="${e(event.verifiedAt)}" data-verification="${e(event.verification)}" data-status="${e(event.status)}" data-prefecture="${e(event.prefecture)}" data-kind="${e(event.kind)}" data-search="${e(search)}"${period==='upcoming'?'':' hidden'}>
      <div class="event-when"><div class="event-dates"><time datetime="${e(event.startDate)}">${e(date)}</time>${end}</div><span data-event-state>${e(event.status==='cancelled'?'中止の告知':event.status==='closed'&&period==='upcoming'?'受付終了の告知':labels[period])}</span></div>
      <div class="event-content"><div class="event-intro">${renderNewsThumbnail(mediaEvent, EVENT_KINDS[event.kind].split('・')[0])}<div class="event-heading"><p class="event-meta">${e(event.prefecture)} · ${e(EVENT_KINDS[event.kind])}</p><h2><a href="${e(eventDetailPath(event))}">${e(heading)}</a></h2></div></div>
      <div class="event-venue"><p class="event-time">${e(event.time||'時間は告知をご確認ください')}</p><p class="event-place">${e(event.venue)}</p></div>${event.sourceStatus==='retrying'?`
      <p class="event-filter-help" data-source-retry>掲載内容は${e(new Date(Date.parse(event.verifiedAt)+9*3600000).toISOString().slice(0,16).replace('T',' '))} JST時点のものです。参加・申込の前に主催者の最新案内をご確認ください。</p>`:''}
      ${event.fee||event.target?`<dl class="event-participation">${[['参加費',event.fee],['対象・申込',event.target]].filter(([,value])=>value).map(([label,value])=>`<div><dt>${label}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>`:''}
${deadlines.map(deadline=>`      <p class="event-deadline" data-event-deadline="${e(deadline.date)}" data-deadline-scope="${e(deadline.scope)}">${e(deadlineLabel(deadline))}</p>`).join('\n')}
      <details class="event-outline">
        <summary><span class="event-signals">${communication.length ? communication.map(item=>`<span>${e(EVENT_COMMUNICATION[item.method])}</span>`).join('') : '情報保障は要確認'}</span><span class="event-open">内容・条件</span></summary>
      ${event.description?`<p>${e(event.description)}</p>`:''}
      <div class="event-communication" data-communication="${communication.map(item=>item.method).join(' ')}"><p class="event-communication-label">情報の受け取り方</p>${communication.length?`<ul>${communication.map(item=>`<li><strong>${e(EVENT_COMMUNICATION[item.method])}</strong>：${e(item.detail)}</li>`).join('')}</ul>`:'<p class="event-communication-unknown">通訳・字幕・筆談など、利用できる方法は主催者へお問い合わせください。</p>'}</div>
      ${shareControl(eventShare(event,new URL(eventDetailPath(event),SITE_URL).href))}
      <details><summary>主催・情報源</summary><dl><div><dt>主催</dt><dd>${e(event.organizer||'告知をご確認ください')}</dd></div></dl>
      <p>${renderEventSource(event)} · 情報確認 <time datetime="${e(event.verifiedAt)}">${e(new Date(Date.parse(event.verifiedAt)+9*3600000).toISOString().slice(0,16).replace('T',' '))} JST</time></p></details>
      </details>
      <p class="event-action"><a href="${e(event.detailUrl||event.sourceUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${e(heading)}の公式案内・申込方法を見る（新しいタブ）">公式案内・申込方法を見る<span aria-hidden="true"> ↗</span></a></p></div></article>`;
  }).join('\n');
  return `<!doctype html><html lang="ja"><head>${renderHead({title:'国内の手話イベント | Deaf Navi',description:'国内の手話・ろう者コミュニティのイベントを開催日と地域から探せます。主催者・出演団体・会場の告知を確認して掲載します。',canonical:SITE_URL+'events.html',ogUrl:SITE_URL+'events.html',stylesFile:files?.styles||'styles.css',robots:isDev?'noindex,nofollow':'index,follow'})}<link rel="stylesheet" href="./events.css?v=20261216calendar"><noscript><style>[data-event][hidden]{display:grid!important}</style></noscript></head><body class="browse-page events-page">${renderSkipLink()}
  ${renderGlobalHeader({current:'events'})}
  <main class="event-page" id="main" data-recheck-ms="${EVENT_RECHECK_MS}">
    <header class="event-hero"><div class="container">
      <div><h1 class="dn-page-title">きこえ・手話のイベント</h1><p>国内の催しを開催日と地域から探せます。</p></div>
      ${calendarArt}
    </div></header>
    <div class="container event-layout">
    <div class="event-sidebar">
    <form id="event-filters" class="event-filters" hidden role="search" aria-label="イベントを探す">
      <div class="event-query-line">
        <label class="event-search"><span class="sr-only">イベントを検索</span><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" fill="none"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6" stroke-linecap="round"/></svg><input type="search" id="event-query" name="q" placeholder="催し・会場名" autocomplete="off" enterkeyhint="search"></label>
        <button type="reset" class="event-clear">条件解除</button>
      </div>
      <div class="event-location-filters">
        <label><span class="sr-only">地域ブロック</span><select id="event-region" name="region"><option value="">すべての地域</option>${regions.map(id => `<option value="${e(id)}">${e(eventRegionLabels[id])}</option>`).join('')}<option value="online">オンライン</option></select></label>
        <label><span class="sr-only">都道府県</span><select id="event-prefecture" name="prefecture"><option value="">全都道府県</option>${eventPrefectures.map(p => `<option data-region="${e(p.eventRegion)}"${p.former ? ` data-former-region="${e(p.former)}"` : ''}>${e(p.name)}</option>`).join('')}</select></label>
      </div>
      <div class="event-toggles"><button type="button" id="event-cafe-toggle" aria-pressed="false" hidden>手話カフェのみ</button>
      <details class="event-more-filters"><summary id="event-filter-summary">種類・月・情報保障</summary><div class="event-filter-options">

      <label>種類<select id="event-kind" name="kind"><option value="">すべての種類</option>${Object.entries({...EVENT_KINDS,cafe:'手話カフェ'}).map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
      <label>開催月<input type="month" id="event-month" name="month"></label>
      <label class="event-communication-filter">情報の受け取り方<select id="event-communication" name="communication" aria-describedby="event-communication-help"><option value="">指定しない</option>${Object.entries(EVENT_COMMUNICATION).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
      <p id="event-communication-help" class="event-filter-help">告知で確認できた方法から探せます。「手話の催し」でも、通訳・字幕が付くとは限りません。未確認は「対応なし」を意味しません。</p>
      </div><label class="event-remember"><input type="checkbox" id="event-remember-region">この端末に地域を記憶する</label><button type="submit" class="event-go">結果を見る</button></details></div>
    </form>
    </div>
    <div class="event-column">
    <div class="event-browse" hidden><div class="event-quick" role="group" aria-label="近日のイベント">${[['','開催予定'],['weekend','今週末'],['month','今月']].map(([id,name])=>`<button type="button" class="filter" data-range="${id}" aria-pressed="${id===''}">${name}</button>`).join('')}</div>
    <details class="event-history"><summary>過去の告知</summary><div class="event-periods" role="group" aria-label="開催時期" hidden>${Object.entries(labels).map(([id,name])=>`<button type="button" class="filter" data-period="${id}" aria-pressed="${id==='upcoming'}">${name}</button>`).join('')}</div></details></div>
    <div class="event-results" id="event-results" tabindex="-1"><p id="event-count" role="status" aria-live="polite">開催予定 ${count}件</p><select class="event-range" aria-label="表示するイベントの範囲" hidden></select></div>
    <p id="event-cafe-status" class="event-filter-help" role="status" hidden>手話カフェの開催情報を読み込み中…</p>
    <details class="event-help">
      <summary>参加前の確認・情報提供・訂正</summary>
      <p><a href="./connect/sign-cafe/events/">手話カフェイベント一覧</a></p>
      <p class="event-guidance">参加申込と、手話通訳・要約筆記などを希望する方の連絡では、期限が異なる場合があります。日時や参加条件、どの場面で利用できるかは、主催者の最新の告知でご確認ください。<a href="./guide/accessibility/">問い合わせの文例を見る</a></p>
      <p class="event-contribute"><span class="event-contribute__label">情報提供・訂正</span><a href="/submit/?form=event">手話カフェ・手話べり・筆談交流を知らせる</a><a href="/submit/?form=contact&amp;scope=site#contact">講演・公演などの情報、掲載内容の訂正</a></p>
    </details>
    <noscript><p>以下は掲載時点のイベント情報です。手話カフェの開催情報は<a href="./connect/sign-cafe/events/">手話カフェイベント一覧</a>をご覧ください。</p></noscript>
    <section class="event-list" aria-label="イベント一覧">${rows}</section>
    <div id="event-empty" class="empty"${count?' hidden':''}><p>この条件の掲載情報はまだありません。イベントが開催されていないという意味ではありません。</p><button type="reset" form="event-filters" class="filter" hidden data-event-empty-reset>条件を解除して探す</button></div>
    <nav class="event-pager" aria-label="イベント一覧のページ" hidden>
      <button type="button" data-step="-1">前のページ</button><span id="event-page-number"></span><button type="button" data-step="1">次のページ</button>
    </nav>
    <div class="event-shortcuts"><a href="./connect/sign-cafe/events/">手話カフェイベント一覧</a><a href="#event-filters" data-event-return hidden>↑ 検索に戻る</a></div>
    <details class="event-policy"><summary>掲載・更新について</summary><p>主催者・出演団体・会場の告知をもとに、開催日や参加条件を紹介しています。最新の受付状況や変更は、各イベントの公式案内をご確認ください。</p><p>古い掲載情報は、開催予定と分けて残しています。掲載情報が古いことや公式ページを開けないことだけでは、中止とは判断できません。過去の告知も、実際に開催されたことや次回の予定を示すものではありません。</p><p>時刻・料金・情報保障など記載のない条件は、主催者へお問い合わせください。告知画像とあわせて、本文と公式案内へのリンクをご利用ください。</p><p><a href="mailto:info@flamenut.com?subject=Deaf%20Navi%20イベント情報">イベントの情報提供・訂正</a> ／ <a href="./about.html#about-policy">サイトの選定方針</a></p></details>
    </div></div>
  </main>${renderFooter({year:new Date().getFullYear(),links:[{href:'./',label:'ニュース'},{href:'./connect/sign-cafe/',label:'手話カフェ'},{href:'./about.html',label:'サイトについて'}]})}
  <script src="./ui-controls.js" defer></script><script type="module" src="./events.js?v=${e(clientAssetVersion)}"></script></body></html>`;
}
