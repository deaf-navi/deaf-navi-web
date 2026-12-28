import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runDiscoveryReview,candidateDisposition,matchesPublishedCandidate} from '../scripts/discovery-review.mjs';
import {evidenceHash,prepareReviewItem} from '../scripts/curation-review-contract.mjs';
import {discoverLinks,runSourceDiscovery} from '../scripts/source-discovery.mjs';

test('a watched cafe page retains its new revision when linked by another source',async t=>{
  const stateDir=await mkdtemp(join(tmpdir(),'dn-rolling-'));
  t.after(()=>rm(stateDir,{recursive:true,force:true}));
  const sources=[{id:'news',url:'https://example.org/'},{id:'salon',url:'https://example.org/cafe',watchPage:true,discoveryGroup:'cafe'}];
  let day=Date.parse('2026-12-22T00:10Z'),body='12月 手話カフェ',requests=0;
  const scan=async ()=>{
    await runSourceDiscovery({stateDir,sources,now:day,fetchResource:async url=>{
      requests++;
      return {status:200,headers:{'content-type':'text/html'},text:url===sources[0].url?'<a href="/cafe">12月の手話カフェ開催</a>':body};
    }});
    return JSON.parse(await readFile(join(stateDir,'curation-discovery.json'),'utf8')).reviewQueue;
  };
  const first=await scan();
  assert.equal(first.length,1);
  assert.equal(first[0].discoveryGroup,'cafe');
  assert.equal(first[0].reason,'rolling-source-body-review-required');
  body='1月 手話カフェ';
  assert.deepEqual(await scan(),first);
  assert.equal(requests,2);
  day+=86400000;
  const second=await scan();
  assert.equal(second[0].firstSeenAt,first[0].firstSeenAt);
  assert.notEqual(second[0].documentHash,first[0].documentHash);
  assert.equal(second[0].publicationApproved,false);
});

test('accessible poster links and concise sign cafe titles are leads, not publication evidence',()=>{
  const source={id:'art',url:'https://example.org/',restrictCandidatePaths:true,candidatePathPrefixes:['/news/']};
  const html='<a href="/news/1"><img alt="手話サロン"></a><a href="/news/2" aria-label="手話通訳付き展示ツアー">詳細</a>'+
    '<a href="/news/3">字幕上映</a><a href="/news/4">一般のカフェ</a><a href="/news/5">手話カフェ</a>'+
    '<a href="https://other.org/news/6"><img alt="手話付きワークショップ"></a><a href="/other/">手話べり</a>'+
    '<a href="/news/7?sid=999">手話カフェ</a><a href="/news/8">手話カフェ</a>';
  const links=discoverLinks(html,source,['https://example.org/news/8']);
  assert.deepEqual(links.map(x=>x.title),['手話サロン','手話通訳付き展示ツアー','字幕上映','手話カフェ']);
  assert.ok(links.every(x=>x.status==='unverified-candidate'&&!x.publicationApproved&&!x.reviewedAt));
});
import {prepareCurationReview} from '../scripts/prepare-curation-review.mjs';
import {eventResearchStatus} from '../scripts/event-research-status.mjs';
const now=Date.parse('2026-10-22T01:00:00Z');
const text='手話交流会を開催します。開催日 2026年11月14日。会場 市民会館。';
const target={kind:'event',recordId:'candidate-1',title:'地域の交流企画',sourceUrl:'https://example.org/events/1',officialVerified:true,sourceMode:'html',
  sharingReviewedAt:'2026-10-22T00:00:00Z',approvedDocumentHash:evidenceHash(text),fragments:[text]};
const prepare=async targets=>({tasks:targets.map(t=>({...t,text,sourceTextHash:evidenceHash(text),sourceDocumentHash:evidenceHash(text),retrievedAt:new Date(now).toISOString()})),exceptions:[]});
const generate=async items=>({model:'gpt-6.1-sol',items:items.map(item=>({id:item.id,relevance:'yes',contentType:'announcement',evidence:'手話交流会を開催します。',facts:[
  {field:'startDate',value:'2026-11-14',evidence:'開催日 2026年11月14日。'},{field:'venue',value:'市民会館',evidence:'会場 市民会館。'}]}))});
async function options(t){const stateDir=await mkdtemp(join(tmpdir(),'dn-candidates-'));t.after(()=>rm(stateDir,{recursive:true,force:true}));return {stateDir,now,catalog:{version:1,discoveryTargets:[target]},prepare,generate};}

test('event research reports link-only intake, inactive candidates and exact API inputs separately',()=>{
 const inputId=prepareReviewItem({...target,text}).id,generatedAt=new Date(now).toISOString();
 const discovery={generatedAt,results:[{status:'fetched'},{status:'unavailable'}],newCandidates:1,reviewQueue:[{url:target.sourceUrl},{id:'new',url:'https://example.org/new'}]};
 const review={generatedAt,selected:1,cached:1,submittedThisRun:0,entries:[{...target,status:'candidate',decision:{id:inputId},disposition:'outside-horizon'}]};
 discovery.reviewQueue.push({url:'https://regional.example/',reason:'regional-source-entry-review-required'});
 const status=eventResearchStatus({discovery,review,catalog:{discoveryTargets:[target]},now});
 assert.equal(status.initialSharingReview.pendingSources,1);assert.equal(status.extraction.active,0);
 const changed=eventResearchStatus({discovery:{...discovery,reviewQueue:[{id:'watch',url:target.sourceUrl,reason:'rolling-source-body-review-required',documentHash:'new'}]},review,catalog:{discoveryTargets:[target]},now});
 assert.equal(changed.initialSharingReview.pendingSources,1);
 assert.equal(changed.initialSharingReview.sourceQueue[0].id,'watch');
 assert.equal(status.regionalSourceReview.pendingSources,1);assert.equal(status.apiRequests,null);
 assert.equal(status.attention,'candidate-intake-required');assert.equal(status.collection.unavailablePages,1);
 assert.equal(status.extraction.submittedItemsThisRun,0);assert.equal(status.extraction.cachedItemsThisRun,1);
 review.entries[0].disposition='publication-review-required';review.entries[0].decision.id='older-input';
 assert.equal(eventResearchStatus({discovery,review,catalog:{discoveryTargets:[target]},now}).extraction.publicationReviewReady,0);
 assert.equal(eventResearchStatus({now}).state,'unknown');
 assert.equal(eventResearchStatus({discovery,review,catalog:{discoveryTargets:[target]},now:now+37*3600000}).state,'stale');
});

test('specialist section admits general activity titles without treating other domains as specialists',()=>{
 const html='<a href="/event/2026/welcome">10月例会 新入会員説明会＆歓迎会</a><a href="/shop/ad">一般商品の企画と販売について</a>';
 assert.equal(discoverLinks(html,{id:'x',url:'https://example.org/'}).length,0);
 const found=discoverLinks(html,{id:'x',url:'https://example.org/',topicScope:'hearing-specialist',candidatePathPrefixes:['/event/']});
 assert.equal(found.length,1);assert.equal(found[0].publicationApproved,false);assert.equal(found[0].reviewedAt,null);
});
test('commented obsolete application notices and links are never evidence or candidates',async()=>{
 const html='<p>手話交流会 2026年11月14日 市民会館 申込受付中</p><!--strong>※募集は終了しました。</strong--><!-- <a href="/event/old">手話交流イベントの募集</a> -->';
 const fetchResource=async()=>({status:200,headers:{'content-type':'text/html'},text:html});
 const invalid=await prepareCurationReview([{...target,approvedDocumentHash:undefined,fragments:['※募集は終了しました。']}],{now,fetchResource});
 assert.equal(invalid.tasks.length,0);assert.equal(invalid.exceptions[0].reason,'source-fragment-changed');
 const valid=await prepareCurationReview([{...target,approvedDocumentHash:undefined,fragments:['手話交流会 2026年11月14日 市民会館 申込受付中']}],{now,fetchResource});
 assert.equal(valid.tasks.length,1);assert.ok(!valid.tasks[0].text.includes('終了'));
 assert.equal(discoverLinks(html,{id:'x',url:'https://example.org/'}).length,0);
});
test('configured YYSystem event section admits experience sessions but not service pages or other origins',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/curation-discovery.json',import.meta.url),'utf8'));
 const source=config.sources.find(x=>x.id==='yysystem-events');
 assert.ok(source);assert.equal(new URL(source.url).searchParams.get('category'),'イベント');
 const html='<a href="/information/information-1970-8-2/">AiLENS体験会のご案内</a>'
  +'<a href="/information/information-4689/">世界に字幕を添える展の開催</a>'
  +'<a href="/service/accessibility-support/">イベント向け情報保障サービス</a>'
  +'<a href="/information/information-product/">新製品の価格改定について</a>'
  +'<a href="https://other.example/information/information-1/">手話交流イベントの開催</a>';
 const found=discoverLinks(html,source);
 assert.deepEqual(found.map(x=>new URL(x.url).pathname),['/information/information-1970-8-2/','/information/information-4689/']);
 assert.ok(found.every(x=>x.status==='unverified-candidate'&&!x.publicationApproved&&x.reviewedAt===null));
 assert.equal(discoverLinks(html,{...source,candidatePathPrefixes:[]}).length,0);
 assert.equal(discoverLinks(html,source,[found[0].url]).length,1);
});
test('unapproved and unreviewed candidates never invoke API',async t=>{
 const opts=await options(t);let calls=0;
 const r=await runDiscoveryReview({...opts,generate:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(r.eventCafeApiRequests,0);assert.equal(r.entries[0].reasons[0],'sharing-approval-required');
 const r2=await runDiscoveryReview({...opts,catalog:{discoveryTargets:[{...target,sharingReviewedAt:null}]},canSubmit:()=>true,generate:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(r2.selected,0);
});
test('two event extraction items in one confirmed provider batch count as one request',async t=>{
 const opts=await options(t);
 const catalog={discoveryTargets:[target,{...target,recordId:'other',sourceUrl:'https://example.org/events/2'}]};
 const args={...opts,catalog,canSubmit:()=>true,generate:async items=>({...await generate(items),apiRequests:1})};
 const first=await runDiscoveryReview(args);
 assert.equal(first.submittedThisRun,2);assert.equal(first.eventCafeApiRequests,1);
 assert.equal((await runDiscoveryReview(args)).eventCafeApiRequests,0);
 const failed=await runDiscoveryReview({...args,catalog:{discoveryTargets:[{...target,title:'変更後の題名'}]},generate:async()=>{throw Error('unknown');}});
 assert.equal(failed.eventCafeApiRequests,null);
});
test('approved extraction is cached and requires publication review, never creates a verified event',async t=>{
 const opts=await options(t);let calls=0;const input=JSON.stringify(opts.catalog);
 const args={...opts,canSubmit:()=>true,generate:async items=>{calls++;return generate(items);}};
 const first=await runDiscoveryReview(args);assert.equal(first.submittedThisRun,1);assert.equal(calls,1);
 assert.equal(first.entries[0].disposition,'publication-review-required');assert.equal(first.entries[0].publicationApproved,false);assert.equal(first.entries[0].reviewedAt,null);
 assert.equal(JSON.stringify(opts.catalog),input);
 assert.equal((await runDiscoveryReview(args)).reusedRun,true);assert.equal(calls,1);
 const next=await runDiscoveryReview({...args,approvalSignature:'next-check'});assert.equal(next.cached,1);assert.equal(next.submittedThisRun,0);assert.equal(calls,1);assert.deepEqual(next.newOrChanged,[]);
});
test('changed document remains blocked but a known event URL alone does not close a candidate',async t=>{
 const opts=await options(t);let calls=0;
 const r=await runDiscoveryReview({...opts,canSubmit:()=>true,prepare:async targets=>({tasks:[],exceptions:targets.map(x=>({...x,reason:'source-document-changed'}))}),generate:async()=>{calls++;}});
 assert.equal(calls,0);assert.equal(r.entries[0].reasons[0],'source-document-changed');
 const p=await runDiscoveryReview({...opts,knownUrls:[target.sourceUrl],canSubmit:()=>false,generate:async()=>{calls++;}});
 assert.equal(p.selected,1);assert.equal(p.entries[0].reasons[0],'sharing-approval-required');assert.equal(calls,0);
});
test('candidate date is never inferred and negative model output is only a proposal',()=>{
 const base={kind:'cafe',reasons:['missing-startDate','differs-from-current'],decision:{relevance:'yes',contentType:'announcement',facts:[{field:'venue',value:'市民会館'}]}};
 assert.equal(candidateDisposition(base,{now}).disposition,'needs-review');
 const no=candidateDisposition({...base,decision:{...base.decision,relevance:'no'}},{now});assert.equal(no.disposition,'not-relevant-proposed');assert.equal(no.publicationApproved,false);
 const past=candidateDisposition({...base,kind:'event',reasons:['differs-from-current'],decision:{...base.decision,facts:[{field:'startDate',value:'2026-10-01'},{field:'venue',value:'市民会館'}]}},{now});
 assert.equal(past.disposition,'outside-horizon');
});

test('candidate cafe horizon expands to four months without approving or extending other events',()=>{
 const n=Date.parse('2026-10-25T00:00:00Z');
 const entry=day=>({kind:'cafe',reasons:['differs-from-current'],decision:{relevance:'yes',contentType:'announcement',facts:[{field:'startDate',value:day},{field:'venue',value:'市民会館'}]}});
 for(const day of ['2027-01-22','2027-02-25']){
  const r=candidateDisposition(entry(day),{now:n});assert.equal(r.disposition,'publication-review-required');assert.equal(r.publicationApproved,false);assert.equal(r.reviewedAt,null);
 }
 assert.equal(candidateDisposition(entry('2027-02-26'),{now:n}).disposition,'outside-horizon');
 assert.equal(candidateDisposition({...entry('2027-01-22'),kind:'event'},{now:n}).disposition,'outside-horizon');
 assert.equal(candidateDisposition({...entry('2027-01-22'),kind:'event'},{now:n,eventKind:'theater'}).disposition,'publication-review-required');
});
test('old same-day six-week report is reclassified from extraction cache without resending',async t=>{
 const opts=await options(t),futureText=text.replaceAll('2026年11月14日','2027年1月22日');let calls=0;
 const cafe={...target,kind:'cafe',fragments:[futureText],approvedDocumentHash:evidenceHash(futureText)};
 const args={...opts,catalog:{version:1,discoveryTargets:[cafe]},canSubmit:()=>true,
  prepare:async targets=>({tasks:targets.map(t=>({...t,text:futureText,sourceTextHash:evidenceHash(futureText),sourceDocumentHash:evidenceHash(futureText),retrievedAt:new Date(now).toISOString()})),exceptions:[]}),
  generate:async items=>{calls++;const r=await generate(items);for(const x of r.items){x.facts[0].value='2027-01-22';x.facts[0].evidence='開催日 2027年1月22日。';}return r;}};
 const first=await runDiscoveryReview(args);assert.equal(calls,1);
 first.signature=evidenceHash(JSON.stringify({version:1,targets:[cafe],known:[],approvalSignature:'none'}));
 first.entries[0].disposition='outside-horizon';
 await writeFile(join(opts.stateDir,'discovery-review.json'),JSON.stringify(first));
 const after=await runDiscoveryReview(args);assert.equal(after.reusedRun,false);assert.equal(after.cached,1);assert.equal(after.submittedThisRun,0);assert.equal(calls,1);
 assert.equal(after.entries[0].disposition,'publication-review-required');assert.equal(after.entries[0].reviewedAt,null);
});
test('domain-fair selection stops after unknown API outcome and preserves deferred entries',async t=>{
 const opts=await options(t);let calls=0;const batches=[];
 const catalog={discoveryTargets:Array.from({length:10},(_,i)=>({...target,recordId:'candidate-'+i,sourceUrl:'https://'+(i===9?'other':'example')+'.org/event/'+i}))};
 const r=await runDiscoveryReview({...opts,catalog,canSubmit:()=>true,prepare:async targets=>{batches.push(targets);return prepare(targets);},generate:async()=>{calls++;throw new Error('unknown');}});
 assert.equal(calls,1);assert.equal(r.selected,10);assert.equal(r.deferred.length,0);assert.equal(batches[0][1].sourceUrl,'https://other.org/event/9');assert.equal(r.submittedThisRun,null);
 assert.equal(r.entries.filter(x=>x.reasons.includes('batch-stopped-after-api-error')).length,6);
 assert.equal(JSON.parse(await readFile(join(opts.stateDir,'discovery-review.json'))).publicationApproved,false);
 const stopped=await runDiscoveryReview({...opts,catalog,stopAfterError:true,canSubmit:()=>true,generate:async()=>{calls++;}});assert.equal(calls,1);assert.equal(stopped.submittedThisRun,0);
});

test('restored allowance checks every peer and the exact unsent input after a deferred run',async t=>{
 const opts=await options(t);
 const peers=Array.from({length:8},(_,i)=>({...target,recordId:'peer-'+i,sourceUrl:'https://'+(i<4?'first':'second')+'.org/'+i}));
 const waiting={...target,recordId:'waiting',sourceUrl:'https://first.org/waiting'};
 const catalog={discoveryTargets:[...peers,waiting]},waitingId=prepareReviewItem({...waiting,text}).id;
 let batches=0;
 const permitted=async items=>{batches++;return generate(items);};
 await runDiscoveryReview({...opts,catalog:{discoveryTargets:peers},canSubmit:()=>true,generate:permitted});
 const first=await runDiscoveryReview({...opts,catalog,now:now+1000,approvalSignature:'closed',generate:permitted});
 assert.equal(first.entries.find(x=>x.recordId==='waiting').reasons[0],'sharing-approval-required');
 // Reproduce the persisted post-rotation state: eight older cached peers versus one recently checked waiting input.
 const snapshot={...first,entries:first.entries.map(e=>e.recordId==='waiting'?{...e,deferred:true}:{
  ...e,machineCheckedAt:new Date(now).toISOString()})};
 await writeFile(join(opts.stateDir,'discovery-review.json'),JSON.stringify(snapshot));
 const args={...opts,catalog,now:now+2000,approvalSignature:'restored',canSubmit:item=>item.id===waitingId,generate:permitted};
 const recovered=await runDiscoveryReview(args);
 assert.equal(recovered.submittedThisRun,1);
 assert.equal(recovered.selected,9);
 assert.equal(recovered.cached,8);
 assert.equal(recovered.deferred.length,0);
 assert.equal(recovered.entries.find(e=>e.recordId==='waiting').decision.id,waitingId);
 assert.equal(recovered.entries.filter(e=>!e.deferred&&e.sourceUrl.startsWith('https://second.org')).length,4);
 const calls=batches;assert.equal((await runDiscoveryReview(args)).reusedRun,true);assert.equal(batches,calls);
 // A changed envelope cannot inherit this slot, nor can an uncertain response or a source exception.
 for(const override of [{id:'older-input'},{reasons:['api-or-cache-unavailable']},{reasons:['source-document-changed']}]){
  await writeFile(join(opts.stateDir,'discovery-review.json'),JSON.stringify({...snapshot,entries:snapshot.entries.map(e=>e.recordId==='waiting'?{...e,...override}:e)}));
  const held=await runDiscoveryReview(args);
  assert.equal(held.cached,9);assert.equal(held.submittedThisRun,0);assert.equal(batches,calls);
 }
});


test('published receipt closes exact occurrence without fetching or resending; changed date, time, venue and input stay pending',async t=>{
 const opts=await options(t);
 const receipt={inputId:prepareReviewItem({...target,text}).id,startDate:'2026-11-14',endDate:null,venue:'市民会館',time:'14:00'};
 const bound={...target,publishedIdentity:receipt};
 const published={kind:target.kind,recordId:target.recordId,publication:'public',sourceUrl:target.sourceUrl,occurrence:receipt};
 const r=await runDiscoveryReview({...opts,catalog:{discoveryTargets:[bound]},publishedRecords:[published],prepare:async()=>{throw Error('already published: no fetch');},generate:async()=>{throw Error('no resend');}});
 assert.equal(r.entries[0].status,'already-published');assert.equal(r.selected,0);assert.equal(r.submittedThisRun,0);assert.equal(r.reviewedAt,null);
 for(const patch of [{startDate:'2026-11-15'},{venue:'別の会館'},{time:'15:00'}])assert.equal(matchesPublishedCandidate(bound,{...published,occurrence:{...receipt,...patch}}),false);
 assert.equal(matchesPublishedCandidate({...bound,fragments:[text+' Changed.']},published),false);
 assert.equal(matchesPublishedCandidate({...bound,recordId:'next-occurrence'},published),false);
 assert.equal(matchesPublishedCandidate(bound,{...published,publication:'private'}),false);
});

test('regional cultural venues only supply unapproved leads within their verified sections',async()=>{
 const {sources}=JSON.parse(await readFile(new URL('../config/curation-discovery.json',import.meta.url),'utf8'));
 const hall=sources.find(x=>x.id==='kumamoto-kengun-learn');
 const museum=sources.find(x=>x.id==='teien-museum-lectures');
 const html='<a href="/learn/%e8%a9%b1/">公開日：2026/12/12 【受付中】はじめての手話教室</a>'
   +'<a href="/learn/art/">募集中 絵の教室</a><a href="/other/1">初心者の手話教室</a>'
   +'<a href="/event/museumlecture2026_4/">美術館講座（手話通訳・文字表示支援あり）</a>'
   +'<a href="/event/craft/">クリスマスカードをつくろう イベント</a>'
   +'<a href="https://elsewhere.example/learn/1">新春の手話教室</a>';
 const one=discoverLinks(html,hall),two=discoverLinks(html,museum);
 assert.deepEqual(one.map(x=>x.url),[hall.url+'%e8%a9%b1/']);
 assert.deepEqual(two.map(x=>x.url),[museum.url+'museumlecture2026_4/']);
 assert.ok([...one,...two].every(x=>x.status==='unverified-candidate'&&x.publicationApproved===false&&x.reviewedAt===null));
 assert.deepEqual(discoverLinks(html,hall,[hall.url+'%E8%A9%B1/']),[]);
 assert.equal(discoverLinks(html,hall,[hall.url+'%E8%A9%B1']).length,1);
});

test('more than eighty current inputs use four per request, and success is not re-sent',async t=>{
 const opts=await options(t),batches=[];
 const catalog={discoveryTargets:Array.from({length:99},(_,i)=>({...target,recordId:'event-'+i,sourceUrl:'https://example.org/'+i}))};
 const args={...opts,catalog,canSubmit:()=>true,generate:async items=>{batches.push(items.length);return {...await generate(items),apiRequests:1}}};
 const r=await runDiscoveryReview(args);
 assert.equal(r.selected,99);assert.equal(r.deferred.length,0);
 assert.equal(r.eventCafeApiRequests,25);assert.equal(r.submittedThisRun,99);
 assert.deepEqual(batches,[...Array(24).fill(4),3]);assert.equal(r.publicationApproved,false);
 assert.equal((await runDiscoveryReview(args)).submittedThisRun,0);
 assert.equal((await runDiscoveryReview({...args,approvalSignature:'refresh'})).cached,99);
 assert.equal(batches.length,25);
});
test('verified pre-send shortfall defers remaining inputs separately from unknown API outcome',async t=>{
 const opts=await options(t);
 const catalog={discoveryTargets:Array.from({length:15},(_,i)=>({...target,recordId:'event-'+i,sourceUrl:'https://example.org/'+i}))};
 const r=await runDiscoveryReview({...opts,catalog,canSubmit:()=>true,generate:async()=>{
   throw Object.assign(Error('insufficient'),{submissionState:'not-sent',deferReason:'daily-token-budget'});
 }});
 assert.equal(r.submittedThisRun,0);assert.equal(r.selected,4);assert.equal(r.deferred.length,11);
 assert.ok(r.deferred.every(x=>x.reason==='daily-token-budget'));assert.equal(r.publicationApproved,false);
});
test('same-day growth from eight to all 34 pages never refetches or changes weekly rotation',async t=>{
 const {stateDir}=await options(t);
 const sources=Array.from({length:34},(_,i)=>({id:'test-'+i,url:'https://example.org/'+i,discoveryGroup:i%2?'cafe':'other'}));
 const seen=[];
 const args={stateDir,sources,now,fetchResource:async url=>{seen.push(url);return {status:200,text:'test',headers:{'content-type':'text/html'}}}};
 assert.equal((await runSourceDiscovery({...args,sources:sources.slice(0,8)})).scanned,8);
 const after=await runSourceDiscovery(args);
 assert.equal(after.attemptedThisRun,26);assert.equal(after.scanned,34);assert.equal(after.coverage.unattempted,0);
 assert.equal((await runSourceDiscovery(args)).attemptedThisRun,0);
 assert.equal(new Set(seen).size,34);assert.equal(seen.length,34);
 assert.equal((await runSourceDiscovery({...args,weeklyLodging:true})).scanned,8);
 assert.equal((await runSourceDiscovery({...args,weeklyOverseas:true})).scanned,8);
});

test('large catalogs drain without an item limit and resume timed work without refreshing prior observations',async t=>{
 const opts=await options(t),seen=new Set();
 const catalog={discoveryTargets:Array.from({length:213},(_,i)=>({...target,recordId:'entry-'+i,sourceUrl:'https://example.org/'+i}))};
 const args={...opts,catalog,prepare:async rows=>{
   for(const r of rows){assert.ok(!seen.has(r.recordId));seen.add(r.recordId);}
   return prepare(rows);
 }};
 const first=await runDiscoveryReview({...args,clock:()=>seen.size*2000});
 assert.equal(first.selected,92);assert.equal(first.deferred.length,121);
 const second=await runDiscoveryReview({...args,now:now+60000});
 assert.equal(second.carried,92);assert.equal(second.selected,121);assert.equal(second.deferred.length,0);
 assert.equal(second.entries.length,213);assert.equal(seen.size,213);
 assert.equal(second.entries.find(e=>e.recordId===first.entries[0].recordId).machineCheckedAt,first.entries[0].machineCheckedAt);
 assert.equal((await runDiscoveryReview({...args,now:now+62000})).reusedRun,true);
});
test('only explicit pre-send shortfall can split a batch and use a smaller reservation',async t=>{
 const opts=await options(t);
 const catalog={discoveryTargets:Array.from({length:4},(_,i)=>({...target,recordId:'entry-'+i,sourceUrl:'https://example.org/'+i}))};
 const sent=[];
 const r=await runDiscoveryReview({...opts,catalog,canSubmit:()=>true,generate:async items=>{
   if(items.length+sent.length>3)throw Object.assign(Error('insufficient'),{submissionState:'not-sent',deferReason:'verified-free-headroom'});
   sent.push(...items.map(x=>x.id));return {...await generate(items),apiRequests:1};
 }});
 assert.equal(new Set(sent).size,3);assert.equal(r.submittedThisRun,3);assert.equal(r.budgetWait.length,1);
 assert.equal(r.eventCafeApiRequests,2);assert.equal(r.publicationApproved,false);
});
test('domestic discovery preserves more than 24 announcements and more than 100 sources',async t=>{
 const {stateDir}=await options(t);
 const sources=Array.from({length:109},(_,i)=>({id:'test-'+i,url:'https://example.org/'+i}));
 const html=Array.from({length:95},(_,i)=>'<a href="/event/'+i+'">手話カフェ交流会を開催</a>').join('');
 const result=await runSourceDiscovery({stateDir,now,sources,fetchResource:async url=>({status:200,text:url===sources[0].url?html:'none',headers:{'content-type':'text/html'}})});
 assert.equal(result.scanned,109);assert.equal(result.newCandidates,95);assert.equal(result.coverage.unattempted,0);
});

test('unregistered venue and cafe leads stay scoped and never imply an approval',async()=>{
 const {sources}=JSON.parse(await readFile(new URL('../config/curation-discovery.json',import.meta.url),'utf8'));
 assert.equal(new Set(sources.map(s=>s.url)).size,sources.length);
 const museum=sources.find(s=>s.id==='yokohama-museum-events');
 const html='<a href="/event/a/">視覚障害のある人と一緒に作ろう！ワークショップ</a>'
   +'<a href="/event/b/">子どもと陶器をつくろう！ワークショップ</a>'
   +'<a href="/event/c/">手話通訳付きギャラリートーク</a>'
   +'<a href="/event/d/">ろう者とめぐる美術鑑賞ツアー</a>'
   +'<a href="/event/e/">しゅわカフェ</a><a href="/event/f/">筆談交流</a>'
   +'<a href="https://elsewhere.example/event/ext/">手話クラブ</a>'
   +'<a href="/news/z/">しゅわべり</a><a href="/event/g/?token=x">手話で話そう</a>';
 const found=discoverLinks(html,museum,[museum.url+'d/']);
 assert.deepEqual(found.map(x=>x.title),['手話通訳付きギャラリートーク','しゅわカフェ','筆談交流']);
 assert.ok(found.every(x=>x.status==='unverified-candidate'&&!x.publicationApproved&&x.reviewedAt===null));
 assert.deepEqual(discoverLinks('<a href="/x">手話クラブ</a>',{url:museum.url,topicScope:'lodging'}),[]);
 const cafe=sources.find(s=>s.id==='kasugai-hand-talk');
 assert.equal(discoverLinks('<a href="/G0000111/information/5.html">ハンドトーク来月の日程</a><a href="/G0000111/activity/2">ハンドトークの活動報告</a>',cafe).length,1);
});

test('adding approved entry pages mid-day preserves prior attempts and queues rolling pages as unreviewed',async t=>{
 const stateDir=await mkdtemp(join(tmpdir(),'dn-widen-'));
 t.after(()=>rm(stateDir,{recursive:true,force:true}));
 const {sources}=JSON.parse(await readFile(new URL('../config/curation-discovery.json',import.meta.url),'utf8'));
 const next=sources.find(s=>s.id==='kodaira-very-you-sign-club');
 const original={id:'existing',url:'https://example.org/dir/'};
 const calls=[];
 const fetchResource=async(url,{allowUrl})=>{
   assert.ok(allowUrl(url)&&!allowUrl('https://elsewhere.example/'));
   calls.push(url);
   return {status:200,headers:{'content-type':'text/html'},text:'いつでも手話クラブ'};
 };
 const opts={stateDir,now:Date.parse('2026-12-27T16:00:00Z'),fetchResource};
 await runSourceDiscovery({...opts,sources:[original]});
 const result=await runSourceDiscovery({...opts,sources:[original,next]});
 assert.equal(result.attemptedThisRun,1);
 assert.equal(result.coverage.fetched,2);
 const report=JSON.parse(await readFile(join(stateDir,'curation-discovery.json'),'utf8'));
 assert.equal(report.reviewQueue[0].reason,'rolling-source-body-review-required');
 assert.equal(report.reviewQueue[0].publicationApproved,false);
 await runSourceDiscovery({...opts,sources:[original,next]});
 assert.deepEqual(calls,[original.url,next.url]);
});

test('Chiba deafblind cafe notices and Gifu course forms are review leads only',async()=>{
  const {sources}=JSON.parse(await readFile(new URL('../config/curation-discovery.json',import.meta.url),'utf8'));
  const chiba=sources.find(x=>x.id==='chiba-deafblind-cafe-news');
  const gifu=sources.find(x=>x.id==='gifu-center-life-courses');
  assert.equal(chiba.discoveryGroup,'cafe');
  assert.ok(chiba.watchPage&&gifu.watchPage);
  const news='<a href="/お知らせ/館山/"><div>お知らせ</div><div>盲ろうカフェ in 館山のご案内</div></a>'
    +'<a href="/閉所/">年末年始休業のお知らせ</a>';
  const forms='<a href="/pdf/new.pdf">生活講座申込用紙（1月・2月）をダウンロード</a>'
    +'<a href="/service.html">手話通訳者養成講座</a>';
  const notices=discoverLinks(news,chiba);
  assert.deepEqual(notices.map(x=>decodeURI(x.url)),['https://www.chibadb.com/お知らせ/館山/']);
  assert.deepEqual(discoverLinks(news,chiba,[notices[0].url]),[]);
  const leads=discoverLinks(forms,gifu);
  assert.deepEqual(leads.map(x=>x.url),['https://www.gifudeafcenter.jp/pdf/new.pdf']);
  assert.ok([...notices,...leads].every(x=>x.status==='unverified-candidate'&&x.publicationApproved===false&&x.reviewedAt===null));
});
