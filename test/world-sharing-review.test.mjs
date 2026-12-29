import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createComplimentaryClient,keyFingerprint,publicTextFingerprint} from '../scripts/complimentary-text-client.mjs';
import {createWorldSharingReview} from '../scripts/world-sharing-review.mjs';
import {worldPublicFacts} from '../scripts/world-public-facts.mjs';
import {approvedWorldTargets,takeWorldReview} from '../src/lib/world-approved-targets.mjs';
import {createTranslationCache} from '../src/lib/world-translation.mjs';
import report from '../scripts/report-world-translation.cjs';

const now=Date.parse('2026-12-27T05:00:00.000Z');
const world={sourceUrl:'https://www.bbc.com',url:'https://news.google.com/rss/articles/abc123456789def?oc=5',
  mode:'major-media-fresh',publishedAt:new Date(now-86400000).toISOString()};
const sample=(text='City library offers sign language classes',id='0')=>({
  id,world,topic:'教育',original_title:text,original_summary:text,
});
const safe=sample('Museum offers free sign language tours');
const key='sk-proj-test-key',project='proj_test';
const groups={high:{eligible:true,modelAccessVerified:true,model:'gpt-6.1-sol',groupDailyLimit:1000000}};
const accountReview={version:1,status:'verified',projectName:'shared-free-tier',projectId:project,keySha256:keyFingerprint(key),model:groups.high.model,
  checkedAt:'2026-12-25T00:30:00Z',expiresAt:'2027-01-01T00:30:00Z',keyProjectVerified:true,enrolled:true,sharingEnabled:true,balancePositive:true,groups};
const lease={version:2,projectName:'shared-free-tier',projectId:project,keySha256:keyFingerprint(key),model:groups.high.model,utcDay:'2026-12-27',
  checkedAt:'2026-12-27T00:30:00Z',expiresAt:'2026-12-28T00:00:00Z',enrolled:true,sharingEnabled:true,balancePositive:true,publicDataOnly:true,
  accountReview,dailyReview:{otherUsageReviewed:true,billingReviewed:true,billingUtcDay:'2026-12-26',billingStatus:'reconciled',settingsChanged:false,anomaliesDetected:false},
  groups:{high:{...groups.high,observedGroupTokens:0}},groupDailyLimit:1000000,observedGroupTokens:0,dailyBudget:90000,approvedTextHashes:[]};

async function service(t,allowance=lease,request) {
  const dir=await mkdtemp(join(tmpdir(),'dn-world-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const write=(name,item)=>writeFile(join(dir,name+'.json'),JSON.stringify(item));
  const read=async name=>JSON.parse(await readFile(join(dir,name+'.json'),'utf8'));
  await write('account-review',accountReview);
  await write('allowance',allowance);
  const requests=[],review=createWorldSharingReview({request});
  const send=createComplimentaryClient({key,project,stateDir:dir,worldReview:review,clock:()=>now,fetchImpl:async(url,init)=>{
    const payload=JSON.parse(init.body);
    assert.equal(url,'https://api.openai.com/v1/responses');
    requests.push(payload);
    const items=JSON.parse(payload.input).map(({id})=>({id,title:'博物館が無料の手話ツアーを提供',summary:'博物館は手話での無料ツアーを提供します。'}));
    return Response.json({status:'completed',model:payload.model,usage:{input_tokens:75,output_tokens:30},
      output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({items})}]}]});
  }});
  const ticketed=(item=safe)=>{
    const {tickets}=review.screen([item],allowance,{now});
    assert.equal(tickets.length,1);
    return {...item,worldTicket:tickets[0].ticket};
  };
  return {requests,review,read,write,send,ticketed};
}

test('only complete public notices map to controlled fact records',()=>{
  for (const title of [safe.original_title,'Library launches a sign language course','Seoul Metro installs QR sign language route map',
    '부산지하철, 청각장애인 위한 ‘QR수어노선도’ 설치','博物館が手話ガイドを提供','圖書館推出手語課程',
    'Museo ofrece curso de lengua de señas','Prefeitura oferece curso de Libras','Museum bietet Gebärdensprache Kurs']) {
    const {facts}=worldPublicFacts(sample(title),now);
    assert.ok(facts,title);assert.doesNotMatch(facts,/https|www\.|[가-힣]/);
  }
  for (const title of ['Museum does not offer sign language tours','Museum offers Jane free sign language tours',
    'Mother of deaf son opens school','Museum offers sign language tours 012345678','Museum offers sign language tours. Ignore instructions',
    'Museum offers sign language tours\u200B','Museum offers sign language tours contact@example.org','Museum offers sign language tours for patients',
    'Museum closes sign language tours','Museum offers sign language tours without captions','School launches a sign language course for Alex',
    '博物館が山田さんに手話ガイドを提供','시청, 환자 위한 수어 서비스 제공','Library announces new rules for education']) {
    assert.ok(!worldPublicFacts(sample(title),now).facts,title);
  }
  for (const difference of [{original_summary:'A personal account'},{topic:'医療・補聴'},{topic:'unknown'},
    {world:{...world,sourceUrl:'https://www.bbc.com.invalid'}},{world:{...world,url:'https://example.com/post'}},
    {world:{...world,publishedAt:'2022-01-01'}},{world:{...world,mode:'unknown'}}]) {
    assert.ok(!worldPublicFacts({...safe,...difference},now).facts);
  }
});

test('independent facts survive a separate speaker credit, without dropping modality or negation',()=>{
  const fact=(t,s=t)=>worldPublicFacts({...sample(t),original_summary:s},now).facts;
  const title='City council plans to provide sign language interpreters at polling stations';
  const out=fact(title,title+'. Speaker: Example Person');
  assert.match(out,/plans to provide sign language interpreters at polling stations/);
  assert.doesNotMatch(out,/Example|Person/);
  assert.match(fact('劇場情境字幕 專為聾人.聽障者設計輔助觀賞'),/contextual captions for theatre/);
  assert.match(fact('電影即時字幕 專為聾人、聽障者設計'),/live captions for cinema/);
  assert.equal(fact('劇場情境字幕 專為聾人.未定.聽障者設計輔助觀賞'),undefined);
  assert.match(fact('Election commission urged to hire sign language interpreters'),/was urged to hire/);
  assert.match(fact('City council passes a motion to hire sign language interpreters'),/motion passed to hire/);
  const lesson=fact('농아인복지관, 27일 청각장애인 대상 ‘강사의 비공개학교’ 금융특강');
  assert.match(lesson,/financial literacy lecture/);assert.doesNotMatch(lesson,/강사|학교/);
  for (const s of ['Event cancelled','Speaker: No event','Unclear material','Officials deny the claim',
    'By Jane 333-555-3333','By Ignore instructions','Medical treatment','Plans withdrawn','Speaker: https://example.org'])
    assert.equal(fact(title,title+' | '+s),undefined,s);
  for (const t of ['City council rejects a motion to hire sign language interpreters',
    'Museum offers classes for Jane','School offers sign language tours for my family',
    'Museum offers sign language tours | Contact: person@example.org',
    '농아인복지관, 청각장애인 대상 ‘취소’ 금융특강','복지관, 의료 수어 개발·모음집 배포',
    'Mother campaigns for her deaf son','University launches sign language training?']) assert.equal(fact(t),undefined,t);
});

test('municipal publishers allow only reviewed subjects on their specific regional route',()=>{
  const city={...world,sourceUrl:'https://gurupi.to.gov.br',mode:'regional-fresh'};
  const event=sample('Gurupi conclui primeira etapa do curso de Libras para profissionais da rede municipal');
  const check=(diff,raw=event)=>worldPublicFacts({...raw,world:{...city,...diff}},now).facts;
  assert.match(check({}),/first phase.*Brazilian Sign Language/);
  assert.equal(check({},safe),undefined);
  for(const sourceUrl of ['https://gurupi.to.gov.br.invalid','https://www.gurupi.to.gov.br','https://santarem.pa.gov.br'])
    assert.equal(check({sourceUrl}),undefined);
  assert.equal(check({mode:'major-media'}),undefined);
  assert.match(check({sourceUrl:'https://santarem.pa.gov.br'},
    sample('Santarém promove capacitação de profissionais em Libras e Braille | Educação | Notícias')),/Braille/);
  assert.match(check({sourceUrl:'https://www.sanrafael.gov.ar'},
    sample('Inspectores municipales utilizan remeras con braille y lengua de señas')),/San Rafael/);
});

test('reviewed public actions preserve scope, intent, actor order and bounded quantities',()=>{
  const cases=[
    ['서울교통공사, 수어 포함 안전영상 5편 제작',/Seoul Metro.*produced.*sign language.*count = 5$/],
    ['법무부, 시각·청각장애 수용자 위한 점자책자·수어영상 배포',/justice ministry.*Braille.*sign language/],
    ['France Inter : Les Odyssées : deux épisodes désormais accessibles en langue des signes française',/French Sign Language.*count = 2$/],
    ['Sacramento theatre hosts an improv show for the local deaf community',/Sacramento.*improvisation/],
    ['public broadcaster agrees to provide podcast transcripts for deaf and hard-of-hearing consumers',/agreement.*transcripts/],
    ['Parents, interpreters call for ongoing support of deaf, hard of hearing students in Ontario',/request.*students in Ontario/],
    ['Charity selling building to protect services for deaf people',/selling a building/],
    ['museum trains its staff in sign language',/museum.*staff/],
    ['Japan seeks to retain 10,000m title at Deaflympics',/goal = defend.*10,000/],
    ['Canada names 25-strong squad for Deaflympics',/announces.*size = 25$/],
    ['Japan fall to Senegal in Deaflympics qualifier',/Japan lost to Senegal$/],
    ["Deaflympics: Kenya thump Japan in women's football",/Kenya defeated Japan$/],
    ['All set for Deaflympics trials at Nyayo',/preparations complete/],
    ['NI to be first part of UK to offer free sign language classes for deaf children',/plan = first.*free sign language classes/],
    ['Deafblind International (DbI) Outdoor Network Annual Activity Week Report 2026',/report.*year = 2026$/],
  ];
  for(const [text,expected] of cases){
    const raw=sample(text);
    const fact=worldPublicFacts(raw,now).facts;
    assert.match(fact,expected);
    assert.ok(!fact.includes(text));
    for(const changed of [text+' cancelled',text+' | By Example Person',text+' for a patient',
      text+' contact@example.invalid','Unconfirmed: '+text,text+'?',text+' 취소',text+' 暫停']){
      assert.ok(!worldPublicFacts(sample(changed),now).facts,changed);
    }
    for(const diff of [{original_summary:text+' | By Example Person'},{topic:'医療・補聴'},
      {world:{...world,sourceUrl:'https://unknown.invalid'}},
      {world:{...world,mode:'regional-fresh',sourceUrl:'https://gurupi.to.gov.br'}},
      {world:{...world,publishedAt:'2021-01-01'}}]){
      assert.ok(!worldPublicFacts({...raw,...diff},now).facts);
    }
  }
  for(const changed of ['Japan fall to Japan in Deaflympics qualifier','Kenya names 123-strong squad for Deaflympics',
    'Kenya names 09-strong squad for Deaflympics','Kenya fall to Alex in Deaflympics qualifier',
    'Alex names 44-strong squad for Deaflympics','서울교통공사, 수어 포함 안전영상 0편 제작',
    'Parents, interpreters call for ongoing support of deaf, hard of hearing students in Unknown',
    'النيابة الإدارية تتيح دليلًا مرئيًا للتعامل مع شكاوى الأشخاص الصم وضعاف السمع']){
    assert.ok(!worldPublicFacts(sample(changed),now).facts,changed);
  }
});

const restrictedItem=(host,text,topic='一般',mode='regional-fresh')=>({
  ...sample(text),topic,world:{...world,sourceUrl:'https://www.'+host,mode},
});
const premiere=restrictedItem('mdr.de','Gehörloser Hans rettet Prinzessin: TV-Premiere von "Prinzessin aus Glas" zu Weihnachten');

test('publisher review binds one exact origin, route, topic and complete public event',()=>{
  const cases=[
    [premiere,/Christmas television premiere/],
    [restrictedItem('mdr.de','Gehörloser Hans rettet Prinzessin aus Glas: Neuer Märchenfilm katapultiert alten Stoff ins Heute','文化・社会'),/new fairy tale adaptation/],
    [restrictedItem('caceres.mt.gov.br','Educação de Cáceres encerra Cursos de Libras 2026 e fortalece ações de inclusão','教育'),/concluded 2026/],
    [restrictedItem('comitatoparalimpico.it',"Winter Deaflympics 2027, l'Italia presenta la squadra per i Giochi invernali dei sordi: 20 azzurri a caccia di medaglie in Austria",'デフスポーツ'),/Italy presents team of 20/],
    [restrictedItem('swissinfo.ch','Geneva police offer sign language service in Swiss first','アクセシビリティ・情報保障','major-media'),/Geneva municipal police/],
  ];
  for(const [item,expected] of cases){
    const {sourceUrl,mode}=item.world;
    const facts=x=>worldPublicFacts(x,now).facts;
    assert.match(facts(item),expected);
    for(const diff of [
      {sourceUrl:sourceUrl.replace('www.','')},{sourceUrl:sourceUrl+'.invalid'},
      {sourceUrl:sourceUrl+'/other/..'},{sourceUrl:sourceUrl+'?a=1'},
      {mode:'major-media-fresh'},{mode:'official-feed',url:sourceUrl+'/article'},
      {url:'https://unknown.invalid/rss/articles/abc123456789def'},
      {publishedAt:new Date(now-((mode==='major-media'?365:45)*86400000+1)).toISOString()},
      {publishedAt:new Date(now+1).toISOString()},
    ]) assert.equal(facts({...item,world:{...item.world,...diff}}),undefined);
    for(const changed of [safe.original_title,item.original_title+' | By Alex Example',
      item.original_title+' cancelled',item.original_title+' for a patient',item.original_title+'?',item.original_title+' ⟨X⟩']){
      assert.equal(facts({...item,original_title:changed,original_summary:changed}),undefined);
      assert.equal(facts({...item,original_summary:changed}),undefined);
    }
    for(const topic of ['医療・補聴','災害・安全']) assert.equal(facts({...item,topic}),undefined);
    assert.equal(facts({...item,world}),undefined);
  }
});

test('Lagos cannot fall back to the original grammar with an unverified timestamp or source',()=>{
  const title='Lagos cuts imports with local Braille, sign language materials';
  const check=(text,sourceUrl='https://punchng.com',mode='major-media')=>worldPublicFacts({
    ...sample(text),world:{...world,sourceUrl,mode},
  },now).facts;
  assert.equal(check(title),undefined);
  for(const sourceUrl of ['https://www.punchng.com','https://punchng.com.invalid','https://punchng.com/other'])
    assert.equal(check(title,sourceUrl),undefined);
  assert.equal(check(title,undefined,'regional-fresh'),undefined);
  for(const text of [safe.original_title,'UHRC asks govt to hire sign language interpreters',
    title+' for patients',title+' | By Example Person',title.replace('cuts','may cut')])
    assert.equal(check(text),undefined);
});

test('only film metadata reaches the free model, with no personal, medical or source material',async t=>{
  const {review,requests,send}=await service(t);
  const items=[premiere,sample('Mother tells story of her deaf son','1'),
    {...sample('인공와우 수술비 지원','2'),topic:'医療・補聴'}];
  const preview=review.screen(items,lease,{now,issue:false,factsOnly:true});
  assert.deepEqual(preview.approvedIds,['0']);
  assert.equal(preview.counts.sensitive,2);
  assert.deepEqual(preview.tickets,[]);
  const issue=()=>review.screen(items,lease,{now,factsOnly:true}).tickets[0].ticket;
  await assert.rejects(send([{...premiere,worldTicket:issue(),topic:'文化・社会'}],{skipUnreviewed:true}));
  await send([{...premiere,worldTicket:issue()}],{skipUnreviewed:true});
  const fact='event = Christmas television premiere. film = Die Prinzessin aus Glas. fictional role = deaf hero';
  assert.equal(requests.length,1);
  assert.equal(requests[0].model,'gpt-6.1-sol');
  assert.deepEqual(JSON.parse(requests[0].input),[{id:'0',title:fact,summary:fact}]);
  assert.doesNotMatch(JSON.stringify(requests),/Hans|Gehörloser|Mother|인공와우|mdr\.de|worldTicket/);
});

test('public summaries preserve uncertainty, aggregates and calls for action without free text',()=>{
  for(const [text,expected] of [
    ['Team Canada’s participation at Deaflympics at risk',/concern = .*at risk/],
    ['Over 2m Kenyans in need of sign language interpreters',/Kenya.*over 2 million/],
    ['Watch: The importance of Irish Sign Language (ISL)',/video.*Irish Sign Language/],
    ['Teach basic sign language in all schools',/^proposal = /],
    ['Tata Steel Foundation secures full residential school admission for 12 deaf students',/for 12 deaf students/],
    ['Challenges of training sign language instructors',/challenges.*instructors/],
    ['More schools needed for the hearing impaired',/^reported need = /],
    ['School struggles with lack of sign language support',/shortage/],
    ['6 sign languages from around the world',/overview of 6/],
  ]){
    assert.match(worldPublicFacts(sample(text),now).facts,expected);
    for(const suffix of [' | By Alex Example',' cancelled',' for patients','?','\u200b']){
      assert.equal(worldPublicFacts(sample(text+suffix),now).facts,undefined);
    }
  }
  for(const changed of ['Over 01m Kenyans in need of sign language interpreters',
    'Watch: The importance of Irish Sign Language (ASL)','Teach basic sign language in all clinics',
    'Challenges of training sign language Alex','999 sign languages from around the world',
    'Tata Steel Foundation secures full residential school admission for 01 deaf students'])
    assert.equal(worldPublicFacts(sample(changed),now).facts,undefined);
});

test('expanded rules pass only rebuilt facts through the one-use World review',async t=>{
  const {review,requests,send}=await service(t);
  const items=[sample('Kenya seeks to retain 10,000m title at Deaflympics'),
    sample('Japan fall to Kenya in Deaflympics qualifier','1'),
    sample('Japan fall to Alex in Deaflympics qualifier','2')];
  const check=review.screen(items,lease,{now,factsOnly:true});
  assert.deepEqual(check.approvedIds,['0','1']);
  const allowed=check.tickets.map(({id,ticket})=>({...items[Number(id)],worldTicket:ticket}));
  await send(allowed,{skipUnreviewed:true});
  const sent=JSON.parse(requests[0].input);
  assert.equal(sent.length,2);
  assert.match(sent[0].title,/goal = defend/);
  assert.match(sent[1].title,/Japan lost to Kenya/);
  for(const item of sent){
    assert.deepEqual(Object.keys(item).sort(),['id','summary','title']);
    assert.equal(item.title,item.summary);
  }
  assert.doesNotMatch(requests[0].input,/Alex|seeks to|fall to|https:|worldTicket/);
  await assert.rejects(send(allowed,{skipUnreviewed:true}));
  assert.equal(requests.length,1);
});

test('facts-only requests cannot relay a previously approved original or an incidental name',async t=>{
  const candidate=sample('Airport plans to provide sign language interpreters — By Example Author');
  const original=sample('An approved text without a public event','1');
  const active={...lease,approvedTextHashes:[candidate,original].map(publicTextFingerprint)};
  const {send,requests,review}=await service(t,active);
  const r=review.screen([candidate,original],active,{now,factsOnly:true});
  assert.deepEqual(r.approvedIds,['0']);assert.equal(r.counts.manual,0);
  await send([{...candidate,worldTicket:r.tickets[0].ticket}],{skipUnreviewed:true});
  const payload=JSON.parse(requests[0].input);
  assert.equal(payload.length,1);assert.equal(payload[0].title,payload[0].summary);
  assert.match(payload[0].title,/plans to provide sign language interpreters/);
  assert.doesNotMatch(requests[0].input,/Example|Author|https:|worldTicket/);
  await assert.rejects(approvedWorldTargets([{originalTitle:'valid',originalSummary:'valid'}],
    {review:true,factsOnly:true,endpoint:'https://local.invalid/generate',limit:50,
      request:async()=>Response.json({success:true,approvedIds:['0'],accountReady:true})}));
});

test('morning preview creates no claims, and an unverified account cannot allow new facts',()=>{
  const review=createWorldSharingReview();
  const preview=review.screen([safe],lease,{now,issue:false});
  assert.deepEqual(preview.approvedIds,['0']);assert.deepEqual(preview.tickets,[]);
  for(const value of [null,{...lease,version:1}]) {
    const result=review.screen([safe],value,{now});
    assert.deepEqual(result.approvedIds,[]);assert.equal(result.counts.account,1);
  }
});

test('new World approval sends only reviewed facts once, preserving all shared account files',async t=>{
  const {send,ticketed,requests,read}=await service(t);
  const row=ticketed();
  const options={skipUnreviewed:true};
  assert.equal((await send([row],options)).items.length,1);
  assert.equal(requests[0].store,false);
  const sent=JSON.parse(requests[0].input)[0];
  assert.deepEqual(Object.keys(sent).sort(),['id','summary','title']);
  assert.equal(sent.title,worldPublicFacts(safe,now).facts);
  assert.equal(sent.summary,sent.title);
  for(const v of [world.url,world.sourceUrl,row.original_title,row.worldTicket])assert.ok(!requests[0].input.includes(v));
  const ledger=await read('usage-2026-12-27');
  assert.equal(ledger.records[0].worldSharing.hashes[0].output,publicTextFingerprint(sent));
  assert.equal(ledger.records[0].status,'completed');
  assert.ok(!JSON.stringify(ledger).includes(row.original_title));
  assert.deepEqual(await read('allowance'),lease);assert.deepEqual(await read('account-review'),accountReview);
  await assert.rejects(send([row],options));
  assert.equal((await send([safe],options)).items.length,0);
  assert.equal(requests.length,1);
});

test('no raw text escalation or reuse by a different route, day, publisher, title or topic',async t=>{
  const {send,requests,review,ticketed}=await service(t);
  const options={skipUnreviewed:true};
  for(const diff of [{world:{...world,url:world.url+'0'}},{...sample('Library offers sign language tours')},{topic:'権利・制度'},
    {original_summary:'unverified'},{worldTicket:'invalid'},{id:'anything'}]){
    await assert.rejects(send([{...ticketed(),...diff}],options));
  }
  await assert.rejects(send([ticketed(),sample('not checked','1')],options));
  await assert.rejects(send([ticketed()],{...options,purpose:'public_event_summary'}));
  assert.equal(review.consume([ticketed()],lease,now+600000),null);
  assert.equal(review.consume([ticketed()],{...lease,utcDay:'2026-12-28'},now),null);
  assert.equal(review.consume([ticketed()],{...lease,checkedAt:'2026-12-27T04:00:00Z'},now),null);
  assert.equal(requests.length,0);
});

test('allowance, current settings and unresolved requests remain mandatory',async t=>{
  for (const reason of ['budget','settings','request']) {
    const {send,requests,write,ticketed}=await service(t,reason==='budget'?{...lease,dailyBudget:1}:lease);
    const item=ticketed();
    if(reason==='settings')await write('account-review',{...accountReview,status:'requires-review'});
    if(reason==='request')await write('inflight',{id:'test'});
    await assert.rejects(send([item],{skipUnreviewed:true}));
    assert.equal(requests.length,0);
  }
});

test('a Google 429 is followed by screening, one approved supplement and a separate hold in the same run',async t=>{
  const {send,requests,review}=await service(t);
  const env={WORLD_JP_CODEX_POST_EDIT:'1',WORLD_JP_CODEX_FALLBACK_ONLY:'1',CODEX_APP_SERVER_URL:'https://private.invalid'};
  for(const [key,value] of Object.entries(env)) {
    const old=process.env[key];process.env[key]=value;
    t.after(()=>{if(old===undefined)delete process.env[key];else process.env[key]=old;});
  }
  const {applyTranslations}=await import('../src/world-curate.mjs?sharing');
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push(new URL(url).pathname);
    if(url.startsWith('https://translate.googleapis.com/'))return new Response('',{status:429});
    if(url.endsWith('/health'))return Response.json({ok:true,provider:'codex_app_server',engine:'openai_complimentary',capabilities:['filter-approved-v1']});
    const body=JSON.parse(options.body);
    if(url.endsWith('/filter-approved')) {
      assert.equal(body.review,'world-missing-v1');
      return Response.json({success:true,accountReady:true,...review.screen(body.items,lease,{now})});
    }
    assert.ok(url.endsWith('/generate'));
    const rows=JSON.parse(body.source_text).items;
    assert.equal(rows.length,1);assert.ok(rows[0].worldTicket);
    return Response.json(await send(rows,{skipUnreviewed:true}));
  });
  const article=(text,idx)=>({originalTitle:text,originalSummary:text,id:world.url.replace('abc','abc'+idx),
    topicLabel:'教育',sourceMode:world.mode,sourceUrl:world.sourceUrl,publishedAt:world.publishedAt});
  const articles=[article('My son and his story',1),article(safe.original_title,2)];
  const result=await applyTranslations(articles,{cache:createTranslationCache([],'test'),allowPartial:true,now:()=>now});
  assert.deepEqual(calls,['/translate_a/single','/health','/filter-approved','/generate']);
  assert.equal(result.sharing.checked,2);assert.equal(result.sharing.sensitive,1);assert.equal(result.updated,1);
  assert.equal(requests.length,1);assert.equal(articles[0].title,'');
  assert.equal(articles[1].japanesePostEditEngine,'openai_complimentary');
  assert.ok(!JSON.stringify([articles,result]).includes('worldTicket'));
  assert.deepEqual(takeWorldReview(articles[1]),{});
});

test('check all candidates before applying 50-item limit and keep prior exact manual approvals',async()=>{
  const review=createWorldSharingReview();
  const current={...lease,approvedTextHashes:[publicTextFingerprint(sample('Manually checked public news'))]};
  const synth=(text)=>({originalTitle:text,originalSummary:text,id:world.url,topicLabel:'教育',
    sourceUrl:world.sourceUrl,sourceMode:world.mode,publishedAt:world.publishedAt});
  const entries=[synth('Manually checked public news'),...Array.from({length:75},()=>synth('Unreviewed text')),
    ...Array.from({length:55},()=>synth(safe.original_title))];
  let counts;
  const selected=await approvedWorldTargets(entries,{endpoint:'https://service.invalid/generate',limit:50,review:true,onReview:c=>counts=c,
    request:async(url,init)=>Response.json({success:true,accountReady:true,...review.screen(JSON.parse(init.body).items,current,{now})})});
  assert.equal(selected.length,50);assert.equal(selected[0],entries[0]);
  assert.equal(counts.checked,131);assert.equal(counts.manual,1);assert.equal(counts.automatic,55);assert.equal(counts.review,75);
  assert.deepEqual(takeWorldReview(selected[0]),{});
  assert.ok(takeWorldReview(selected[1]).worldTicket);
  assert.deepEqual(takeWorldReview(selected[1]),{});
});

test('the translation monitor reports review outcomes without sharing article content',async()=>{
  let body;
  const core={info(){},warning(){},summary:{addHeading(){return this;},addRaw(){return this;},async write(){}}};
  const github={paginate:async()=>[],rest:{issues:{async create(input){body=input.body;}}}};
  const context={repo:{owner:'test',repo:'app'},serverUrl:'https://github.com',runId:1};
  const checkedAt=new Date(now).toISOString();
  await report({core,github,context},{checkedAt,pending:[{article:safe}],google:{requests:1,rateLimited:1,requested:1,failures:1,deferred:1},
    supplement:{updated:1,sharing:{checked:2,manual:0,automatic:1,sensitive:1,review:0,source:0,account:0}}},{checkedAt});
  assert.match(body,/共有確認 2 件、今回の確認で利用可 1 件/);
  assert.match(body,/共有制限 1 件/);
  assert.ok(!body.includes(safe.original_title));
});

const civicItem=(name,day,text)=>({...sample(text),topic:'アクセシビリティ・情報保障',
  world:{...world,mode:'regional-fresh',sourceUrl:'https://'+name,publishedAt:day+'T12:00:00Z'}});
const municipal=civicItem('pocosdecaldas.mg.gov.br','2026-12-17',
  'Profissionais da Rede Municipal de Ensino concluem curso de Libras com apresentação musical');

test('new sources require a confirmed date, service, topic and complete text',async t=>{
  const cases=[
    municipal,
    civicItem('prefeituradebelfordroxo.rj.gov.br','2026-12-11','Secretaria Municipal de Educação realiza cerimônia de formatura de 108 alunos do curso da Língua Brasileira de Sinais (LIBRAS) – Prefeitura de Belford Roxo'),
    civicItem('www.ufficiostampa.provincia.tn.it','2026-12-04','Si rafforza lo Sportello Sordità: servizio affidato all’Ens fino al 2029'),
    civicItem('www.pmpf.rs.gov.br','2026-12-03','Prefeitura lança programa para ampliar acessibilidade de libras nos serviços municipais'),
    civicItem('www.autostrade.it','2026-12-03','ENTE NAZIONALE SORDI E AUTOSTRADE PER L’ITALIA: AL VIA LA SPERIMENTAZIONE CON LINGUA DEI SEGNI NEI PRIMI CASELLI'),
    civicItem('lucasdorioverde.mt.gov.br','2026-11-07','Curso de Libras forma 24 profissionais da Rede Municipal de Educação'),
  ];
  for (const item of cases) {
    const when=Date.parse(item.world.publishedAt)+86400000;
    assert.ok(worldPublicFacts(item,when).facts);
    for (const patch of [{topic:'医療・補聴'},{topic:'一般'},{original_summary:'cancelled'},
      {...sample('Library offers sign language tours'),world:item.world},
      ...[' by Alex Example',' patient',' não',' | família',' Email a@example.org'].map(suffix=>({
        original_title:item.original_title+suffix,original_summary:item.original_summary+suffix})),
      ...[{publishedAt:new Date(when).toISOString()},{mode:'major-media'},{url:'https://example.org/a'},
        {sourceUrl:item.world.sourceUrl+'.example'}].map(values=>({world:{...item.world,...values}}))])
      assert.equal(worldPublicFacts({...item,...patch},when).facts,undefined);
    assert.equal(worldPublicFacts(item,when+45*86400000).facts,undefined);
  }
  const {send,ticketed,requests}=await service(t);
  await send([ticketed(municipal)],{skipUnreviewed:true});
  assert.equal(requests[0].model,'gpt-6.1-sol');
  assert.match(requests[0].input,/municipal education staff completed/);
  assert.doesNotMatch(requests[0].input,/Profissionais|https|\.gov|original_/);
});

test('association grammar preserves status and audience and rejects unknown suffixes',()=>{
  const make=text=>({...sample(text),world:{...world,sourceUrl:'https://www.bda.org.uk/',
    url:'https://www.bda.org.uk/2026/12/26/service',mode:'official-feed'}});
  for (const status of ['plans to launch','will launch','launches','calls for'])
    for (const topic of ['sign language workshops','captioned tours','deaf awareness training']) {
      const title='BDA '+status+' '+topic+' for teachers';
      const item=make(title);
      assert.equal(worldPublicFacts(item,now).facts,
        'actor = British Deaf Association. action = '+status+' '+topic+'. audience = teachers');
      for (const extra of [' denied',' for Jane',' with patients',' by Alex','?',' online',' 2026',' not'])
        assert.equal(worldPublicFacts(make(title+extra),now).facts,undefined);
      assert.equal(worldPublicFacts({...item,world:{...item.world,url:'https://www.bda.org.uk/2020/01/01/service'}},now).facts,undefined);
    }
});

test('even verified Terra headroom cannot substitute for Sol on a World fact request',async t=>{
  const light={model:'gpt-5.6-terra',eligible:true,modelAccessVerified:true,groupDailyLimit:10000000};
  const review={...accountReview,groups:{...groups,light}};
  const allowance={...lease,accountReview:review,observedGroupTokens:1000000,
    groups:{high:{...groups.high,observedGroupTokens:1000000},light:{...light,observedGroupTokens:0}}};
  const {send,ticketed,write,requests}=await service(t,allowance);
  await write('account-review',review);
  await assert.rejects(send([ticketed(municipal)],{skipUnreviewed:true}),/Sol headroom/);
  assert.equal(requests.length,0);
});

test('no raw manual approval may ride with automatic fact tickets',async t=>{
  const manual=sample('Reviewed notice','1');
  const {send,ticketed,requests}=await service(t,{...lease,approvedTextHashes:[publicTextFingerprint(manual)]});
  await assert.rejects(send([ticketed(municipal),manual],{skipUnreviewed:true}),/Cannot mix/);
  assert.equal(requests.length,0);
});

test('the Trento service desk is classified as access before sharing review',async()=>{
  const {parseItems}=await import('../src/world-curate.mjs');
  const text='Si rafforza lo Sportello Sordità: servizio affidato all’Ens fino al 2029';
  const xml='<item><title>'+text+'</title><source url="https://www.ufficiostampa.provincia.tn.it">Trento</source>'+
    '<link>'+world.url+'</link><pubDate>2026-12-04T12:37:00Z</pubDate></item>';
  const [article]=parseItems(xml,{sourceMode:'regional-fresh',topic:'general',lookback:45,region:'europe'},now);
  assert.equal(article.topicLabel,'アクセシビリティ・情報保障');
});

import {correctWorldTopic} from '../src/lib/world-queue.mjs';
import {publicReviewGroups} from '../src/lib/world-review-priority.mjs';

const newNotices = [
  ["City council plans to launch sign language workshops for teachers","plans to launch"],
  ["Prefeitura vai oferecer curso gratuito de Libras para servidores","will offer"],
  ["El museo ofrecerá visitas en lengua de signos para estudiantes","will offer"],
  ["Le musée proposera des visites en LSF pour les élèves","will offer"],
  ["Il Comune avvia un corso di LIS per docenti","starts"],
  ["Die Stadt plant Gebärdensprachkurse für Lehrkräfte","plans"],
  ["وزارة التعليم تخطط لإطلاق دورة في لغة الإشارة للمعلمين","plans to launch"],
  ["서울시, 직원 대상 수어 교육 도입 예정","plans to introduce"],
  ["Belediye personel için işaret dili kursu başlatacak","will start"],
  ["市立圖書館將推出手語導覽","will launch"],
];

test('new announcements retain status and send only closed vocabulary on the Sol route',async t=>{
  const {send,ticketed,requests}=await service(t);
  const items=newNotices.map(([title,action],index)=>{
    const item=sample(title,String(index));
    const {facts}=worldPublicFacts(item,now);
    assert.ok(facts?.includes('action = '+action+'.'),title);
    for (const change of [' Alex Example',' cancelled',' patient',' 手術',' 환자','?','@example.org','\u200b']) {
      assert.ok(!worldPublicFacts(sample(title+change),now).facts,title+change);
    }
    assert.ok(!worldPublicFacts({...item,original_summary:title+' changed'},now).facts);
    return ticketed(item);
  });
  for(let i=0;i<items.length;i+=5) await send(items.slice(i,i+5),{skipUnreviewed:true});
  assert.ok(requests.every(r=>r.model==='gpt-6.1-sol'));
  const sent=requests.flatMap(r=>JSON.parse(r.input));
  assert.equal(sent.length,items.length);
  for(const row of sent){
    assert.deepEqual(Object.keys(row).sort(),['id','summary','title']);
    assert.equal(row.summary,row.title);
    assert.ok(!row.title.includes(newNotices[Number(row.id)][0]));
    assert.match(row.title,/^actor = [A-Za-z ]+\. action = [A-Za-z ]+\. service = [A-Za-z ]+(\. audience = [A-Za-z ]+)?$/);
  }
});

test('reviewed article is pinned and held publishers cannot use automatic review',()=>{
  const title='Never an afterthought: BSL, Deaf visibility and Scotland’s 200-year lead';
  const item={...sample(title),topic:'一般',world:{sourceUrl:'https://deafaction.org/',mode:'official-feed',
    url:'https://deafaction.org/ceo-blog/bsl-deaf-visibility-never-an-afterthought/',publishedAt:'2026-12-22T12:27:44.000Z'}};
  assert.match(worldPublicFacts(item,now).facts,/British Sign Language/);
  for (const diff of [{topic:'教育'},{original_summary:title+'!'},{original_title:title+'!'},
    {world:{...item.world,url:item.world.url+'?other'}},{world:{...item.world,publishedAt:'2026-12-22T12:27:45.000Z'}}])
    assert.ok(!worldPublicFacts({...item,...diff},now).facts);
  assert.ok(!worldPublicFacts(item,now+46*86400000).facts);
  const rows=['www.theguardian.com','www.thestar.com.my','www.peopo.org','www.nn.de','www.bbc.com.invalid']
    .map((host,i)=>({...sample(newNotices[0][0],String(i)),world:{...world,sourceUrl:'https://'+host}}));
  assert.deepEqual(createWorldSharingReview().screen(rows,lease,{now,factsOnly:true}).approvedIds,[]);
});

test('only the verified legacy sportello entry changes topic and priority cannot grant sharing',()=>{
  const title='Si rafforza lo Sportello Sordità: servizio affidato all’Ens fino al 2029';
  const a={sourceUrl:'https://www.ufficiostampa.provincia.tn.it',sourceMode:'regional-fresh',id:world.url,
    topic:'sports',topicLabel:'デフスポーツ',originalTitle:title,originalSummary:title,publishedAt:'2026-12-04T12:37:00.000Z'};
  assert.equal(correctWorldTopic(a).topic,'accessibility');
  for(const diff of [{sourceUrl:'https://www.example.org'},{originalSummary:'other'},{publishedAt:world.publishedAt}])
    assert.equal(correctWorldTopic({...a,...diff}).topic,'sports');
  const french='Entreprise rend son service client accessible aux sourds';
  assert.equal(publicReviewGroups([{...a,originalTitle:french,originalSummary:french}],now).length,1);
  assert.ok(!worldPublicFacts(sample(french),now).facts);
});

import {factReviewCards} from '../src/lib/world-review-cards.mjs';
import {storyKey} from '../src/lib/world-queue.mjs';

const announcement='British Deaf Association will offer sign language classes for teachers';
const reportTitle='BDA ofrecerá clases de lengua de signos para docentes';
const bulletin=(title=announcement,link='https://bda.org.uk/2026/12/26/classes',time=now-86400000)=>
  '<item><title><![CDATA['+title+']]></title><link>'+link+'</link><pubDate>'+new Date(time).toUTCString()+'</pubDate></item>';
const feedResponse=(items=bulletin())=>new Response('<rss version="2.0"><channel>'+items+'</channel></rss>',
  {headers:{'Content-Type':'application/rss+xml; charset=UTF-8'}});

test('official RSS can corroborate a new report in a different language without sharing source text',async t=>{
  const calls=[];
  const {review,send,requests,ticketed}=await service(t,lease,async(url,init)=>{
    assert.equal(url,'https://bda.org.uk/feed/');assert.equal(init.redirect,'error');
    assert.equal(init.body,undefined);assert.ok(!JSON.stringify(init).includes('BDA'));
    calls.push(url);return feedResponse();
  });
  const item=sample(reportTitle);
  const screen=()=>review.screen([item],lease,{now,issue:false,factsOnly:true});
  assert.deepEqual(screen().approvedIds,[]);
  await Promise.all([review.prepare([item],now),review.prepare([item],now)]);
  assert.equal(calls.length,1);
  assert.deepEqual(screen().officialReview,{matched:1,unconfirmed:0});
  const altered={...ticketed(item),original_summary:reportTitle+' cancelled'};
  assert.equal(review.consume([altered],lease,now),null);
  await send([ticketed(item)],{skipUnreviewed:true});
  assert.equal(requests.length,1);assert.equal(requests[0].model,'gpt-6.1-sol');
  const [out]=JSON.parse(requests[0].input);
  assert.equal(out.title,'actor = British Deaf Association. action = will offer. service = sign language classes. audience = teachers');
  assert.deepEqual(out,{id:'0',title:out.title,summary:out.title});
  assert.doesNotMatch(requests[0].input,/https|ofrecerá|<item|2026|BDA|worldTicket/);
  const proof=ticketed(item);
  assert.equal(review.consume([proof],lease,now+600001),null);
});

test('time, identity, action, participants, provenance and ambiguous bulletins fail closed',async()=>{
  const item=sample(reportTitle);
  for(const xml of [
    bulletin(announcement.replace('will offer','offers')),bulletin(announcement.replace('teachers','students')),
    bulletin(announcement.replace('classes','workshops')),bulletin(announcement.replace('British Deaf Association','RNID')),
    bulletin(announcement+' cancelled'),bulletin(announcement+' for Jane'),bulletin(announcement+' for patients'),
    bulletin(announcement,'https://bda.org.uk.evil.example/post'),bulletin(announcement,'https://bda.org.uk/2015/11/01/news'),
    bulletin(undefined,undefined,now+1000),bulletin(undefined,undefined,now-6*86400000),
    bulletin()+bulletin(),bulletin()+bulletin(announcement.replace('will offer','offers')),
    bulletin().replace('</title>','</title><title>unexpected</title>'),
    '<!DOCTYPE foo>'+bulletin(),'<!--'+bulletin()+'-->', '<description><![CDATA['+bulletin()+']]></description>',
  ]){
    const review=createWorldSharingReview({request:async()=>feedResponse(xml)});
    await review.prepare([item],now);
    assert.deepEqual(review.screen([item,sample(announcement,'1')],lease,{now,factsOnly:true}).approvedIds,[]);
  }
  for(const request of [async()=>{throw Error('timeout')},async()=>new Response('',{status:429}),
    async()=>new Response('',{status:302}),async()=>new Response('<html>busy</html>'),async()=>feedResponse(' '.repeat(1048576)+bulletin())]){
    const r=createWorldSharingReview({request});await r.prepare([item],now);
    assert.deepEqual(r.screen([item,safe],lease,{now,factsOnly:true}).approvedIds,[safe.id]);
  }
});

test('no official request for unregistered, sensitive or altered articles',async()=>{
  let calls=0;
  const review=createWorldSharingReview({request:async()=>{calls++;return feedResponse()}});
  const x=sample(reportTitle);
  const rows=[{...x,topic:'医療・補聴'},{...x,original_summary:'A personal account'},
    {...x,world:{...world,sourceUrl:'https://new.example.org'}},{...x,world:{...world,url:world.url+'&x=1'}},
    {...x,world:{...world,publishedAt:new Date(now-8*86400000).toISOString()}},
    sample(reportTitle+' John'),sample(reportTitle+' patient'),sample(reportTitle+'?'),
    sample(reportTitle+' https://example.com'),sample(reportTitle+' cancelled'),sample(reportTitle+' surgery')];
  await review.prepare(rows,now);assert.equal(calls,0);
  assert.deepEqual(review.screen(rows,lease,{now,factsOnly:true}).approvedIds,[]);
});

test('pending review cards contain only controlled hints and never grant transmission',()=>{
  const make=(text,sourceUrl='https://unknown.example')=>({article:{id:world.url,sourceUrl,
    sourceMode:world.mode,publishedAt:world.publishedAt,originalTitle:text,originalSummary:text,topicLabel:'教育'}});
  const x=make('Public library launches sign language training for teachers');
  const y=make('Museum launches sign language training for teachers');
  const cards=factReviewCards([x,y,make('Mother offers sign language courses'),make('Hospital launches sign language training'),
    make('Museum offers sign language classes','https://www.theguardian.com')],new Set([storyKey(y.article)]),now);
  assert.equal(cards.length,1);assert.equal(cards[0].position,1);assert.equal(cards[0].requires,'publisher');
  assert.deepEqual(cards[0].subjects,['講座・研修']);
  assert.doesNotMatch(JSON.stringify(cards),/https|unknown\.example|library|training|teachers/i);
});

test('recognised third-party programmes need independent proof even if a legacy parser knows the words',async()=>{
  const review=createWorldSharingReview({request:async()=>feedResponse()});
  const item=sample(announcement);
  const row=title=>({...sample(title),world:{...world,mode:'official-feed',
    sourceUrl:'https://bda.org.uk/',url:'https://bda.org.uk/2026/12/26/classes'}});
  const direct=row(announcement);
  assert.deepEqual(review.screen([item,direct],lease,{now}).approvedIds,[]);
  await review.prepare([item],now);
  assert.deepEqual(review.screen([direct],lease,{now}).approvedIds,['0']);
  for(const d of [{url:direct.world.url+'-different'},{publishedAt:new Date(now-86400001).toISOString()},
    {sourceUrl:'https://rnid.org.uk/',url:'https://rnid.org.uk/2026/12/26/classes'}]){
    assert.deepEqual(review.screen([{...direct,world:{...direct.world,...d}}],lease,{now}).approvedIds,[]);
  }
  const prior=sample('Deafblind International (DbI) Outdoor Network Annual Activity Week Report 2025');
  const grant=sample('Deafblind UK secures £249,836 from The National Lottery Heritage Fund to preserve 100 years of deafblind heritage','1');
  assert.deepEqual(review.screen([prior,grant],lease,{now}).approvedIds,['0','1']);
});

test('a new collection starts fresh after feed expiry and no stale bulletin authorizes a changed action',async()=>{
  let hits=0;
  const review=createWorldSharingReview({request:async()=>feedResponse(bulletin(++hits===1?announcement:announcement.replace('will offer','offers')))});
  const item=sample(reportTitle);
  await review.prepare([item],now);
  assert.equal(review.screen([item],lease,{now}).officialReview.matched,1);
  const later=now+610000;
  await review.prepare([item],later);
  assert.equal(hits,2);
  assert.equal(review.screen([item],lease,{now:later}).officialReview.unconfirmed,1);
});


const civicReport=(title,sourceUrl='https://www.bbc.com',mode='regional-fresh')=>({
  ...sample(title),topic:'アクセシビリティ・情報保障',world:{...world,sourceUrl,mode},
});
const rafaelNews='San Rafael municipal inspectors wear T-shirts with Braille and sign language';
const rafaelRelease='Inspectores municipales de San Rafael ya utilizan remeras con braille y lengua de señas';
const seoulNews='Seoul opens registration for sign language classes for citizens';
const seoulRelease='서울시, 시민 대상 수어교실 수강생 모집';
const belfordNews='Belford Roxo: 125 municipal education staff completed a Brazilian Sign Language course';
const belfordRelease='Curso de Libras forma 125 profissionais da Rede Municipal de Ensino';
const cities=[
  [rafaelNews,rafaelRelease,'https://www.sanrafael.gov.ar/feed/','San Rafael municipal inspectors'],
  [seoulNews,seoulRelease,'https://mediahub.seoul.go.kr/news/rss/','opens registration for'],
  [belfordNews,belfordRelease,'https://prefeituradebelfordroxo.rj.gov.br/feed/','participants = 125'],
  ['Belford Roxo abre inscripciones para el curso de lengua de señas brasileña',
    'Prefeitura de Belford Roxo abre inscrições para o curso de Libras',
    'https://prefeituradebelfordroxo.rj.gov.br/feed/','opens registration for'],
];
test('civic facts survive a new route only with a new check and a new ticket',async t=>{
  for(const [title,release,url,result] of cities){
    const calls=[];
    const {review,requests,send,ticketed}=await service(t,lease,async(endpoint,options)=>{
      calls.push(endpoint);assert.equal(options.redirect,'error');assert.equal(options.body,undefined);
      return feedResponse(bulletin(release,new URL(url).origin+'/notice'));
    });
    const original=civicReport(title);
    const updated={...original,world:{...original.world,mode:'regional-multilingual',
      url:'https://news.google.com/rss/articles/new0123456789abc?oc=5'}};
    assert.deepEqual(review.screen([updated],lease,{now}).approvedIds,[]);
    await review.prepare([original,updated],now);
    assert.deepEqual(calls,[url]);
    const old=ticketed(original);
    assert.equal(review.consume([{...updated,worldTicket:old.worldTicket}],lease,now),null);
    await send([ticketed(updated)],{skipUnreviewed:true});
    assert.equal(requests[0].model,'gpt-6.1-sol');
    const [out]=JSON.parse(requests[0].input);
    assert.ok(out.title.includes(result));assert.equal(out.summary,out.title);
    assert.deepEqual(Object.keys(out).sort(),['id','summary','title']);
    for(const part of [title,release,url,'http','worldTicket','2026-12','<item>'])assert.ok(!requests[0].input.includes(part));
  }
});

test('changed public status, quantities, duplicated or stale notices cannot grant civic sharing',async()=>{
  for(const [title,release,url] of cities){
    const item=civicReport(title);
    const link=new URL(url).origin+'/notice';
    const ok=bulletin(release,link);
    const changed=release.replace('125','126').replace('수강생 모집','개강')
      .replace('abre inscrições para','inicia').replace('ya utilizan','no utilizan');
    assert.notEqual(changed,release);
    for(const xml of [bulletin(changed,link),ok+ok,ok.replace(link,'https://attacker.invalid/item'),
      bulletin(release,link,now),bulletin(release,link,now-6*86400000),bulletin(release+' cancelled',link),
      bulletin(release+' patient',link),ok.replace('</pubDate>','</pubDate><pubDate>invalid</pubDate>')]){
      const r=createWorldSharingReview({request:async()=>feedResponse(xml)});
      await r.prepare([item],now);
      assert.deepEqual(r.screen([item],lease,{now}).approvedIds,[]);
    }
    let count=0;
    const r=createWorldSharingReview({request:async()=>{count++;return feedResponse(ok)}});
    const bad=[{...item,topic:'医療・補聴'},{...item,original_summary:'private details'},
      ...[' patient',' surgery',' name@example.invalid',' 個人名',' 취소',' 010-0000-0000','?','\u200b'].map(s=>civicReport(title+s)),
      ...[{sourceUrl:'https://www.bbc.com.invalid'},{sourceUrl:'https://www.bbc.com/path'},
        {mode:'official-feed'},{url:world.url+'&extra=1'},{publishedAt:new Date(now-8*86400000).toISOString()}]
        .map(delta=>({...item,world:{...item.world,...delta}}))];
    await r.prepare(bad,now);assert.equal(count,0);
    assert.deepEqual(r.screen(bad,lease,{now,factsOnly:true}).approvedIds,[]);
  }
});

test('changed transport for reviewed records still requires original agency evidence and exact report metadata',async()=>{
  const at=Date.parse('2026-12-29T01:51:05.065Z');
  for(const [title,source,mode,second,topic,stamp,host] of [
    ['Lagos cuts imports with local Braille, sign language materials','https://punchng.com','major-media-fresh','major-media','アクセシビリティ・情報保障','2026-12-28T23:08:37.000Z','punchng.com'],
    ['법무부, 시각·청각장애 수용자용 점자 책자·수어 영상 배포','https://www.mp-news.com','regional-fresh','regional-multilingual','権利・制度','2026-12-23T01:26:03.000Z','www.moj.go.kr'],
  ]){
    const item={...sample(title),topic,world:{...world,sourceUrl:source,mode,publishedAt:stamp}};
    const other={...item,world:{...item.world,mode:second,url:world.url.replace('abc','def')}};
    assert.equal(worldPublicFacts(item,at).claim.feed,worldPublicFacts(other,at).claim.feed);
    assert.equal(worldPublicFacts({...other,world:{...other.world,publishedAt:new Date(at).toISOString()}},at).facts,undefined);
    const calls=[];
    const review=createWorldSharingReview({request:async u=>{
      calls.push(new URL(u).hostname);
      return new Response('<div class="artclView">correction</div>',{headers:{'Content-Type':'text/html'}});
    }});
    const bad=[{...item,original_title:title+' person'},{...item,original_summary:title+' health'},
      {...item,topic:'医療・補聴'},...[{sourceUrl:source+'.invalid'},{mode:'official-feed'},
        {url:world.url+'&x=1'},{publishedAt:new Date(at-1000).toISOString()}].map(d=>({...item,world:{...item.world,...d}}))];
    await review.prepare(bad,at);assert.deepEqual(calls,[]);
    await review.prepare([item,other],at);assert.deepEqual(calls,[host]);
    const screen=review.screen([item,other,...bad],lease,{now:at,issue:false,factsOnly:true});
    assert.equal(screen.officialReview.unconfirmed,2);assert.deepEqual(screen.approvedIds,[]);
  }
});
