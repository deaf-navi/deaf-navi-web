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

export function planWorldQueue({ state, previous, selected = [], ledger, now = Date.now() }) {
  const published = { ...state.published };
  const current = new Set();
  for (const article of previous) {
    if (!isTranslatedArticle(article)) continue;
    const key = storyKey(article);
    current.add(key);
    published[key] = article.publishedAt;
  }
  const held = a => heldPublicationReason(a, ledger)
    || isHardNoiseWorldText([a.originalTitle, a.originalSummary].join(' '));
  const fresh = selected.filter(a => !held(a) && (!published[storyKey(a)] || current.has(storyKey(a))));
  const liveKeys = new Set(fresh.map(storyKey));
  const retired = [];
  const pending = state.pending.filter(entry => {
    const a = entry.article, key = storyKey(a);
    const age = now - Date.parse(a.publishedAt);
    let reason;
    if (published[key]) reason = 'already-published';
    else if (held(a)) reason = 'publication-hold';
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
  return { pending, fresh, published, archived, counts };
}
