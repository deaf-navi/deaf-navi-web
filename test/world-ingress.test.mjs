import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQueryJobs,collectWorldFeeds,parseItems,WORLD_DIRECT_FEEDS} from '../src/world-curate.mjs';
import {evaluateSources,priorityOf} from '../ops/world/performance.mjs';
import {directSource,projectNotice} from '../src/lib/world-auto.mjs';
import {planSearch} from '../src/lib/world-search.mjs';
import {selectStories} from '../ops/world/select.mjs';
import {storyKey} from '../src/lib/world-queue.mjs';

const now=Date.parse('2026-12-29T07:00:00Z');
const previous=[{originalTitle:'Unrelated previous headline',originalSummary:'Unrelated previous headline',id:'previous',publishedAt:'2026-01-02T00:00:00.000Z'}];
const select=(all,rest={})=>selectStories({all,previous,ledger:{entries:[]},published:{},now,...rest});
const sample=(i,title,path,date='2026-12-28T01:00:00Z')=>{
  const job=WORLD_DIRECT_FEEDS[i],url=new URL(path,job.url).href;
  const xml='<item><title>'+title+'</title><link>'+url+'</link><pubDate>'+date+'</pubDate><description>PRIVATE</description></item>';
  return parseItems(xml,job,now)[0];
};
const br=sample(15,'Prefeitura oferece curso de Libras','/social/prefeitura-oferece-curso-de-libras/');
const es=sample(13,'Accesibilidad en lengua de signos','/accesibilidad-en-lengua-de-signos/');
const uk=sample(10,'Deaf football championship opens','/deaf-football-championship-opens/');
test('fresh search changes locality and terms without more queries or article-derived strings',()=>{
  const jobs=buildQueryJobs(now), google=jobs.filter(a=>a.sourceMode!=='official-feed');
  assert.equal(WORLD_DIRECT_FEEDS.length,34);
  assert.equal(google.length,324);
  assert.equal(new Set(jobs.map(j=>j.url)).size,jobs.length);
  assert.equal(planSearch(google).length,132);
  const recent=google.filter(a=>a.sourceMode.endsWith('-fresh'));
  assert.equal(recent.length,36);
  for(const j of recent){
    const q=new URL(j.url).searchParams.get('q');
    assert.equal(q,j.query+' when:14d');
    assert.doesNotMatch(q,/cochlear|hearing loss|hearing aid|implant|undefined/i);
  }
  for(const code of ['TW','KR','FR','BR','MX'])assert.ok(recent.some(j=>j.sourceMode==='major-media-fresh'&&new URL(j.url).searchParams.get('gl')===code));
  assert.ok(google.some(j=>!recent.includes(j)&&/cochlear/.test(j.query)));
});

import {programmeOnly} from '../src/lib/world-headline.mjs';
test('the broadcast masthead does not turn general news into sign-language news',()=>{
  const a={...br,sourceUrl:'https://news.pts.org.tw/',sourceMode:'major-media-fresh'};
  for(const t of ['20261228 公視手語新聞｜市府公布預算','公視手語天氣預報｜明天降雨',
     '公視手語新聞 | 市政府公布預算','手語新聞：市府公開預算','國際體育消息｜公視手語新聞',
     '公視手語新聞｜手語天氣預報','20261228 公視手語新聞 晚間版｜城市發布預算',
     '20261228 公視AB手語天氣報導｜市區連日降雨','20261228 公視手語新聞']){
    const b={...a,originalTitle:t,originalSummary:t};
    assert.equal(programmeOnly(b),true,t);
    assert.equal(select([b]).fresh.length,0);
  }
  for(const t of ['公視手語新聞｜博物館提供手語服務','市議會通過手語法','公共圖書館提供手語服務｜手語新聞'])
    assert.equal(programmeOnly({...a,originalTitle:t}),false,t);
  assert.equal(programmeOnly({...a,sourceUrl:a.sourceUrl+'other',originalTitle:'手語新聞｜市府公開預算'}),false);
});
test('new publishers need title-bound links and can only enter the private direct route',()=>{
  for(const a of [br,es,uk]){
    assert.equal(a.originalTitle,a.originalSummary);
    assert.ok(directSource(a,now).article);
    assert.equal(projectNotice(a,now).reason,'source');
    assert.equal(select([a]).selection.priority,1);
    for(const id of [a.id+'?name=private',a.id+'#fragment',a.id+'more',a.id.replace('https://','https://other.'),a.sourceUrl+'unrelated-title/'])
      assert.equal(directSource({...a,id},now).reason,'link');
  }
  const edge=now-45*86400000;
  assert.ok(sample(10,uk.originalTitle,'/news/',new Date(edge).toISOString()));
  assert.equal(sample(10,uk.originalTitle,'/news/',new Date(edge-1).toISOString()),undefined);
  const dated=sample(16,uk.originalTitle,'/2026/12/28/deaf-football-championship-opens/');
  assert.ok(directSource(dated,now).article);
  assert.equal(directSource({...dated,id:dated.id.replace('/28/','/26/')},now).reason,'link');
  for(const t of ['Deaf Smith County football','Tone-deaf football championship','Conference agenda','Salário de mil libras esterlinas']){
    assert.equal(sample(15,t,'/social/news/'),undefined);
  }
  const bad=sample(10,'Deaf patient treatment services','/deaf-patient-treatment-services/');
  assert.equal(select([bad]).fresh.length,0);
  assert.equal(select([bad]).selection.reasons.medical,1);
});
test('hold, previous, expired route or a changed publication date cannot be outvoted by a better-ranked copy',()=>{
  const alias={...br,id:'https://example.org/report',sourceMode:'regional-fresh',sourceUrl:'https://example.org',sourcePriority:100};
  for(const all of [[br,alias],[alias,br]]){
    assert.deepEqual(select(all).fresh.map(x=>x.id),[br.id]);
    assert.equal(select(all).selection.duplicates,1);
    for(const state of [{previous:[alias]},{queued:[alias]},{published:{[storyKey(alias)]:alias.publishedAt}},
      {ledger:{entries:[{id:alias.id,status:'held',reason:'private'}]}}]){
      assert.equal(select(all,state).fresh.length,0);
    }
  }
  assert.equal(select([br],{queued:[{...br,publishedAt:'2026-12-22T00:00:00.000Z'}]}).fresh.length,0);
  assert.throws(()=>select([br],{previous:[]}));
  const {selection}=select([es,uk,br,alias]);
  assert.equal(selection.priorityWeek,3);
  assert.equal(selection.seen,selection.fresh+selection.skippedFeeds+selection.blocked+selection.duplicates+selection.overflow);
  assert.doesNotMatch(JSON.stringify(selection),/https:|Libras|Deaf|PRIVATE/);
});
test('a specialty route cannot claim the same article twice, or reset its date',()=>{
  const extra=sample(17,uk.originalTitle,uk.id);
  assert.ok(extra);
  const general=select([extra,uk]);
  assert.equal(general.fresh.length,1);
  assert.equal(general.performance.counts[10].recent,1);
  assert.equal(general.performance.counts[17].recent,0);
  assert.equal(general.performance.coverage[17].week,1);
  assert.equal(general.performance.coverage[17].exclusiveWeek,0);
  assert.equal(select([extra,{...uk,publishedAt:new Date(now).toISOString()}]).fresh.length,0);
  assert.equal(select([extra],{queued:[uk]}).fresh.length,0);
  const k=storyKey(uk), day=86400000, at=Date.parse(uk.publishedAt);
  const repeat=(time,deliveredAt)=>evaluateSources({history:general.performance.records,
    observations:[extra,uk],selected:new Set(),now:time,delivered:{[k]:deliveredAt}});
  const verified=repeat(at+8*day,at+7*day);
  assert.equal(verified.counts[10].published,1);
  assert.equal(verified.counts[10].recent,1);
  assert.equal(verified.counts[10].closed,1);
  assert.ok(priorityOf(uk,verified.counts)>priorityOf(extra,verified.counts));
  assert.equal(repeat(at+8*day,at+7*day+1).counts[10].published,0);
  assert.equal(repeat(at+7*day,at+day).counts[10].closed,0);
  assert.equal(repeat(at+31*day,at+day).counts[10].recent,0);
  assert.doesNotMatch(JSON.stringify(verified),/https:|football|Deaf/);
});
test('same host feed cooldown applies across channels without blocking other sites',async()=>{
  const jobs=[10,17,18,11].map(i=>WORLD_DIRECT_FEEDS[i]);
  const calls=[];
  const result=await collectWorldFeeds(jobs,async u=>{
    calls.push(u);return new Response('',{status:429,headers:{'retry-after':'7200'}});
  },{now:()=>now});
  assert.equal(calls.length,2);
  const after=await collectWorldFeeds(jobs,async u=>{calls.push(u)},{previous:result.state,now:()=>now+7100000});
  assert.equal(calls.length,2);
  assert.ok(after.sourceHealth.direct.every(x=>x.error==='Cooldown'));
});
test('the year route can be assessed privately but no non-public slug or held item is selected',()=>{
  const t='Annual Deaf Sports Awards 2026';
  const a=sample(10,t,'/deaf-sports-awards-2026/');
  assert.equal(select([a]).fresh.length,1);
  assert.equal(select([{...a,id:a.id+'some-name/'}]).fresh.length,0);
  assert.equal(select([a],{ledger:{entries:[{id:a.id,status:'held'}]}}).fresh.length,0);
});
test('an apparent feed with a hidden HTML link after the XML cannot seed a category',async()=>{
  const jobs=[WORLD_DIRECT_FEEDS[17]];
  const xml='<rss><channel><item><link>https://ukdeafsport.org.uk/deaf-sports-news/</link>'+
    '<title>Deaf sports news</title><pubDate>'+new Date(now-60000).toUTCString()+'</pubDate></item>'+
    '</channel></rss><div style="position:absolute;left:-9999px"><a href="https://example.org/">other</a></div>';
  const result=await collectWorldFeeds(jobs,async()=>new Response(xml),{now:()=>now});
  assert.equal(result.sourceHealth.direct[0].error,'InvalidFeed');
  assert.equal(result.all.length,0);
});

import {headlineShape,targetParts} from '../src/lib/world-headline.mjs';
import {intake} from '../ops/world/select.mjs';

test('Acre has a separate stable index and requires a fresh canonical first-party path',()=>{
  const title='Prefeitura oferece curso de Libras';
  const story=sample(25,title,'/prefeitura-oferece-curso-de-libras/');
  assert.ok(story);
  assert.equal(story.sourceUrl,'https://agencia.ac.gov.br/');
  assert.ok(directSource(story,now).article);
  assert.equal(directSource({...story,id:story.id+'?copy'},now).reason,'link');
  assert.equal(directSource({...story,publishedAt:new Date(now-604800001).toISOString()},now).reason,'date');
  assert.equal(sample(25,title,'https://other.invalid/feed'),undefined);
  assert.equal(select([story],{unverified:new Set([story.sourceName])}).fresh.length,0);
  const result=select([story]);
  const note=result.evidence[storyKey(story)];
  assert.equal(note.priority,0);
  assert.equal(note.sourceCheck,'verified');
  assert.equal(note.timestamp,'instant');
  assert.equal(note.topic,story.topic);
  assert.equal(note.feed,25);
  assert.equal(note.week,true);
  assert.equal(note.reason,'candidate');
  assert.equal(result.selection.intakeCounts.candidate,1);
  assert.ok(!JSON.stringify(note).includes(title));
  assert.equal(select([story],{queued:[story]}).fresh.length,0);
});
test('a dated signed programme is not evidence for unrelated stories',()=>{
  const x={...br,sourceMode:'major-media-fresh',sourceUrl:'https://news.pts.org.tw',
    originalTitle:'20261228 手語新聞｜市政府公開預算',originalSummary:'20261228 手語新聞｜市政府公開預算'};
  assert.equal(intake(x,now).reason,'programme');
  assert.equal(select([x]).fresh.length,0);
  const title='20261228 公共手語服務｜大學手語教育';
  const y={...x,originalTitle:title,originalSummary:title};
  const shape=headlineShape(y);
  assert.equal(shape.parts.length,2);
  assert.equal(targetParts(shape,'20261228 公共手話サービス｜大学の手話教育').length,2);
  assert.equal(targetParts(shape,'20261228 公共手話サービス'),null);
  assert.equal(targetParts(shape,'20261227 公共手話サービス｜大学の手話教育'),null);
  assert.equal(targetParts(shape,'20261228 公共手話サービス｜手話教育09012345678'),null);
  for(const patch of [{sourceUrl:x.sourceUrl+'.invalid'},{publishedAt:'2026-12-28'},
    {publishedAt:'2026-12-27T23:59:59.000Z'},{originalTitle:title.replace('1228','0230')}])
    assert.equal(headlineShape({...y,...patch}).reason,'date');
  assert.equal(headlineShape({...y,originalTitle:title.replace('｜','｜｜')}).reason,'format');
});
