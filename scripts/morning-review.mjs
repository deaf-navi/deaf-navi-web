import {mkdir, readFile, readdir, writeFile, link, unlink, realpath} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const DAY = 86_400_000;
const jstDay = time => new Date(time + 9 * 3_600_000).toISOString().slice(0, 10);
const ledger = (dir, name) => join(dir, 'morning-review', name);
const key = item => JSON.stringify([item.id, item.url, item.revision ?? null]);
async function json(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
// An interrupted write or a racing timer cannot expose half a receipt or replace a reservation.
async function first(dir, name, data) {
  const root = ledger(dir, '');
  await mkdir(root, {recursive:true, mode:0o700});
  const file = ledger(dir, name), tmp = join(root, '.' + randomUUID());
  await writeFile(tmp, JSON.stringify(data) + '\n', {flag:'wx', mode:0o600});
  try { await link(tmp, file); return data; }
  catch (error) { if (error.code !== 'EEXIST') throw error; return await json(file); }
  finally { await unlink(tmp); }
}
export async function markMorningStart(dir, now = Date.now()) {
  const day = jstDay(now);
  return first(dir, 'start-' + day + '.json', {day, startedAt:new Date(now).toISOString()});
}
export async function syncMorningStart(dir, receipt, now = Date.now()) {
  const time = Date.parse(receipt?.startedAt);
  if (!Number.isFinite(time) || time > now || jstDay(time) !== receipt.day ||
      ![jstDay(now),jstDay(now-DAY)].includes(receipt.day)) throw Error('invalid local start receipt');
  return markMorningStart(dir,time);
}
export async function previousMorning(dir, now = Date.now()) {
  const day = jstDay(now - DAY), result = {day};
  try {
    const [enabled, start, ledgerData] = await Promise.all([
      json(ledger(dir, 'enabled.json')), json(ledger(dir, 'start-' + day + '.json')),
      json(join(dir, 'operator-review-' + day + '.json'))
    ]);
    const entry = ledgerData?.['dailyCuration' + day.replaceAll('-', '')];
    const checked = Date.parse(entry?.checkedAt ?? entry?.completedAt);
    if (entry && entry.day === day && ['partial','completed','complete'].includes(entry.status)
        && Number.isFinite(checked) && checked <= now && checked >= Date.parse(day+'T00:00:00+09:00')) {
      return {...result, state:'completed', coverage:entry.status, checkedAt:entry.checkedAt ?? entry.completedAt};
    }
    if (entry != null && !['running','started','in-progress'].includes(entry.status)) {
      return {...result, state:'unknown', reason:'invalid-completion'};
    }
    if (start) {
      const time = Date.parse(start.startedAt ?? start.firstEvidenceAt);
      if (!Number.isFinite(time) || start.day !== day || jstDay(time) !== day)
        return {...result, state:'unknown', reason:'invalid-start'};
      return {...result, state:'started-without-completion', firstEvidenceAt:new Date(time).toISOString()};
    }
    if (entry) return {...result, state:'started-without-completion', reason:'in-progress-entry'};
    if (Date.parse(enabled?.enabledAt) <= Date.parse(day + 'T09:00:00+09:00'))
      return {...result, state:'not-started'};
    return {...result, state:'unknown', reason:'before-start-tracking'};
  } catch { return {...result, state:'unknown', reason:'unreadable-run-record'}; }
}
async function outcomes(dir) {
  let files;
  try { files = await readdir(ledger(dir, '')); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return Promise.all(files.filter(x => /^outcome-\d{4}-\d{2}-\d{2}-[\w-]+\.json$/.test(x)).sort()
    .map(x => json(ledger(dir,x))));
}
// One notice per source before a second from the same feed. Interleave cafe
// and general notices, lending every unused slot to the other group.
function currentSlots(rows) {
  const pools = [new Map(), new Map()];
  for (const {item,cafe} of rows.sort((a,b) => b.time-a.time)) {
    const pool = pools[Number(cafe)], key = item.sourceId || item.url;
    if (!pool.has(key)) pool.set(key,[]);
    pool.get(key).push(item);
  }
  const slots = [];
  while (pools.some(p => p.size)) {
    for (const pool of pools) {
      if (!pool.size) continue;
      const [source, items] = pool.entries().next().value;
      slots.push({...items.shift(),slot:'current'});
      pool.delete(source);
      if (items.length) pool.set(source,items);
    }
  }
  return slots;
}
export function selectMorning({queue, cohort, receipts, work, now}) {
  const snapshot = new Map(cohort.map(x => [x.id,x]));
  const latest = new Map(receipts.map(x => [key(x),x]));
  const live = new Map(queue.map(x => [x.id,x]));
  const old = [], fresh = [];
  // A rolling page can supersede a link with a different ID at the same URL.
  const urls = new Set(queue.map(x => x.url));
  for (const row of [...queue, ...cohort.filter(x => !live.has(x.id) && !urls.has(x.url))]) {
    const item = {id:row.id, url:row.url, sourceId:row.sourceId, reason:row.reason,
      firstSeenAt:row.firstSeenAt ?? snapshot.get(row.id)?.firstSeenAt ?? null, revision:row.revision ?? null};
    const receipt = latest.get(key(item)), current = work.get(item.id);
    if (receipt && (!receipt.nextCheckAt || Date.parse(receipt.nextCheckAt) > now)) continue;
    if (current?.category === 'waiting-source' && Date.parse(current.nextCheckAt) > now) continue;
    const time = Date.parse(item.revision && row.changedAt || item.firstSeenAt);
    if (now - time >= 14 * DAY) old.push(item);
    else fresh.push({item,time:Number.isFinite(time) ? time : 0,cafe:row.discoveryGroup === 'cafe'});
  }
  const priority = x => (latest.has(key(x)) ? 2 : 0) + Number(!snapshot.has(x.id));
  old.sort((a,b) => priority(a)-priority(b) || Date.parse(a.firstSeenAt)-Date.parse(b.firstSeenAt) || a.id.localeCompare(b.id));
  const aged = old.map(x => ({...x,slot:'aged'}));
  const current = currentSlots(fresh);
  // Preserve early access for both new notices and the old cohort, then offer all remaining work.
  return [...current.slice(0,6), ...aged.slice(0,2), ...current.slice(6), ...aged.slice(2)];
}
// Keep the original plan and legacy supplement readable. A new discovery can
// only append at the current tail, never replace a reservation or its receipt.
async function dayPlan(dir,day) {
  const base=await json(ledger(dir,'plan-'+day+'.json'));
  if(!base)return null;
  const extra=await json(ledger(dir,'extra-'+day+'.json'));
  const slots=[...base.slots,...(extra?.slots??[])];
  for(;;){
    const next=await json(ledger(dir,'more-'+day+'-'+slots.length+'.json'));
    if(!next)return {...base,slots};
    if(next.day!==day||!Array.isArray(next.slots)||!next.slots.length)throw Error('invalid plan supplement');
    slots.push(...next.slots);
  }
}
export async function morningStatus({dir, discovery, research, workItems, candidateUrls, now=Date.now()}) {
  const day = jstDay(now), previous = await previousMorning(dir,now);
  const base = await json(ledger(dir,'cohort.json'));
  if (!base) return {day,previous, state:'not-configured'};
  const receipts = await outcomes(dir);
  const covered = new Set(receipts.map(x => JSON.stringify([x.id,x.url])));
  const remaining = base.items.filter(x => !covered.has(JSON.stringify([x.id,x.url]))).length;
  const summary = {day, previous, cohortTotal:base.items.length, cohortReviewed:base.items.length-remaining,
    cohortRemaining:remaining, deferredReason:remaining ? 'awaiting-review-or-existing-backoff' : null};
  let plan = await dayPlan(dir,day);
  // A path run before 09:00 may already have done today's discovery.
  // Gate allocation on the operator clock, and freshness on the report's JST date.
  const scanned = Date.parse(discovery?.generatedAt);
  const current = now >= Date.parse(day+'T09:00:00+09:00') && discovery?.day === day &&
    Number.isFinite(scanned) && scanned <= now && jstDay(scanned) === day;
  if (current && research.state === 'observed') {
    const metadata = new Map([...(discovery.candidates ?? []), ...(discovery.watchedPages ?? [])].map(x => [x.id,x]));
    const registered = new Set(candidateUrls);
    const seen = new Set();
    const queue = [];
    for (const x of discovery.reviewQueue) {
      // Discovery already excludes reviewed body hashes. Registration of an
      // earlier edition does not cover new dates on the same rolling page.
      const revision = x.reason === 'rolling-source-body-review-required' && x.documentHash;
      if (!x.id || !x.url || seen.has(x.url) || (!revision && registered.has(x.url)) || x.reason === 'regional-source-entry-review-required') continue;
      seen.add(x.url);
      queue.push({...x,firstSeenAt:x.firstSeenAt ?? metadata.get(x.id)?.firstSeenAt,
        revision:x.documentHash ?? metadata.get(x.id)?.documentHash ?? null});
    }
    const work = new Map(workItems.filter(x => x.module === 'eventDiscovery').map(x => [x.recordId,x]));
    const slots = selectMorning({queue, cohort:base.items.filter(x=>!registered.has(x.url)), receipts, work, now});
    const createdAt=new Date(now).toISOString();
    if(!plan)plan=await first(dir,'plan-'+day+'.json',{day,createdAt,limit:null,slots});
    for(;;){
      const used=new Set(plan.slots.map(x=>x.url)), ids=new Set(plan.slots.map(x=>x.id));
      const extra=slots.filter(x=>!used.has(x.url)&&!ids.has(x.id));
      if(!extra.length)break;
      await first(dir,'more-'+day+'-'+plan.slots.length+'.json',{day,createdAt,slots:extra});
      plan=await dayPlan(dir,day);
    }
  }
  if (!plan) return {...summary,state:'awaiting-current-report',slots:[]};
  const today=new Map(receipts.filter(r=>r.day===day).map(r=>[key(r),r.disposition]));
  const slots=plan.slots.map(x=>({...x,outcome:today.get(key(x))??null}));
  return {...summary,state:'allocated',reviewLimit:null,pendingCount:slots.filter(x=>!x.outcome).length,slots};
}
export async function recordOutcome(dir, data, now = Date.now()) {
  const day = jstDay(now), plan = await dayPlan(dir,day);
  const item = plan?.slots.find(x => x.id === data.id && x.url === data.url);
  if (!item || !/^[\w-]{1,160}$/.test(item.id)) throw Error('outside reserved slots');
  const checked = Date.parse(data.checkedAt);
  if (!Number.isFinite(checked) || checked > now || jstDay(checked) !== day ||
      !['published','already-published','out-of-scope','past','waiting-source'].includes(data.disposition) ||
      typeof data.reason !== 'string' || !data.reason.trim() || !/^https?:\/\//.test(data.evidenceUrl))
    throw Error('missing or invalid review evidence');
  const retry = Date.parse(data.nextCheckAt);
  if (data.disposition === 'waiting-source' ? !(retry > checked && retry <= checked+7*DAY) : data.nextCheckAt != null)
    throw Error('invalid retry date');
  if (data.disposition.includes('published') && !(Array.isArray(data.publicUrls) && data.publicUrls.length &&
      data.publicUrls.every(x => typeof x === 'string' && new URL(x).origin === 'https://deafnavi.com'))) throw Error('missing publication proof');
  const row = {...data, revision:item.revision, day, firstSeenAt:item.firstSeenAt};
  const saved = await first(dir,'outcome-'+day+'-'+item.id+'.json',row);
  if (JSON.stringify(saved) !== JSON.stringify(row)) throw Error('conflicting review outcome');
  return saved;
}
// Production invokes the script through its active-release directory symlink.
const entry = process.argv[1] && await realpath(process.argv[1]).catch(() => null);
if (entry && pathToFileURL(entry).href === import.meta.url) {
  const dir = process.env.DEAFNAVI_AI_STATE_DIR;
  if (!dir) throw Error('state directory required');
  const action = process.argv[2];
  let result;
  if (action === 'start') result = await markMorningStart(dir);
  else if (action === 'previous') result = await previousMorning(dir);
  else if (action === 'reserve') {
    const [discovery, work, brief, catalog] = await Promise.all(
      ['curation-discovery.json','curation-work-status.json','curation-operator-brief.json','curation-review-catalog.json']
      .map(name => json(join(dir,name))));
    if (!discovery || !work || !brief || !catalog || !(Date.now()-Date.parse(discovery.generatedAt) <= 36*3_600_000))
      throw Error('current discovery, work, brief and catalog required');
    result = await morningStatus({dir,discovery,research:brief.eventResearch,workItems:work.items,
      candidateUrls:catalog.discoveryTargets.filter(x=>['event','cafe'].includes(x.kind)).map(x=>x.sourceUrl)});
  }
  else if (action === 'outcome' || action === 'sync-start') {
    const input = [];
    for await (const chunk of process.stdin) input.push(chunk);
    const data = JSON.parse(Buffer.concat(input).toString('utf8').replace(/^\uFEFF/,''));
    result = action === 'outcome' ? await recordOutcome(dir,data) : await syncMorningStart(dir,data);
  } else throw Error('expected start, sync-start, previous, reserve or outcome');
  console.log(JSON.stringify(result));
}
