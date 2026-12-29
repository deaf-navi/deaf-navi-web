import { articleDate } from '../../scripts/world-source-dates.mjs';
import { createHash } from 'node:crypto';
import { heldPublicationReason } from './publication-ledger.mjs';
import { isTranslatedArticle } from './world-pending.mjs';
import { isHardNoiseWorldText } from './world-relevance.mjs';

// Do not requeue a previously delivered text simply because it fell off the
// rotating 600-story page. Both the permalink and the original must match.
export function storyKey(a) {
  return createHash('sha256').update(JSON.stringify([a.id, a.originalTitle, a.originalSummary])).digest('hex');
}

export const horizons = {
  'major-media-fresh': 45, 'regional-fresh': 45, 'official-feed': 45,
  'regional-multilingual': 120, 'major-media': 365,
};
const DAY = 86400000;

// The stored version predates the correction of Italian "sportello".
export function correctWorldTopic(a) {
  if (a.sourceUrl==='https://www.ufficiostampa.provincia.tn.it' && a.sourceMode==='regional-fresh' &&
      a.topic==='sports' && a.topicLabel==='デフスポーツ' && a.originalTitle===a.originalSummary &&
      a.originalTitle==='Si rafforza lo Sportello Sordità: servizio affidato all’Ens fino al 2029' &&
      articleDate(a)==='confirmed')
    return {...a,topic:'accessibility',topicLabel:'アクセシビリティ・情報保障'};
  return a;
}

export function planWorldQueue({ state, previous, selected = [], ledger, now = Date.now() }) {
  const published = { ...state.published };
  const current = new Set();
  const dateChecks = {confirmed:0, feed:0, unknown:0, batch:0, conflict:0, changed:0};
  const priorDays = new Map();
  // A single timestamp reused across many different search results is a
  // review signal. Count unique stories, never repeated query matches.
  const stamps=new Map();
  const stampOf=a=>JSON.stringify([a.sourceUrl,a.publishedAt]);
  for (const a of [...previous,...selected,...state.pending.map(e=>e.article)]) {
    if (!a.sourceUrl || a.sourceMode==='official-feed') continue;
    const stamp=stampOf(a);
    if (!stamps.has(stamp)) stamps.set(stamp,new Set());
    stamps.get(stamp).add(a.originalTitle);
  }
  const day = a => typeof a.publishedAt==='string' ? a.publishedAt.slice(0,10) : null;
  for (const a of [...previous,...state.pending.map(e=>e.article)])
    if (a.id && day(a)) priorDays.set(a.id,day(a));
  // Don't refresh an old URL just because a search result has been re-dated.
  // A previously published copy keeps its old date unless explicitly disproved.
  function allowedDate(a) {
    let result=articleDate(a);
    if (result==='unknown' && stamps.get(stampOf(a))?.size>=20) result='batch';
    const prior=priorDays.get(a.id) ?? published[storyKey(a)]?.slice(0,10);
    if (result==='unknown' && prior && prior!==day(a)) result='changed';
    dateChecks[result]++;
    return result!=='conflict' && result!=='changed' && result!=='batch';
  }
  const retained=previous.filter(a=>articleDate(a)!=='conflict').map(correctWorldTopic);
  for (const article of previous) {
    if (!isTranslatedArticle(article)) continue;
    const key = storyKey(article);
    current.add(key);
    published[key] = article.publishedAt;
  }
  const held = a => heldPublicationReason(a, ledger)
    || isHardNoiseWorldText([a.originalTitle, a.originalSummary].join(' '));
  const fresh = selected.map(correctWorldTopic).filter(a => allowedDate(a) && !held(a) && (!published[storyKey(a)] || current.has(storyKey(a))));
  const liveKeys = new Set(fresh.map(storyKey));
  const retired = [];
  const pending = state.pending.map(entry=>({...entry,article:correctWorldTopic(entry.article)})).filter(entry => {
    const a = entry.article, key = storyKey(a);
    const age = now - Date.parse(a.publishedAt);
    let reason;
    if (published[key]) reason = 'already-published';
    else if (held(a)) reason = 'publication-hold';
    else if (!allowedDate(a)) reason = 'date-review';
    else if (!Number.isFinite(age) || age < 0) reason = 'invalid-date';
    else if (!liveKeys.has(key) && age > (horizons[a.sourceMode] ?? 365) * DAY) reason = 'outside-window';
    else if (!(now - Date.parse(entry.firstSeenAt) < 14 * DAY)) reason = 'retry-expired';
    if (!reason) return true;
    retired.push({ key, reason, firstSeenAt: entry.firstSeenAt, lastAttemptAt: entry.lastAttemptAt,
      attempts: entry.attempts, publishedAt: a.publishedAt, retiredAt: new Date(now).toISOString() });
    return false;
  });
  for (const [key, stamp] of Object.entries(published)) {
    if (!current.has(key) && now - Date.parse(stamp) > 365 * DAY) delete published[key];
  }
  const archived = [...(state.archived ?? []).filter(x => now - Date.parse(x.retiredAt) < 14 * DAY), ...retired];
  const counts = {};
  for (const { reason } of retired) counts[reason] = (counts[reason] ?? 0) + 1;
  return { pending, fresh, published, archived, counts, dateChecks, retained };
}
