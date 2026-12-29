import test from 'node:test';
import assert from 'node:assert/strict';
import {buildQueryJobs,parseItems,WORLD_DIRECT_FEEDS} from '../src/world-curate.mjs';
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
  assert.equal(WORLD_DIRECT_FEEDS.length,17);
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
