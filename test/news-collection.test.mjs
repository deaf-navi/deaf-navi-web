import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildQueryJobs, collectWorldFeeds, WORLD_DIRECT_FEEDS } from '../src/world-curate.mjs';
import { collectSearch, planSearch } from '../src/lib/world-search.mjs';

const start = Date.parse('2026-12-27T06:10:00+09:00');
const queries = (when = start) => buildQueryJobs(when).filter(j => j.sourceMode !== 'official-feed');
const fresh = j => j.sourceMode.endsWith('-fresh');
const ok = () => new Response('<rss><channel></channel></rss>');
function clock(at = start) {
  return { now: () => at, sleep: async ms => { at += ms; } };
}

test('every slot keeps all recent queries, three successful slots cover the whole catalogue', async () => {
  const visited = new Set();
  const times = [];
  let previous;
  for (let i = 0; i < 3; i++) {
    const when = start + i * 6 * 3600_000;
    const time = clock(when);
    const jobs = queries(when);
    const { search, state } = await collectSearch(jobs, async url => {
      visited.add(url);
      times.push(time.now());
      return ok();
    }, () => [], { previous, ...time });
    assert.equal(search.recent.succeeded, jobs.filter(fresh).length);
    assert.equal(search.planned, 132);
    assert.equal(search.deferred, 192);
    assert.equal(search.configured, search.planned + search.deferred);
    assert.equal(search.requested, search.succeeded + search.failed);
    assert.equal(search.skipped, 0);
    assert.equal(search.empty, 132);
    assert.ok(!JSON.stringify(state).includes('https://'));
    previous = state;
  }
  assert.deepEqual(visited, new Set(queries().map(j => j.url)));
  assert.ok(times.slice(1).every((t,i) => t - times[i] >= 1000));
});

test('17 successes then HTTP 429 stops the very next request, keeps official feeds and honours Retry-After across runs', async () => {
  const time = clock();
  const calls = [];
  const jobs = queries();
  const { sourceHealth: { search, direct }, state } = await collectWorldFeeds(
    [...jobs, WORLD_DIRECT_FEEDS[0]], async url => {
      if (url === WORLD_DIRECT_FEEDS[0].url) return ok();
      calls.push(url);
      return calls.length === 18 ? new Response('', {status:429,headers:{'Retry-After':'25200'}}) : ok();
    }, time);
  assert.equal(direct[0].accepted,0);
  assert.equal(search.succeeded, 17);
  assert.equal(search.rateLimited, 1);
  assert.equal(calls.length, 18);
  assert.equal(search.skipped, 114);
  assert.equal(search.deferred, 192);
  assert.equal(search.recent.succeeded, 17);
  const during = await collectSearch(jobs, async () => assert.fail('cooldown'), () => [], { previous:state, ...clock(start+6*3600_000) });
  assert.equal(during.search.requested, 0);
  assert.equal(during.search.stopReason, 'cooldown');
  assert.equal(during.search.skipped, 132);
  const next = planSearch(queries(start + 12*3600_000), during.state);
  assert.deepEqual(new Set(next.slice(0,19).map(x=>x.url)), new Set(jobs.slice(17,36).map(x=>x.url)));
});

test('history continues after interruption, keeping the blocked query in the next batch', async () => {
  const jobs = queries();
  const calls = [];
  const { state } = await collectSearch(jobs, async url => {
    calls.push(url);
    return calls.length === 60 ? new Response('', {status:429}) : ok();
  }, () => [], clock());
  const next = planSearch(jobs, state).map(x=>x.url);
  assert.ok(next.includes(calls.at(-1)));
  assert.ok(calls.slice(36,-1).every(url=>!next.includes(url)));
});

test('reject 200 HTML, preserve valid empty feeds, stop on denial, and keep work within budget', async () => {
  const responses = [new Response('<html>busy</html>'), ok(), new Response('',{status:403})];
  const {search} = await collectSearch(queries(), async () => responses.shift(), () => [], clock());
  assert.equal(search.succeeded,1);
  assert.equal(search.empty,1);
  assert.equal(search.failed,2);
  assert.equal(search.requested,3);
  assert.equal(search.stopReason,'http-403');
  const time=clock();
  const slow=await collectSearch(queries(),async()=>{await time.sleep(18000);return ok();},()=>[],time);
  assert.equal(slow.search.stopReason,'budget');
  assert.ok(slow.search.skipped>0);
});

import { recordDirectDenials } from '../src/curate.mjs';
import { enrichNewsThumbnails } from '../src/lib/news-thumbnails.mjs';
import reports from '../scripts/report-news-collection.cjs';

test('the Search circuit also suppresses Google thumbnail requests', async () => {
  const attempts = [];
  const t = await enrichNewsThumbnails([{ id:'https://news.google.com/rss/articles/fixture' }], {
    googleStopped:true, fetchResource:async url=>attempts.push(url),
  });
  assert.deepEqual(attempts,[]);
  assert.equal(t.deferred,1);
  assert.equal(t.googleStopped,true);
});

test('HTTP-date, three server failures and period coverage are counted separately', async () => {
  const jobs=queries();
  const future=start+2*3600_000;
  const {search} = await collectSearch(jobs,async()=> new Response('',{status:503,
    headers:{'Retry-After':new Date(future).toUTCString()}}),()=>[],clock());
  assert.equal(search.retryAt,new Date(future).toISOString());
  assert.equal(search.rateLimited,0);
  const {search:down}=await collectSearch(jobs,async()=>new Response('',{status:502}),()=>[],clock());
  assert.equal(down.stopReason,'consecutive-errors');
  assert.equal(down.failed,3);
  const {search:late}=await collectSearch(jobs,ok,()=>[{}],{...clock(start+90000_000),previous:{firstCheck:start}});
  assert.equal(late.warmingUp,false);
  assert.equal(late.covered24h,132);
});

function sample(changes={}) {
  return {checkedAt:new Date(start).toISOString(),sourceHealth:{
    direct:WORLD_DIRECT_FEEDS.map(()=>({status:200,accepted:0})),
    search:{configured:324,planned:132,deferred:192,requested:132,succeeded:132,failed:0,
      recent:{succeeded:36,planned:36},accepted:24,empty:108,rateLimited:0,skipped:0,
      covered24h:132,warmingUp:true,...changes}}};
}
const limited = sample({requested:18,succeeded:17,failed:1,skipped:114,rateLimited:1,empty:3,
  recent:{succeeded:17,planned:36},stopReason:'http-429',covered24h:17});

test('World detects missed recent and daily coverage, excluding intentional rotation',()=>{
  assert.equal(reports.assessWorld(sample()).warning,false);
  for (const data of [limited,sample({accepted:0}),sample({warmingUp:false}),
    sample({recent:{succeeded:35,planned:36},succeeded:131,failed:1}),
    sample({requested:99,succeeded:99,skipped:33})]) {
    assert.equal(reports.assessWorld(data).alert,true);
  }
  const partial=reports.assessWorld(sample({succeeded:131,failed:1}));
  assert.equal(partial.alert,false);
  assert.equal(partial.warning,true);
  assert.throws(()=>reports.assessWorld(sample({planned:0})));
});

function domestic(denials=[], previous) {
  const direct={requested:42,succeeded:42-denials.length,failed:denials.map(sourceName=>({sourceName,status:403}))};
  recordDirectDenials(direct,previous?.quality.sourceHealth.direct);
  return {generatedAt:new Date(start).toISOString(),quality:{sourceHealth:{direct,discovery:{requested:43,succeeded:43,failed:[]}}}};
}

test('403 is counted per source across generations and clears after an observed success',()=>{
  const name='全通研NOW!!';
  const first=domestic([name]);
  const second=domestic([name,'other'],first);
  const third=domestic([name],second);
  assert.equal(reports.assessDomestic(first).warning,true);
  assert.equal(reports.assessDomestic(second).alert,false);
  assert.equal(reports.assessDomestic(third).alert,true);
  assert.equal(reports.assessDomestic(domestic(['other'],third)).alert,false);
  assert.equal(reports.assessDomestic(domestic([name],domestic([],third))).alert,false);
});

function harness(){
  const calls=[], issues=[], logs=[];
  const actions={listForRepo(){},create:async p=>{
    calls.push(p);
    issues.push({...p,number:23,user:{login:'github-actions[bot]'}});
  },update:async p=>calls.push(p)};
  const core={info:m=>logs.push(m),warning:m=>logs.push(m),
    summary:{addHeading(){return this;},addRaw(m){logs.push(m);return this;},async write(){}}};
  const github={rest:{issues:actions},paginate:async()=>issues};
  const context={repo:{owner:'test',repo:'site'},serverUrl:'https://github.com',runId:42};
  return {github,context,core,issues,calls,logs};
}

test('only monitor-created issues are updated or closed, never on incomplete recovery',async()=>{
  const h=harness();
  const title='Worldニュースの取得不足';
  h.issues.push({title,number:1,user:{login:'admin'},body:'other'}, {title,number:2,user:{login:'github-actions[bot]'},body:'other'});
  await reports.report(h,true,limited);
  assert.equal(h.calls[0].title,title);
  assert.match(h.calls[0].body,/17\/132.*17\/36/);
  assert.match(h.calls[0].body,/未実施 114/);
  assert.match(h.calls[0].body,/actions\/runs\/42/);
  await reports.report(h,true,limited);
  assert.equal(h.calls[1].issue_number,23);
  await reports.report(h,true,sample({failed:1,succeeded:131}));
  assert.equal(h.calls.length,2);
  await reports.report(h,true,sample());
  assert.equal(h.calls[2].issue_number,23);
  assert.equal(h.calls[2].state,'closed');
  const d=harness();
  const z=['全通研NOW!!'];
  const first=domestic(z);
  await reports.report(d,false,first);
  assert.equal(d.calls.length,0);
  await reports.report(d,false,domestic(z,domestic(z,first)));
  assert.match(d.calls[0].body,/全通研NOW!!.*403.*3 回/);
  await reports.report(d,false,domestic());
  assert.equal(d.calls[1].state,'closed');
  d.github.paginate=async()=>{throw Error('denied');};
  await assert.rejects(reports.report(d,false,first),/denied/);
});

test('only successful publishers report, including preserved World snapshots and rebuilds',async()=>{
  for(const edition of ['curate-world','curate']){
    const file=await readFile(new URL('../.github/workflows/'+edition+'.yml',import.meta.url),'utf8');
    const steps=file.split(/\r?\n +\- name: /);
    const publish=steps.find(s=>s.startsWith('Commit & push'));
    assert.match(publish,/id: publish/);
    if(edition==='curate-world'){
      assert.equal(publish.match(/git add \.state\/world-collection.json/g).length,2);
      assert.match(publish,/cp \.state\/world-collection.json "\$RUNNER_TEMP"\//);
      assert.match(publish,/cp "\$RUNNER_TEMP"\/world-collection.json .state\//);
    }
    const report=steps.find(s=>s.includes('report-news-collection.cjs'));
    assert.match(report,/steps.publish.outcome == 'success' && github.ref == 'refs\/heads\/main'/);
    assert.match(report,/continue-on-error: true/);
    assert.ok(report.includes('core }, '+(edition==='curate-world')+');'));
  }
});
