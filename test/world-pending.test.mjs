import test from 'node:test';
import assert from 'node:assert/strict';
import { createTranslationCache, assertJapaneseTranslations } from '../src/lib/world-translation.mjs';
import { retryCandidates, settleTranslations } from '../src/lib/world-pending.mjs';
import { applyTranslations } from '../src/world-curate.mjs';

const now = Date.parse('2026-09-09T00:00:00Z');
const source = (id) => ({ id, originalTitle: `Title ${id}`, originalSummary: `Summary ${id}`, publishedAt: new Date(now).toISOString() });
const translated = (id) => ({ ...source(id), title: `記事${id}`, summary: `要約です${id}` });
const options = { cache: createTranslationCache([], 'test'), postEdit: async () => ({ enabled: false }), pause: async () => {}, allowPartial: true };

async function configuredTranslator(t, enabled) {
  const config = { WORLD_JP_CODEX_POST_EDIT: enabled, CODEX_APP_SERVER_URL: 'https://codex.invalid', CODEX_APP_SERVER_READINESS_PATH: '/health' };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(config)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return (await import(`../src/world-curate.mjs?mode=${enabled}`)).applyTranslations;
}

test('default curation never calls Codex even when an endpoint exists', async (t) => {
  const apply = await configuredTranslator(t, undefined);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(String(url));
    if (String(url).startsWith('https://codex.invalid')) return new Response('', { status: 503 });
    return new Response(JSON.stringify([[['ろう学生の手話教育']]]));
  });
  const articles = [source('new')];
  const report = await apply(articles, { cache: createTranslationCache([], 'test'), pause: async () => {} });
  assert.equal(requests.filter((url) => url.startsWith('https://codex.invalid')).length, 0);
  assert.equal(report.enabled, false);
  assert.equal(report.fallback.requested, 2);
  assert.doesNotThrow(() => assertJapaneseTranslations(articles));
});

test('successful Google translation does not call even an enabled Codex endpoint', async (t) => {
  const apply = await configuredTranslator(t, '1');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(String(url));
    if (String(url) === 'https://codex.invalid/health') return new Response('', { status: 503 });
    assert.ok(String(url).startsWith('https://translate.googleapis.com/'));
    return new Response(JSON.stringify([[['ろう学生の手話教育']]]));
  });
  const articles = [source('new')];
  const report = await apply(articles, { cache: createTranslationCache([], 'test'), pause: async () => {}, allowPartial: true });
  const result = settleTranslations(articles, [translated('old')], [], { now, limit: 1 });
  assert.equal(requests.length, 2);
  assert.ok(requests.every((url) => url.startsWith('https://translate.googleapis.com/')));
  assert.equal(report.enabled, false);
  assert.equal(report.fallback.failures, 0);
  assert.equal(result.articles[0].id, 'new');
  assert.equal(result.pending.length, 0);
  assert.equal(result.retained, 0);
});

test('Google quota exhaustion uses the text service and retains actual API provenance in cache', async (t) => {
  const apply = await configuredTranslator(t, '1');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(String(url));
    if (String(url).startsWith('https://translate.googleapis.com/')) return new Response('', { status: 429, headers: { 'Retry-After': '120' } });
    if (String(url).endsWith('/health')) return Response.json({ ok:true, provider:'codex_app_server',engine:'openai_complimentary',capabilities:['filter-approved-v1'] });
    if (String(url).endsWith('/filter-approved')) return factReview(['0']);
    assert.equal(String(url), 'https://codex.invalid/generate');
    return new Response(JSON.stringify({ success: true, engine:'openai_complimentary', model:'gpt-6.1-sol', items: [{ id: '0', title: '新しい手話教育', summary: 'ろう学生の手話教育を支援します' }] }));
  });
  const articles = [source('old'), source('new')];
  const report = await apply(articles, { cache: createTranslationCache([translated('old')], 'test'), pause: async () => {}, allowPartial: true });
  assert.equal(requests.length, 4);
  assert.ok(requests[0].startsWith('https://translate.googleapis.com/'));
  assert.equal(report.updated, 1);
  assert.equal(report.checked, 1);
  assert.equal(report.fallback.failures, 1);
  assert.equal(articles[0].title, '記事old');
  assert.equal(articles[1].title, '新しい手話教育');
  assert.equal(articles[1].japanesePostEditEngine,'openai_complimentary');
  assert.equal(articles[1].japanesePostEditModel,'gpt-6.1-sol');
  assert.doesNotThrow(() => assertJapaneseTranslations(articles));
  const cached=createTranslationCache(articles,articles[1].japanesePostEditProvider);
  const again=articles.map(item=>({...item}));
  await apply(again,{cache:cached,pause:async()=>{},allowPartial:true});
  assert.equal(requests.length,4);
  assert.equal(again[1].japanesePostEditEngine,'openai_complimentary');
  assert.equal(again[1].japanesePostEditModel,'gpt-6.1-sol');
});

test('actual Google and optional Codex outage retains prior publication and queues new articles', async (t) => {
  const apply = await configuredTranslator(t, '1');
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(String(url));
    if (String(url).startsWith('https://translate.googleapis.com/')) return new Response('', { status: 429, headers: { 'Retry-After': '120' } });
    assert.equal(String(url), 'https://codex.invalid/health');
    return new Response('', { status: 503 });
  });
  const articles = [source('new')];
  const report = await apply(articles, { cache: createTranslationCache([], 'test'), pause: async () => {}, allowPartial: true });
  const result = settleTranslations(articles, [translated('old')], [], { now, limit: 1 });
  assert.equal(requests.length, 2);
  assert.equal(report.enabled, false);
  assert.equal(result.articles[0].id, 'old');
  assert.equal(result.pending.length, 1);
  assert.equal(result.retained, 1);
});

test('a bad field does not discard a successful sibling article or partial translation', async () => {
  const items = [source('a'), source('b')];
  await applyTranslations(items, { ...options, translate: async ([text]) => {
    if (text === 'Summary b') throw new Error('malformed result');
    return [`日本語${text}`];
  } });
  const result = settleTranslations(items, [translated('old')], [], { now, limit: 2 });
  assert.deepEqual(result.articles.map((a) => a.id), ['a', 'old']);
  assert.equal(result.pending.length, 1);
  assert.equal(result.pending[0].article.title, '日本語Title b');
  assert.equal(result.pending[0].article.originalSummary, 'Summary b');
  assert.doesNotThrow(() => assertJapaneseTranslations(result.articles));

  const next = retryCandidates([source('a')], result.pending, now + 6 * 3600000);
  const requests = [];
  await applyTranslations(next.candidates, { ...options,
    cache: createTranslationCache([...result.pending.map((e) => e.article), ...result.articles], 'test'),
    translate: async ([text]) => { requests.push(text); return ['再試行で訳せた要約です']; },
  });
  assert.deepEqual(requests, ['Summary b']);
  assert.equal(settleTranslations(next.candidates, result.articles, next.active, { now }).pending.length, 0);
});

test('provider outage opens a circuit and retains every prior validated article', async () => {
  const previous = [translated('old1'), translated('old2')];
  const items = [source('a'), source('b')];
  let calls = 0;
  await applyTranslations(items, { ...options, translate: async () => { calls++; throw Object.assign(new Error('translate HTTP 429'), { status: 429 }); } });
  const result = settleTranslations(items, previous, [], { now, limit: 2 });
  assert.equal(calls, 1);
  assert.deepEqual(result.articles, previous);
  assert.equal(result.pending.length, 2);
  assert.equal(result.retained, 2);
});

test('direct Codex translation avoids Google requests and preserves originals', async () => {
  const items = [source('a')];
  const original = { ...items[0] };
  await applyTranslations(items, { ...options,
    fallbackOnly: false,
    postEdit: async (articles) => { articles[0].title = '新しい記事'; articles[0].summary = '日本語に翻訳した要約です'; return { enabled: true }; },
    translate: async () => { throw new Error('Google must not be called'); },
  });
  assert.equal(items[0].originalTitle, original.originalTitle);
  assert.equal(items[0].originalSummary, original.originalSummary);
  assert.doesNotThrow(() => assertJapaneseTranslations(items));
});

test('retry queue expires unselected old entries and does not duplicate freshly selected sources', () => {
  const entries = [
    { article: source('a'), firstSeenAt: new Date(now - 3600000).toISOString() },
    { article: source('expired'), firstSeenAt: new Date(now - 15 * 86400000).toISOString() },
  ];
  const result = retryCandidates([source('a')], entries, now);
  assert.deepEqual(result.candidates.map((a) => a.id), ['a']);
  assert.equal(result.active.length, 1);
});

import { planWorldQueue, storyKey } from '../src/lib/world-queue.mjs';

test('only exact historical deliveries retire a pending story; changed texts, dates and holds are distinct', () => {
  const article = { ...source('seen'), sourceMode:'regional-fresh' };
  const other = { ...article, originalSummary:'Changed' };
  const newUrl = { ...article, id:'other' };
  const outside = { ...article, id:'old', publishedAt:new Date(now-46*86400000).toISOString() };
  const held = { ...article, id:'held' };
  const pending = [article, other, newUrl, outside, held].map(a => ({
    article:a, firstSeenAt:new Date(now-15000).toISOString(), attempts:3,
  }));
  const state = {pending, published:{[storyKey(article)]:article.publishedAt}};
  const ledger = {entries:[{id:'held',status:'held',reason:'unrelated'}]};
  const plan = planWorldQueue({state, previous:[], ledger, now, selected:[held, article, other]});
  assert.deepEqual(plan.pending, pending.slice(1,3));
  assert.deepEqual(plan.fresh, [other]);
  assert.deepEqual(plan.counts, {'already-published':1,'outside-window':1,'publication-hold':1});
  assert.equal(plan.archived[1].attempts,3);
  assert.equal(state.pending.length,5);
  assert.equal(planWorldQueue({state,previous:[],selected:[{...outside,sourceMode:'major-media'}],ledger,now}).pending.length,3);
});

function factReview(ids,accountReady=true) {
  const approvedIds=accountReady?ids:[];
  return Response.json({success:true,accountReady,approvedIds,
    counts:{checked:ids.length,automatic:approvedIds.length,manual:0,source:0,sensitive:0,review:0,
      account:ids.length-approvedIds.length},
    tickets:approvedIds.map(id=>({id,ticket:'test-ticket-'+id}))});
}

test('failed or missing daily allowance and an unverified engine never reach generation', async t => {
  const apply = await configuredTranslator(t, '1');
  for (const engine of ['codex','openai_complimentary']) {
    const calls = [];
    const m=t.mock.method(globalThis,'fetch',async url=>{
      calls.push(url);
      if(url.endsWith('/health'))return Response.json({ok:true,provider:'codex_app_server',engine,capabilities:['filter-approved-v1']});
      if(url.endsWith('/filter-approved'))return factReview(['0'],false);
      throw Error('not allowed');
    });
    const report=await apply([source('x')],{cache:options.cache,allowPartial:true,maxFallbackTexts:0});
    assert.equal(report.stopReason,engine==='codex'?'complimentary-preflight-unavailable':'account-check-required');
    assert.equal(calls.length,engine==='codex'?1:2);
    m.mock.restore();
  }
});

test('do not split, repeat or continue a rejected or ambiguous translation batch', async t=>{
  const apply = await configuredTranslator(t, '1');
  for(const failure of ['http','connection','malformed']){
    let requests=0;
    const m=t.mock.method(globalThis,'fetch',async(url,init)=>{
      if(url.endsWith('/health'))return Response.json({ok:true,provider:'codex_app_server',engine:'openai_complimentary',capabilities:['filter-approved-v1']});
      if(url.endsWith('/filter-approved'))return factReview(JSON.parse(init.body).items.map(a=>a.id));
      assert.equal(JSON.parse(init.body).metadata.facts_only,true);
      assert.ok(JSON.parse(JSON.parse(init.body).source_text).items.every(item=>item.worldTicket));
      requests++;
      if(failure==='connection')throw new TypeError('connection lost');
      return failure==='http'?new Response('',{status:429}):Response.json({success:true,items:[]});
    });
    const records=Array.from({length:24},(_,i)=>source(i));
    const reviewRequired=new Set();
    const result=await apply(records,{cache:options.cache,reviewRequired,allowPartial:true,maxFallbackTexts:0});
    assert.equal(reviewRequired.size,20);
    await apply(records.slice(0,20),{cache:options.cache,reviewRequired,allowPartial:true,maxFallbackTexts:0});
    assert.equal(requests,1);
    assert.equal(result.updated,0);
    assert.equal(result.stopReason,'request-reconciliation-required');
    assert.equal(result.checked,20);
    assert.equal(result.skipped,4);
    assert.equal(settleTranslations(records,[],[],{now}).pending.length,24);
    m.mock.restore();
  }
});

test('when the original repeats, preserve distinct cached headline and synopsis on the next run', async () => {
  const saved = { ...translated('shared'), originalSummary: 'Title shared',
    japanesePostEditProvider: 'test', japanesePostEditEngine: 'openai_complimentary', japanesePostEditModel: 'gpt-6.1-sol' };
  const next = { ...source('shared'), originalSummary: saved.originalSummary };
  const requests = [];
  await applyTranslations([next], { cache: createTranslationCache([saved], 'test'), fallbackOnly: true,
    translate: async () => requests.push('google'), postEdit: async () => requests.push('api') });
  assert.deepEqual(requests, []);
  assert.equal(next.title, saved.title);
  assert.equal(next.summary, saved.summary);
  assert.equal(next.japanesePostEditModel, saved.japanesePostEditModel);
});

test('reject source-specific mistranslations only, preserve valid Japanese', async () => {
  const { translationReviewReason, polishJapaneseWithSource } = await import('../src/lib/world-translation.mjs');
  for (const [original, invalid, valid] of [
    ['CAN de football des sourds', 'デフサッカーができる', 'デフサッカーのCAN'],
    ['BATOD, BDA, Signature, NDCS', 'BDA、署名、NDCS', 'BDA、Signature、NDCS'],
    ['الفرات تطلق نشرة الثامنة', 'アル・フラト氏は第8報を発行', '8時のニュースを開始'],
    ['수어 통역과 김장체험', '手語通訳で虚門、キムギョン味付け', '手話通訳付きキムジャン体験'],
  ]) {
    assert.ok(translationReviewReason(original, invalid));
    assert.equal(translationReviewReason(original, valid), null);
  }
  assert.equal(translationReviewReason('Petition for signatures', '署名を呼びかける'), null);
  assert.equal(polishJapaneseWithSource('哽咽落淚', '涙で窒息'), '涙で言葉を詰まらせる');
  assert.equal(polishJapaneseWithSource('事件', '窒息'), '窒息');
});

test('source dates block known conflicts, changed dates and mass timestamps without purging uncertain archives',async()=>{
  const {articleDate}=await import('../scripts/world-source-dates.mjs');
  const {publicReviewGroups}=await import('../src/lib/world-review-priority.mjs');
  const base={...translated('https://news.google.com/rss/articles/example12345'),sourceMode:'regional-fresh',
    sourceUrl:'https://patrimonioculturale.regione.emilia-romagna.it',
    publishedAt:'2026-11-16T08:00:00.000Z',originalTitle:'Il visitatore sordo: strategie comunicative per una reale inclusione nei luoghi della cultura'};
  assert.equal(articleDate(base),'conflict');
  assert.equal(articleDate({...base,publishedAt:'2026-11-09T08:00:00.000Z'}),'confirmed');
  const rows=Array.from({length:20},(_,i)=>({...base,id:base.id+i,sourceUrl:'https://www.bbc.com',
    originalTitle:'City council launches sign language training '+i,originalSummary:'City council launches sign language training '+i}));
  const stamp=Date.parse('2026-11-17T09:00:00Z');
  const plan=planWorldQueue({state:{pending:[]},previous:[base,rows[0]],selected:[base,...rows],now:stamp});
  assert.deepEqual(plan.fresh,[]);assert.deepEqual(plan.retained,[rows[0]]);
  assert.equal(plan.dateChecks.batch,20);assert.equal(plan.dateChecks.conflict,1);
  const changed={...rows[0],publishedAt:'2026-11-17T08:00:00Z'};
  assert.equal(planWorldQueue({state:{pending:[]},previous:[rows[0]],selected:[changed],now:stamp}).dateChecks.changed,1);
  const groups=publicReviewGroups([rows[0],{...rows[0],id:'other'}, {...rows[1],topicLabel:'医療・補聴'}],stamp);
  assert.equal(groups.length,1);assert.equal(groups[0].keys.length,2);
  assert.doesNotMatch(JSON.stringify(groups),/City|language|https/);
});

test('confirmed Sol capacity hold permits a later retry without discarding uncertain submissions',async t=>{
  const apply=await configuredTranslator(t,'1');
  let requests=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if (String(url).startsWith('https://translate.googleapis.com/')) return new Response('',{status:429});
    if (String(url).endsWith('/health')) return Response.json({ok:true,provider:'codex_app_server',
      engine:'openai_complimentary',capabilities:['filter-approved-v1']});
    if (String(url).endsWith('/filter-approved')) return factReview(['0']);
    requests++;
    return Response.json({success:false,engine:'openai_complimentary',submissionState:'not-sent',deferReason:'verified-free-headroom'});
  });
  const reviewRequired=new Set();
  const result=await apply([source('capacity')],{cache:createTranslationCache([],'test'),pause:async()=>{},allowPartial:true,reviewRequired});
  assert.equal(requests,1);assert.equal(result.stopReason,'verified-free-headroom');
  assert.equal(result.checked,0);assert.equal(result.updated,0);assert.equal(reviewRequired.size,0);
});
