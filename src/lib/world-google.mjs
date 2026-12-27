import { isWeakJapaneseTranslation, polishJapanese, translateBatch } from './world-translation.mjs';

const HOUR = 3600_000;
const GAP_MS = 1100;
const MAX_BATCH = 4;

// Only pool adjacent, short headlines from a single publisher and script.
// Do not combine multilingual sources or free-form synopsis text for auto-detection.
function group(article, text) {
  if (!article.sourceUrl || text !== article.originalTitle || text !== article.originalSummary
      || text.includes('<<<') || /[\r\n]/.test(text)) return null;
  const script = /\p{Script=Hangul}/u.test(text) ? 'ko'
    : /\p{Script=Arabic}/u.test(text) ? 'ar'
    : /\p{Script=Thai}/u.test(text) ? 'th' : null;
  return script && article.sourceUrl + '/' + script;
}

function missingTexts(articles, cache) {
  const missing = new Map();
  for (const article of articles) {
    for (const [original, field] of [['originalTitle', 'title'], ['originalSummary', 'summary']]) {
      const text = article[original];
      if (!isWeakJapaneseTranslation(text, article[field])) continue;
      if (cache.has(text)) { article[field] = cache.get(text); continue; }
      if (!missing.has(text)) missing.set(text, { text, group: group(article, text), targets: [] });
      missing.get(text).targets.push({ article, field });
    }
  }
  return [...missing.values()];
}

function batches(entries) {
  const result = [];
  for (const entry of entries) {
    const last = result.at(-1);
    if (entry.group && last?.[0].group === entry.group && last.length < MAX_BATCH
        && encodeURIComponent([...last, entry].map(e => e.text).join('\n<<<DEAF_NAVI_WORLD_SPLIT>>>\n')).length <= 1600) {
      last.push(entry);
    } else result.push([entry]);
  }
  return result;
}

export async function translateMissing(articles, cache, {
  prior = {}, now = Date.now, pause, translate = translateBatch, maxFallbackTexts = 100,
}) {
  const missing = missingTexts(articles, cache);
  const queue = batches(missing.slice(0, maxFallbackTexts));
  const cooling = Date.parse(prior.retryAt) > now();
  const stats = {
    requested: 0, requests: 0, failures: 0, rateLimited: 0, circuitOpen: cooling,
    reason: cooling ? 'cooldown' : null, retryAt: cooling ? prior.retryAt : null,
    consecutiveLimits: prior.consecutiveLimits ?? 0, lastSuccessAt: prior.lastSuccessAt ?? null,
    deferred: missing.length,
  };
  const attempted = new Set();
  const fetchImpl = async (...args) => {
    if (stats.requests) await pause(GAP_MS);
    stats.requests++;
    return fetch(...args);
  };
  while (queue.length && !stats.circuitOpen) {
    const batch = queue.shift();
    for (const entry of batch) attempted.add(entry);
    try {
      const values = await translate(batch.map(entry => entry.text), { fetchImpl, sleep: pause, split: false });
      if (values.length !== batch.length) throw new Error('Unexpected field count');
      for (const [i, entry] of batch.entries()) {
        const value = polishJapanese(values[i] ?? '');
        if (isWeakJapaneseTranslation(entry.text, value)) { stats.failures++; continue; }
        cache.set(entry.text, value);
        for (const {article, field} of entry.targets) article[field] = value;
        stats.lastSuccessAt = new Date(now()).toISOString();
        stats.consecutiveLimits = 0;
      }
    } catch (error) {
      // A damaged separator can be isolated. Never split a refused request.
      if (batch.length > 1 && error.malformed) {
        queue.unshift(...batch.map(entry => [entry]));
        continue;
      }
      stats.failures += batch.length;
      const status = error.status ?? Number(error.message?.match(/HTTP (\d{3})/)?.[1]);
      if (status === 429) {
        stats.rateLimited++;
        stats.consecutiveLimits++;
      }
      if (error.retryable || [401,403,429].includes(status) || status >= 500
          || ['TypeError', 'AbortError', 'TimeoutError'].includes(error.name)) {
        stats.circuitOpen = true;
        stats.reason = status ? 'http-' + status : 'network';
        const delay = status === 429 ? HOUR * 2 ** Math.min(2, stats.consecutiveLimits - 1) : HOUR / 2;
        const after = Math.min(8.64e15, now() + Math.max(delay, error.retryAfterMs || 0));
        stats.retryAt = new Date(after).toISOString();
      }
      console.warn('[translate] deferred: ' + (stats.reason ?? 'invalid-translation'));
    }
  }
  stats.requested = attempted.size;
  stats.deferred = missing.length - stats.requested;
  return stats;
}
