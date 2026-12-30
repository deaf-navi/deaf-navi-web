import {eventDeadlines,deadlineLabel,hasEndedRegistration,scheduledDateLabel} from '../event-deadline.js';
import { SITE_URL } from '../../config/site.mjs';
import { EVENT_COMMUNICATION, EVENT_RECHECK_MS } from '../../config/events.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { publicUrl } from '../lib/thumbnail-metadata.mjs';
import { eventEvidencePeriod, eventDateLabel, validEvent, providedEventPoster } from '../lib/events.mjs';
import { renderReaderPage } from './reader.mjs';
import { shareControl, eventShare } from '../content-share.js';
import { eventOfficialAction, renderEventSource } from './event-source.mjs';
export const eventDetailPath=event=>`/events/${event.id}/`;
export function eventDetailState(event,now=Date.now()) {
 const period=eventEvidencePeriod(event,now);
 if(event.status==='cancelled')return {period,label:'中止の告知',note:'主催者による中止の告知があります。最新の案内をご確認ください。'};
 if(period==='past')return {period,label:'過去の開催告知',note:'日程を過ぎた告知の記録です。開催の実施や次回の日程を示すものではありません。'};
 if(period==='review')return {period,label:'最新状況は公式案内へ',note:'以下は以前の告知をもとにした情報です。現在の開催・受付状況は、主催者の公式案内でご確認ください。'};
 return {period,label:event.status==='closed'?'受付終了の告知':scheduledDateLabel(event.startDate,event.endDate,now),note:event.status==='closed'?'主催者が申込受付の終了を告知しています。':'日時・参加条件は変更される場合があります。申込・お出かけ前に公式案内をご確認ください。'};
}
export function eventSchema(event,now=Date.now()) {
 if(!validEvent(event)||eventEvidencePeriod(event,now)!=='upcoming'||event.prefecture==='オンライン')return null;
 const image=event.thumbnailPolicy==='provided'?providedEventPoster(event)?.url:event.thumbnailPolicy==='omit'?null:publicUrl(event.thumbnail?.url);
 const organizer=event.organizers
  ?event.organizers.map(item=>({'@type':item.type||'Organization',name:item.name,...(item.url?{url:publicUrl(item.url)}:{})}))
  :event.organizer?{'@type':'Organization',name:event.organizer}:null;
 const offers=hasEndedRegistration(event.status)?null:event.offers?.map(item=>({'@type':'Offer',price:item.price,priceCurrency:item.priceCurrency,url:publicUrl(item.url),...(item.name?{name:item.name}:{}),...(item.validFrom?{validFrom:item.validFrom}:{})}));
 return {'@context':'https://schema.org','@type':'Event',name:event.title,url:new URL(eventDetailPath(event),SITE_URL).href,startDate:event.startDate,endDate:event.endDate||event.startDate,eventStatus:'https://schema.org/EventScheduled',location:{'@type':'Place',name:event.venue,address:{'@type':'PostalAddress',addressRegion:event.prefecture,addressCountry:'JP'}},...(image?.startsWith('https:')?{image}:{}),...(event.description?{description:event.description}:{}),...(organizer?{organizer}:{}),...(offers?{offers}:{})};
}
export function renderEventDetail(event,{now=Date.now()}={}) {
 if(!validEvent(event))throw new Error('Invalid event detail');
 const state=eventDetailState(event,now),schema=eventSchema(event,now),path=eventDetailPath(event);
 const date=eventDateLabel(event.startDate)+(event.endDate&&event.endDate!==event.startDate?' 〜 '+eventDateLabel(event.endDate):'');
 const registrationEnded=hasEndedRegistration(event.status),action=eventOfficialAction(event);
 const deadlineNote=(registrationEnded?[]:eventDeadlines(event,now)).map(deadline=>`<p class="reader-note" data-event-deadline="${e(deadline.date)}" data-deadline-scope="${e(deadline.scope)}">${e(deadlineLabel(deadline))}</p>`).join('');
 const organizerHtml=event.organizers?.map(item=>item.url?`<a href="${e(publicUrl(item.url))}" target="_blank" rel="noopener noreferrer">${e(item.name)}</a>`:e(item.name)).join('・');
 const offerLinks=(registrationEnded?[]:event.offers||[]).filter(item=>publicUrl(item.url)!==publicUrl(event.detailUrl||event.sourceUrl))
  .map(item=>`<a href="${e(publicUrl(item.url))}" target="_blank" rel="noopener noreferrer">${e(item.name||'参加')}の申込案内（${e(item.price)} ${e(item.priceCurrency)}・新しいタブ）</a>`).join('');
 const facts=[['開催日',date],['時間',event.time||'主催者の案内をご確認ください。'],['会場',event.prefecture+' / '+event.venue],['参加費',event.fee||'主催者へご確認ください'],['対象・申込',event.target||(registrationEnded?'主催者の告知をご確認ください。':'対象・申込方法は公式案内をご確認ください。')],['主催',event.organizer||'公式案内をご確認ください']];
 const providedPoster=state.period==='upcoming'?providedEventPoster(event):null;
 const alt=e(event.title)+'の公式告知画像';
 const posterHtml=providedPoster
  ? `<a class="reader-poster-link" href="${e(providedPoster.url)}" target="_blank" rel="noopener noreferrer" aria-label="広報画像を原寸で開く（新しいタブ）"><img class="reader-poster" src="${e(providedPoster.url)}" alt="${alt}" width="${providedPoster.width}" height="${providedPoster.height}" loading="lazy" decoding="async"></a>`
  : event.thumbnailPolicy!=='provided'&&event.thumbnail?.url
    ? `<img class="reader-poster" src="${e(event.thumbnail.url)}" alt="${alt}" width="240" height="320" loading="lazy" referrerpolicy="no-referrer">`
    : '';
 const paragraphs=event.detailIntro?.paragraphs ?? (event.description ? [event.description] : []);
 const overview=paragraphs.length ? '<h2>イベントの内容</h2>'+paragraphs.map(p=>'<p class="reader-lead">'+p.split('\n').map(e).join('<br>')+'</p>').join('') : '';
 const body=`<article data-event-detail data-start="${e(event.startDate)}" data-end="${e(event.endDate||event.startDate)}" data-status="${e(event.status)}" data-verification="${e(event.verification)}" data-verified="${e(event.verifiedAt)}" data-recheck-ms="${EVENT_RECHECK_MS}"><p class="reader-status" data-detail-status role="status">${e(state.label)}</p><p data-detail-notice>${e(state.note)}</p>${event.sourceStatus==='retrying'?`<p class="reader-note" data-source-retry>掲載内容は下記の情報確認日時点のものです。主催者の最新案内をご確認ください。</p>`:''}${deadlineNote}<dl class="reader-facts">${facts.map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${k==='主催'&&organizerHtml?organizerHtml:k==='開催日'?v.split(' 〜 ').map(day=>'<span class="reader-date">'+e(day)+'</span>').join(' 〜 '):e(v)}</dd></div>`).join('')}</dl><div class="reader-actions"><a href="${e(action.url)}" target="_blank" rel="noopener noreferrer">${e(action.label)}（新しいタブ）</a>${offerLinks}<a href="/events.html?prefecture=${encodeURIComponent(event.prefecture)}">同じ地域のイベントを探す</a></div>${overview}<h2>情報の受け取り方</h2>${event.communication?.length?`<ul>${event.communication.map(c=>`<li><strong>${e(EVENT_COMMUNICATION[c.method])}</strong>：${e(c.detail)}</li>`).join('')}</ul>`:'<p>通訳・字幕・要約筆記・筆談など、利用できる方法は主催者へお問い合わせください。</p>'}<p>必要な方法がある場合は主催者へご相談ください。手話の催しでも、すべての人に同じ方法が合うとは限りません。</p><p><a href="/guide/accessibility/">通訳・字幕・筆談の確認ポイント</a></p>${posterHtml}<h2>情報源と確認日</h2><p>${renderEventSource(event,{newTabLabel:true})}</p><p class="reader-note">情報確認：<time datetime="${e(event.verifiedAt)}">${e(new Date(Date.parse(event.verifiedAt)+9*3600000).toISOString().slice(0,16).replace('T',' '))} JST</time>。</p><p><a href="/events.html">国内の手話イベント一覧へ戻る</a></p></article>`;
 return renderReaderPage({path,title:event.detailIntro?.heading??event.title,lead:[],searchTitle:`${event.title}｜${event.startDate}・${event.prefecture}`,description:[event.prefecture,date,event.description].filter(Boolean).join('。'),current:'events',section:'手話イベント',sectionPath:'/events.html',body:body+shareControl(eventShare(event,new URL(path,SITE_URL).href)),schemas:schema?[schema]:[],robots:state.period==='review'?'noindex,follow':'index,follow,max-image-preview:large',scripts:`<script type="module" src="/event-detail.js?v=20261222period"></script>`});
}
export function renderRetiredEvent(path) {
 return renderReaderPage({path,title:'このイベントの掲載情報について',description:'現在の掲載対象から外れている情報です。開催の終了や中止を意味するものではありません。',current:'events',section:'手話イベント',sectionPath:'/events.html',body:'<p>開催予定はイベント一覧からお探しください。</p><p><a href="/events.html">国内の手話イベント一覧へ</a></p>',robots:'noindex,follow'});
}
