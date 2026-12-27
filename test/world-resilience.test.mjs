import test from 'node:test';
import assert from 'node:assert/strict';
import { collectWorldFeeds, WORLD_DIRECT_FEEDS, applyTranslations } from '../src/world-curate.mjs';
import { createTranslationCache } from '../src/lib/world-translation.mjs';
import { isHardNoiseWorldText } from '../src/lib/world-relevance.mjs';
import { readOfficialFeed } from '../src/lib/world-feeds.mjs';
import { enrichNewsThumbnails } from '../src/lib/news-thumbnails.mjs';
import { parseItems } from '../src/world-curate.mjs';
import { assessWorld } from '../scripts/report-news-collection.cjs';
import reportTranslations from '../scripts/report-world-translation.cjs';

const start = Date.parse('2026-12-28T00:00:00Z');
const hour = 3600000;
const sources = [0,6,7].map(i=>WORLD_DIRECT_FEEDS[i]);
const feed = sources[0];
const link = src => new URL('/example/story/?foo=1&bar=2',src.url).href;
const xml = (src, time=start-hour) => '<rss><channel><item><title>Deaf students &amp; sign language classes</title><link>'
  + link(src).replaceAll('&','&amp;') + '</link><pubDate>' + new Date(time).toUTCString()
  + '</pubDate><description>do not persist this field</description></item></channel></rss>';
const request = async url => new Response(xml({url}),{headers:{etag:'"v1"','last-modified':new Date(start-hour).toUTCString()}});
const run = (handler,previous,time=start) => collectWorldFeeds(sources,handler,{previous,now:()=>time});

test('three affected publishers: keep only accepted public fields on 202/HTML, never turn stale data into a success',async()=>{
  const first = await run(request);
  assert.equal(first.all.length,3);
  assert.doesNotMatch(JSON.stringify(first.state),/do not persist/);
  const failed = await run(async url=>url===sources[2].url
    ? new Response('<html>not RSS</html>') : new Response(null,{status:202}),first.state,start+hour);
  assert.equal(failed.all.length,3);
  assert.equal(failed.liveCount,0);
  const calls=[];
  await enrichNewsThumbnails(failed.all,{skipOrigins:sources.map(src=>new URL(src.url).origin),
    fetchResource:async url=>calls.push(url)});
  assert.equal(calls.length,0);
  assert.deepEqual(failed.all.map(x=>x.id),first.all.map(x=>x.id));
  assert.deepEqual(failed.sourceHealth.direct.map(d=>d.error),['AcceptedButNotReady','AcceptedButNotReady','HTML']);
  for (const d of failed.sourceHealth.direct) {
    assert.equal(d.accepted,null);
    assert.equal(d.reused,1);
    assert.equal(Date.parse(d.lastVerifiedAt),start);
  }
  const expired=await run(async()=>new Response('',{status:503}),failed.state,start+49*hour);
  assert.equal(expired.all.length,0);
  assert.ok(expired.sourceHealth.direct.every(d=>d.reused===0&&d.failures===2));
});

test('accept a publisher XML comment after RSS while rejecting an appended HTML response',async()=>{
  const from = suffix => readOfficialFeed(feed, async()=>new Response(xml(feed)+suffix), parseItems, {now:()=>start});
  assert.equal((await from('\n<!-- cached\n by publisher -->\n<!-- footer -->')).result.accepted,1);
  assert.equal((await from('<!-- cached --><html>error</html>')).result.error,'InvalidFeed');
  assert.equal((await from('<!-- incomplete')).result.accepted,null);
});

test('revalidate 304 only with cache and validators; recheck age and same-origin at every use',async()=>{
  const first = await run(request);
  const revalidated=await run(async(url,{headers})=>{
    assert.equal(headers['If-None-Match'],'"v1"');
    assert.equal(Date.parse(headers['If-Modified-Since']),start-hour);
    return new Response(null,{status:304});
  },first.state,start+hour);
  assert.ok(revalidated.sourceHealth.direct.every(d=>d.accepted===1&&d.revalidated));
  const missing=await run(async()=>new Response(null,{status:304}));
  assert.ok(missing.sourceHealth.direct.every(d=>d.accepted===null));
  const bad=first.state.feeds[feed.url].items[0];
  bad.id='https://unrelated.invalid/article/';
  assert.equal((await readOfficialFeed(feed,async()=>new Response(null,{status:304}),parseItems,
    {previous:first.state,now:()=>start+hour})).items.length,0);
  bad.id=link(feed);
  bad.publishedAt=new Date(start-45*24*hour).toISOString();
  const aged=await run(async()=>new Response(null,{status:304}),first.state,start+hour);
  assert.equal(aged.sourceHealth.direct[0].accepted,0);
});

test('service wait survives runs without repeat requests, then a valid empty feed clears old entries',async()=>{
  const first=await run(request);
  const down=await run(async()=>new Response(null,{status:429,headers:{'Retry-After':'10800'}}),first.state,start+hour);
  let count=0;
  const waiting=await run(async()=>{count++;return request(feed.url);},down.state,start+2*hour);
  assert.equal(count,0);
  assert.equal(waiting.all.length,3);
  assert.equal(waiting.sourceHealth.direct[0].failures,1);
  const next=await run(async()=>new Response('<rss><channel></channel></rss>'),waiting.state,start+4*hour);
  assert.equal(next.all.length,0);
  assert.deepEqual(next.state.feeds[feed.url].items,[]);
  assert.equal(next.sourceHealth.direct[0].accepted,0);
});

test('one recurring official failure alerts even above the aggregate threshold',()=>{
  const direct=WORLD_DIRECT_FEEDS.map(f=>({sourceName:f.name,accepted:0}));
  direct[0]={sourceName:feed.name,status:202,accepted:null,failures:1,error:'AcceptedButNotReady',reused:1};
  const search={configured:132,planned:132,deferred:0,requested:132,succeeded:132,failed:0,rateLimited:0,
    empty:0,accepted:100,skipped:0,recent:{succeeded:36,planned:36},covered24h:132};
  const check=()=>assessWorld({sourceHealth:{direct,search},checkedAt:new Date(start).toISOString()});
  assert.equal(check().alert,false);
  assert.equal(check().warning,true);
  assert.match(check().lines.join(' '),/Deaf Aotearoa.*202.*保存分 1/);
  direct[0].failures++;
  assert.equal(check().alert,true);
});

const article = (title,sourceUrl='https://publisher.example.org') => ({
  originalTitle:title, originalSummary:title,sourceUrl,
});
const translateOptions = { cache:createTranslationCache([],'test'), pause:async()=>{}, allowPartial:true,
  now:()=>start, postEdit:async()=>({enabled:false,updated:0}) };
const response = text => new Response(JSON.stringify([[[text]]]));
const items = () => [article('한국 수어 교육'),article('수어 통역 교실'),article('Deaf students')];

test('single 429 across a batch and next run, approved fallback remains available, next successful run resets the wait',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(new URL(url).searchParams.get('q'));
    if (calls.length===1) return new Response('',{status:429,headers:{'Retry-After':'10800'}});
    if (calls.length===2) return response('韓国の手話教育\n<<<DEAF_NAVI_WORLD_SPLIT>>>\n手話通訳教室');
    return response('ろう学生');
  });
  const first=await applyTranslations(items(),translateOptions);
  assert.equal(calls.length,1);
  assert.equal(first.fallback.requests,1);
  assert.equal(first.fallback.rateLimited,1);
  assert.equal(first.fallback.deferred,1);
  assert.equal(first.fallback.failures,2);
  assert.equal(Date.parse(first.fallback.retryAt),start+3*hour);
  const held=items();
  const second=await applyTranslations(held,{...translateOptions, google:first.fallback,now:()=>start+hour,
    postEdit:async rows=>{
      rows[0].title=rows[0].summary='韓国の手話教育';
      return {enabled:true,updated:1};
    }});
  assert.equal(second.fallback.requests,0);
  assert.equal(second.fallback.deferred,3);
  assert.equal(second.updated,1);
  assert.equal(calls.length,1);
  const restored=items();
  const delays=[];
  const third=await applyTranslations(restored,{...translateOptions, google:second.fallback,now:()=>start+3*hour,
    pause:async ms=>delays.push(ms)});
  assert.equal(third.fallback.requests,2);
  assert.equal(third.fallback.retryAt,null);
  assert.equal(third.fallback.consecutiveLimits,0);
  assert.equal(third.fallback.deferred,0);
  assert.deepEqual(delays,[1100]);
  assert.deepEqual(restored.map(a=>a.title),['韓国の手話教育','手話通訳教室','ろう学生']);
});

test('malformed separator isolates only the affected batch, then stops on the first refusal',async t=>{
  let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return calls===1 ? response('区切りが壊れた返答') : calls===2 ? response('韓国の手話教育') : new Response('',{status:429});
  });
  const result=items();
  const {fallback}=await applyTranslations(result,translateOptions);
  assert.equal(calls,3);
  assert.equal(result[0].title,'韓国の手話教育');
  assert.equal(result[1].title,'');
  assert.equal(result[2].title,'');
  assert.equal(fallback.consecutiveLimits,1);
  assert.equal(Date.parse(fallback.retryAt),start+hour);
  const retry=await applyTranslations(items(),{...translateOptions,google:fallback,now:()=>start+hour});
  assert.equal(Date.parse(retry.fallback.retryAt),start+3*hour);
});

test('originals deduplicate without mixing publishers or losing a previously translated field',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(new URL(url).searchParams.get('q'));
    return response('手話教育');
  });
  const articles=[article('한국 수어 교육'),article('한국 수어 교육'),article('통역 교실','https://other.example.org')];
  await applyTranslations(articles,translateOptions);
  assert.deepEqual(calls,['한국 수어 교육','통역 교실']);
  assert.ok(articles.every(a=>a.title==='手話教育'&&a.summary===a.title));
});

test('an ordinary wired earphone does not consume translation capacity without a hearing-access context',()=>{
  const text='Nuevos audífonos con cable de SKYLRK';
  assert.equal(isHardNoiseWorldText(text),true);
  assert.equal(isHardNoiseWorldText(text+' para personas con pérdida auditiva'),false);
});

test('translation reporting distinguishes the Google limit from the approval gate and updates the existing bot issue',async()=>{
  const calls=[];
  const core={info(){},warning(){},summary:{addHeading(){return this;},addRaw(){return this;},async write(){}}};
  const github={paginate:async()=>[{title:'World translations are pending',number:433,user:{login:'github-actions[bot]'},body:'Pending translations: 3'}],
    rest:{issues:{listForRepo(){},update:async p=>calls.push(p)}}};
  const context={repo:{owner:'test',repo:'site'},serverUrl:'https://github.com',runId:77};
  const state={checkedAt:new Date(start).toISOString(),google:{requests:1,rateLimited:1,requested:2,failures:2,
    deferred:1,reason:'http-429',retryAt:new Date(start+hour).toISOString()},supplement:{updated:0,stopReason:'exact-text-review-required'},
    pending:[{article:{originalTitle:'private-test-text'}}]};
  await reportTranslations({core,github,context},state,state);
  assert.equal(calls[0].issue_number,433);
  assert.match(calls[0].body,/HTTP 429 は 1/);
  assert.match(calls[0].body,/exact-text-review-required/);
  assert.doesNotMatch(calls[0].body,/private-test-text/);
  await reportTranslations({core,github,context},{...state,pending:[]},state);
  assert.equal(calls[1].state,'closed');
});
