import {hasEndedRegistration} from '../event-deadline.js';
import { escapeHtml as e } from '../lib/text.mjs';

export function eventOfficialAction(event) {
  if(hasEndedRegistration(event.status)){
    return {url:event.sourceUrl,label:event.status==='cancelled'?'主催者の中止のお知らせ':'主催者の受付終了のお知らせ'};
  }
  return {url:event.detailUrl||event.sourceUrl,label:'公式案内・申込方法を見る'};
}

// Keep distinct announcement / booking / PDF URLs, but link an identical destination once.
export function renderEventSource(event, { newTabLabel = false } = {}) {
  const label = `${event.sourceName}の告知`;
  if (new URL(event.sourceUrl).href === new URL(eventOfficialAction(event).url).href) {
    return `<span>${e(label)}</span>`;
  }
  return `<a href="${e(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">${e(label)}${newTabLabel ? '（新しいタブ）' : ''}</a>`;
}
