import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const MIN_INTERVAL = 1100;
const BUDGET = 5 * 60_000;
const DAY = 86400_000;
const recent = job => job.sourceMode.endsWith('-fresh');
const key = job => createHash('sha256').update(job.url).digest('hex').slice(0, 24);

// Tie-breaking follows the rotating regional order. All successful searches in
// one batch get the same timestamp so this order survives a complete run.
export function planSearch(jobs, previous = {}) {
  const last = new Map(jobs.map(j => [j, previous.success?.[key(j)] ?? 0]));
  const oldest = (a, b) => last.get(a) - last.get(b);
  const history = jobs.filter(j => !recent(j)).sort(oldest);
  return [...jobs.filter(recent).sort(oldest), ...history.slice(0, Math.ceil(history.length / 3))];
}

export function retryTime(value, now) {
  const parsed = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
  return Math.max(now + 30 * 60_000, Number.isFinite(parsed) && parsed < 8.64e15 ? parsed : 0);
}

export async function collectSearch(jobs, request, parse, { previous = {}, now = Date.now, sleep = wait } = {}) {
  const start = now();
  const plan = planSearch(jobs, previous);
  const success = {};
  for (const job of jobs) {
    const id = key(job);
    if (previous.success?.[id]) success[id] = previous.success[id];
  }
  const search = {
    configured: jobs.length, planned: plan.length, deferred: jobs.length - plan.length,
    requested: 0, succeeded: 0, empty: 0, failed: 0, rateLimited: 0, skipped: 0, accepted: 0,
    recent: { planned: plan.filter(recent).length, succeeded: 0 },
    stopReason: null, retryAt: null,
  };
  const all = [];
  let nextStart = start;
  let errors = 0;
  if (Date.parse(previous.retryAt) > start) {
    search.stopReason = 'cooldown';
    search.retryAt = previous.retryAt;
  }
  for (const job of plan) {
    if (search.stopReason) break;
    const delay = nextStart - now();
    if (delay > 0) await sleep(delay);
    if (now() - start >= BUDGET) {
      search.stopReason = 'budget';
      break;
    }
    nextStart = now() + MIN_INTERVAL;
    search.requested++;
    try {
      const res = await request(job.url);
      if (!res.ok) {
        const retry = res.headers?.get('retry-after');
        if (res.status === 429) search.rateLimited++;
        if ([401, 403, 429].includes(res.status) || (res.status === 503 && retry)) {
          search.stopReason = 'http-' + res.status;
          search.retryAt = new Date(retryTime(retry, now())).toISOString();
        }
        await res.body?.cancel();
        throw new Error('HTTP ' + res.status);
      }
      const xml = await res.text();
      if (!/<rss\b/i.test(xml) || !/<\/rss>\s*$/i.test(xml) || /<html\b/i.test(xml.slice(0, 300))
          || (res.url && new URL(res.url).origin !== new URL(job.url).origin)) {
        throw new Error('InvalidFeed');
      }
      const items = parse(xml, job);
      all.push(...items);
      success[key(job)] = start;
      search.succeeded++;
      if (recent(job)) search.recent.succeeded++;
      if (!items.length) search.empty++;
      search.accepted += items.length;
      errors = 0;
    } catch (error) {
      search.failed++;
      if (++errors >= 3 && !search.stopReason) search.stopReason = 'consecutive-errors';
      const reason = /^(HTTP \d{3}|InvalidFeed)$/.test(error.message) ? error.message : error.name;
      console.warn('[google-world] ' + job.region + '/' + job.topic + ': ' + reason);
    }
  }

  search.skipped = plan.length - search.requested;
  search.covered24h = Object.values(success).filter(t => t >= start - DAY).length;
  const firstCheck = previous.firstCheck ?? start;
  search.warmingUp = start - firstCheck < DAY;
  return { all, search, state: { firstCheck, success, retryAt: search.retryAt } };
}
