import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {contextPolicy,contextReason,directReview} from '../src/lib/world-direct.mjs';
import {decide,wire,projectNotice,importNotices as receive} from '../src/lib/world-auto.mjs';
import {releaseHash} from '../src/lib/world-release.mjs';
import {storyKey} from '../src/lib/world-queue.mjs';
import {prepareWorldPublication} from '../src/lib/publication-quality.mjs';
const now=Date.now(), iso=new Date(now-60000).toISOString();
const token=Buffer.concat([Buffer.from([8,19,34,65]),Buffer.from('AU_yq'+'a'.repeat(60))]).toString('base64url');
const originalTitle='City opens registration for beginner sign language classes';
const article={originalTitle,originalSummary:originalTitle,id:'https://news.google.com/rss/articles/'+token+'?oc=5',
  sourceUrl:'https://www.bbc.com',sourceMode:'regional-fresh',topic:'education',topicLabel:'教育',
  sourceName:'PRIVATE',_thumbnailCandidate:'PRIVATE',publishedAt:iso};
const ctx={now,checkedAt:iso,ledger:{entries:[]},previous:[{...article,id:'https://example.org',originalTitle:'Other',originalSummary:'Other'}],
  reviewRequired:[],published:{}};
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
import {pageRoute,pageReceipt,checkedYear} from '../src/lib/world-page.mjs';
import {agrees,confirmPages} from '../ops/world/pages.mjs';
import {planReview} from '../ops/world/review.mjs';
import {retryPrefix} from '../ops/world/terms.mjs';
function signed(b){
  const message=releaseHash([contextPolicy,b.checkedAt,b.generatedAt,b.digest]);
  return {...b,policy:contextPolicy,signature:sign(null,Buffer.from(message),privateKey).toString('base64')};
}
const importNotices=(b,c)=>receive(b,c,publicKey);

import {directSource,projectDirect as checkDirect} from '../src/lib/world-auto.mjs';
import {regionalDesk,quantityType,pairedCount} from '../src/lib/world-evidence.mjs';

const canonical=a=>projectNotice(a,now).article?.title??'PRIVATE';
const digestNotice=a=>releaseHash([contextPolicy,a.originalTitle,canonical(a)]);
const item={...wire(article),noticeDigest:digestNotice(article)};
const batch=signed({version:1,items:[item],digest:releaseHash([item]),checkedAt:iso,generatedAt:iso});
function row(a=article,props={}){
  const r={article:a,phase:'review',version:'hy-mt3-q4-terms1',warnings:[],hold:false,
    first:now/1000-60,passed:true,match:true,end:true,draft:[canonical(a),canonical(a)],...props};
  if(!Object.hasOwn(r,'context'))r.context={id:releaseHash([contextPolicy,a.originalTitle,r.draft[0]]),
    margins:[-400,-400,-400,-400],scores:[10,300,200,400,15,300,200,500,9000,280,8900,100],
    probes:[500,400,6000,480,330,6500],parts:[],topicContrast:[300,300]};
  return {...r,fingerprint:releaseHash([r.version,a,r.draft])};
}
function decision(r,overrides={}){
  const key=storyKey(r.article);
  return decide({...ctx,rows:{[key]:r},...overrides})[key];
}
test('secondary FP32 checks require an exact pair, a unique source, and no veto',()=>{
  const original=row(),r=original.context;
  const proof={id:r.id,version:'labse-fp32-1',e5:true,rank:1,count:599,lead:980,score:8400,
    full:[9400,300,8900,200],parts:[]};
  assert.equal(decision(original,{alignmentRequired:true}),'unchecked');
  r.alignment=proof;
  assert.equal(decision(original,{alignmentRequired:true}),'ready');
  r.scores[8]=4800;
  assert.equal(decision(original),'ready');
  for(const fields of [{score:6499},{lead:499},{lead:0},{count:1},{count:601},{id:'other'},
    {rank:2},{e5:1},{version:'old'},{full:[8800,1050,9000,100]},{parts:[proof.full]},
    {full:[9200,8600,8900,10]},{full:[9000,0,5400,0]}]){
    r.alignment={...proof,...fields};
    assert.notEqual(decision(original),'ready',JSON.stringify(fields));
  }
  r.alignment=proof;
  r.scores[9]=801;
  assert.equal(decision(original),'entailment');
  r.scores[9]=100;
  original.safetyLock='individual';
  assert.equal(decision(original),'safety-lock');
  delete original.safetyLock;
  r.scores[0]=9600;
  assert.equal(decision(original),'entity');
});

test('reviewed desks must match publisher, edition, topic and week',()=>{
  for(const [host,title] of [['news.tvb.com','公共手語服務'],['almomento.net','Curso de lengua de señas']]){
    for(const sourceMode of ['major-media-fresh','regional-fresh']){
      const r={...article,sourceMode,sourceUrl:'https://'+host,originalTitle:title};
      assert.equal(regionalDesk(r,now),true);
      assert.ok(directSource(r,now).article);
      for(const override of [{sourceUrl:'https://'+host+'.invalid'},{sourceMode:'major-media'},{topic:'health'},
        {originalTitle:'Entertainment'},{publishedAt:new Date(now-8*86400000).toISOString()}])
        assert.equal(regionalDesk({...r,...override},now),false);
    }
  }
});

test('section checks bind the full title and reject swapped actors, missing topics, or dates',()=>{
  const d=iso.slice(0,10).replaceAll('-','');
  const src=d+' 市立圖書館提供手語服務｜大學提供手語教育';
  const ja=d+' 市立図書館が手話サービスを提供｜大学が手話教育を提供';
  const a={...article,sourceUrl:'https://news.pts.org.tw',sourceMode:'major-media-fresh',
    originalTitle:src,originalSummary:src,title:ja};
  const accepted=checkDirect(a,now);
  assert.equal(accepted.article.originalTitle,src);
  assert.equal(accepted.article.title,ja);
  for(const title of [ja.split('｜')[0],ja.replace(d,'20250101'),ja.replace('大学','病院'),
    d+' 大学が手話教育を提供｜市立図書館が手話サービスを提供',ja.replace('手話教育','音楽教育'),ja+'｜別の内容'])
    assert.equal(checkDirect({...a,title},now).article,undefined);
  const left='Library offers sign language classes', right='Museum offers sign language classes';
  const h={...article,originalTitle:left+' — '+right,title:'図書館が手話教室を提供 — 博物館が手話教室を提供'};
  assert.equal(checkDirect(h,now).article.title,h.title);
  assert.equal(checkDirect({...h,title:h.title.replace('博物館','大学')},now).article,undefined);
  const r=row({...h,originalSummary:h.originalTitle},{draft:[h.title,h.title]});
  r.context.parts=[[9000,0,9000,0],[9000,0,9000,0]];
  assert.equal(decision(r),'direct');
  r.context.parts[1]=[1200,8700,8900,0];
  assert.equal(decision(r),'clauses');
  assert.notEqual(decision({...r,draft:[ja,ja]}),'direct');
});

test('local notice is published from closed vocabulary only and survives the website gate',()=>{
  assert.equal(decision(row()),'ready');
  const articles=importNotices(batch,ctx);
  assert.equal(articles.length,1);
  const out=prepareWorldPublication({articles},{ledger:ctx.ledger});
  assert.equal(out.articles[0].title,'市が初心者向け手話教室の申し込み受付を開始');
  assert.doesNotMatch(JSON.stringify([batch,out]),/PRIVATE|draft|_thumbnailCandidate|human-review/);
  assert.deepEqual(importNotices(batch,{...ctx,previous:articles}),[]);
  assert.deepEqual(importNotices(batch,{...ctx,published:{[storyKey(article)]:iso}}),[]);
  for(const status of ['held','excluded','archived'])
    assert.deepEqual(importNotices(batch,{...ctx,ledger:{entries:[{id:item.id,status,reason:'duplicate'}]}}),[]);
});
test('frozen drafts, explicit holds, date, replays, scope and metadata injection',()=>{
  for(const props of [{hold:true},{passed:false},{end:false},{warnings:['digits']},{phase:'waiting'},{first:0},
      {version:'future'},{match:false},{draft:['病院','病院']}])
    assert.notEqual(decision(row(article,props)),'ready');
  assert.equal(decision({...row(),fingerprint:'bad'}),'quality');
  assert.equal(decision(row(),{reviewRequired:[storyKey(article)]}),'hold');
  assert.equal(decision(row({...article,originalSummary:originalTitle+' more'})),'scope');
  assert.equal(decision(row({...article,topic:'health'})),'medical');
  for(const props of [{id:article.id+'&contact=PRIVATE'},{id:article.id.replace('CBMi','DBMi')},
    {sourceUrl:'https://unreviewed.invalid'},{sourceUrl:article.sourceUrl+'/?PRIVATE'},{publishedAt:'2020-01-01T00:00:00.000Z'}])
    assert.ok(!projectNotice({...item,...props},now).article);
  for(const props of [{checkedAt:'bad'},{digest:'bad'},{generatedAt:'2020-01-01T00:00:00Z'},
    {items:[{...item,originalTitle:'Something else'}]}])assert.throws(()=>importNotices({...batch,...props},ctx));
  const items=[{...item,sourceName:'PRIVATE'}];
  assert.throws(()=>importNotices({...batch,items,digest:releaseHash(items)},ctx));
});
test('multilingual public service announcements and near misses',()=>{
  for(const t of ['Library offers sign language workshops','City council adds live captions to its meeting broadcasts',
    '시립박물관, 모든 전시 영상에 자막 제공','시, 초급 수어 교실 수강생 모집 시작',
    'Prefeitura abre inscrições para curso básico de língua de sinais',
    'Museu municipal oferece visitas guiadas com intérprete de língua de sinais',
    'El municipio abre la inscripción para un taller inicial de lengua de señas',
    'La biblioteca pública añade subtítulos a sus videos informativos'])
    assert.equal(decision(row({...article,originalTitle:t,originalSummary:t})),'ready',t);
  for(const t of ['City may open registration for beginner sign language classes',
    'Library does not offer sign language workshops','City hospital adds live captions to its patient information sessions',
    '시, 가족 대상 초급 수어 교실 수강생 모집 시작','시립박물관, 일부 전시 영상에 자막 미제공',
    '공공도서관, 안내 창구에 수어 통역 서비스 도입할 듯','Prefeitura deve abrir inscrições para curso básico de língua de sinais',
    'Museu municipal oferece visitas guiadas para famílias com intérprete de língua de sinais',
    'Câmara municipal deixa de transmitir sessões com legendas em tempo real',
    'El municipio abriría la inscripción para un taller inicial de lengua de señas',
    'La biblioteca pública añade subtítulos a sus videos sobre vacunación',
    'El centro cultural incorpora a la intérprete PRIVATE en su mostrador de atención',
    '농아인복지관, 농인 대상 ‘PRIVATE’ 수어 교육',originalTitle+' | By PRIVATE',originalTitle+'. By PRIVATE',
    originalTitle+' PRIVATE',originalTitle+'\n',originalTitle+' 1234567'])
    assert.ok(!projectNotice({...item,originalTitle:t},now).article,t);
});

import {directProvider,directWire,projectDirect} from '../src/lib/world-auto.mjs';

const translated='市が初級手話教室の登録を開始';
const direct=directWire({...article,title:translated});
test('actual local translation is used verbatim, bound to its draft and checked again on import',()=>{
  const draft=[translated,translated];
  assert.equal(decision(row(article,{draft})),'direct');
  assert.notEqual(decision({...row(),draft}),'direct');
  for(const changes of [{match:false},{warnings:['number']},{end:false},{hold:true},{phase:'waiting'}])
    assert.notEqual(decision(row(article,{draft,...changes})),'direct');
  assert.equal(decision(row(article,{draft}),{reviewRequired:[storyKey(article)]}),'hold');
  const items=[direct], handoff=signed({...batch,items,digest:releaseHash(items)});
  const articles=importNotices(handoff,ctx);
  assert.equal(articles[0].translationProvider,directProvider);
  const pub=prepareWorldPublication({articles},{ledger:ctx.ledger}).articles;
  assert.equal(pub[0].title,translated);
  assert.equal(pub[0].summary,translated);
  assert.doesNotMatch(JSON.stringify(pub),/PRIVATE|draft|human-review/);
  assert.deepEqual(importNotices(handoff,{...ctx,previous:pub}),[]);
  assert.deepEqual(importNotices(handoff,{...ctx,ledger:{entries:[{id:article.id,status:'held'}]}}),[]);
  assert.throws(()=>importNotices({...handoff,items:[{...direct,title:'改変'}]},ctx));
  for(const extra of [{originalSummary:'PRIVATE'},{title:translated+'患者'},{title:translated+'氏'},
     {sourceUrl:'http://www.arabnews.com'},{sourceUrl:'https://www.arabnews.com:3000'},
     {sourceUrl:'https://www.arabnews.com.example.org'},{sourceUrl:'https://example.org'},
     {id:article.id+'&name=PRIVATE'},{draft:['PRIVATE']},{topic:'health'}]){
    const unsafe=[{...direct,...extra}];
    assert.throws(()=>importNotices(signed({...handoff,items:unsafe,digest:releaseHash(unsafe)}),ctx));
  }
});
test('unseen word orders and Japanese variants do not need a rendering template',()=>{
  const cases=[
  [
    'City opens registration for beginner sign language classes',
    '市が初心者向け手話教室の申し込み受付を開始'
  ],
  [
    'University launches online sign language course',
    '大学がオンライン手話講座を開講'
  ],
  [
    'Museum offers free sign language workshops',
    '博物館が無料の手話ワークショップを開催'
  ],
  [
    'Library launches sign language interpreting service',
    '図書館が手話通訳サービスを開始'
  ],
  [
    'Biblioteca oferece curso gratuito de Libras',
    '図書館が無料のブラジル手話講座を開講'
  ],
  [
    'La biblioteca ofrece cursos de lengua de signos',
    '図書館が手話講座を開講'
  ],
  [
    '도서관 수어 교실 개설',
    '図書館が手話教室を開設'
  ],
  [
    '公共圖書館提供手語傳譯服務',
    '公共図書館が手話通訳サービスを提供'
  ]
];
  for(const [originalTitle,title] of cases){
    const a={...article,originalTitle,originalSummary:originalTitle,sourceUrl:'https://www.swissinfo.ch'};
    assert.equal(decision(row(a,{draft:[title,title]})),'direct',originalTitle);
    assert.equal(projectDirect({...directWire(a),title},now).article.title,title);
  }
});
test('no direct approval of names, clinical terms, lost qualifications, changed roles or actions',()=>{
  const original='University launches online sign language course';
  const good='大学がオンライン手話講座を開講';
  for(const [originalTitle,title] of [
    [original,'大学がオンライン字幕講座を開講'],[original,'大学が手話講座を開講'],
    [original,'大学が無料のオンライン手話講座を開講'],[original,'大学がオンライン手話講座を開講予定'],
    [original,'大学をオンライン手話講座が開講'],[original,'大学がオンライン手話講座を開講しない'],
    [original,good+' 山田先生'],[original,good+' 連絡先'],[original,good+' 患者向け'],
    [original+' for patients',good],[original+' for family',good],['Private Person '+original,good],
    ['University may launch online sign language course',good],
    ['University cancels online sign language course',good],
    ['University launches 5 online sign language courses',good],
    ['University launches online sign language course for 50 dollars',good],
    ['University launches online sign language course for library','図書館が大学向けオンライン手話講座を開講'],
    ['University launches online sign language course','大学がオンライン手話講座を開講された'],
    ['Library offers sign language interpretation','図書館が字幕を提供'],
    ['City hospital offers sign language workshops','市が手話講座を開催'],
    ['시립박물관, 가족 수어 교실 개설','市立博物館が手話教室を開設'],
    ['Library offers sign language workshops | By PRIVATE','図書館が手話講座を開催']
  ])assert.ok(!projectDirect({...direct,originalTitle,title},now).article,originalTitle+' / '+title);
});
test('signed handoff is bound to the local policy, exact time, items and issuer',()=>{
  assert.throws(()=>receive(batch,ctx));
  const items=[direct];
  for(const b of [{signature:null},{signature:''},{policy:'stale'},
    {generatedAt:new Date(now).toISOString()},{items,digest:releaseHash(items)}])
    assert.throws(()=>importNotices({...batch,...b},ctx));
  assert.deepEqual(receive({...batch,items:[],digest:releaseHash([])},ctx),[]);
});
test('unregistered words are allowed but BOTH semantic directions and both privacy screens must pass',()=>{
  const originalTitle='City library adds sign language videos to digital archives';
  const ja='市立図書館がデジタルアーカイブに手話動画を追加';
  const a={...article,originalTitle,originalSummary:originalTitle};
  const r=row(a,{draft:[ja,ja]});
  assert.equal(decision(r),'direct');
  for(const context of [null,undefined,{}, {...r.context,id:'old'}, {...r.context,scores:[]},
      {...r.context,scores:Array(12).fill(null)}, {...r.context,scores:new Array(12)}])
    assert.equal(decision({...r,context}),'unchecked');
  for(const i of [0,1,2,4,5,6,8,9,10,11]){
    const context=structuredClone(r.context);
    context.scores[i]=[8,10].includes(i)?5100:2110;
    assert.notEqual(decision({...r,context}),'direct');
  }
  for(const i of [0,1,2,3]){
    const context=structuredClone(r.context);
    context.margins[i]=1;
    assert.equal(decision({...r,context}),i%2?'individual':'clinical');
  }
  assert.equal(contextReason(originalTitle,ja+'。',r.context),'unchecked');
  for(const text of [ja+'０',ja+'＠',ja+'\u202e',ja+' 連絡先',ja+' 田中さん',ja+' 服薬',ja+'予定',ja+'か'])
    assert.ok(directReview(originalTitle,text));
  // Neither machine-translation nor old renderer may bypass a missing context check.
  assert.equal(decision(row(article,{context:null})),'unchecked');
});
test('regional education desk is exact, topical, local only and rechecked after signing',()=>{
  const t='Universidad ofrece cursos de lengua de señas mexicana para promover la inclusión';
  const ja='大学が包摂を推進するためメキシコ手話講座を提供';
  const a={...article,originalTitle:t,originalSummary:t,sourceUrl:'https://oem.com.mx'};
  const draft=[ja,ja];
  assert.equal(projectNotice(a,now).reason,'source');
  assert.equal(decision(row(a,{draft})),'direct');
  const items=[directWire({...a,title:ja})];
  const incoming=signed({...batch,items,digest:releaseHash(items)});
  assert.equal(importNotices(incoming,ctx)[0].title,ja);
  for(const changes of [{sourceUrl:'https://example.oem.com.mx'},{sourceUrl:'https://www.oem.com.mx'},
    {sourceUrl:'https://oem.com.mx.example'},{sourceMode:'official-feed'},{sourceMode:'major-media'},
    {topic:'general'},{id:a.id+'&x=1'}])
    assert.ok(!projectDirect({...a,...changes,title:ja},now).article);
  for(const term of ['estudiante','tratamiento','alcaldesa','clínica','cancelan','médico'])
    assert.ok(!projectDirect({...a,originalTitle:t+' '+term,title:ja},now).article);
  for(const title of [ja.replace('メキシコ',''),ja.replace('包摂','文化'),ja+' UNAM'])
    assert.equal(projectDirect({...a,title},now).reason,'meaning');
  assert.notEqual(decision(row(a,{draft,context:null})),'direct');
  assert.notEqual(decision(row(a,{draft,hold:true})),'direct');
});

const year=new Date(iso).getUTCFullYear();
const eventTitle='Annual Deaf Sports Awards '+year;
const event={originalTitle:eventTitle,originalSummary:eventTitle,topic:'sports',topicLabel:'デフスポーツ',
  sourceMode:'official-feed',sourceName:'UK Deaf Sport',sourceUrl:'https://ukdeafsport.org.uk/',
  id:'https://ukdeafsport.org.uk/deaf-sports-awards-'+year+'/',publishedAt:iso};
const jaEvent=year+'年のデフスポーツ年間賞';
const receipt=pageReceipt(event,iso);
const articleLD={headline:eventTitle,'@type':'Article',datePublished:iso,'@id':event.id+'#article'};
const page='<html><head><link rel="canonical" href="'+event.id+'">'+
  '<meta property="og:type" content="article"><meta property="og:url" content="'+event.id+'">'+
  '<meta property="og:title" content="'+eventTitle+'"><meta property="article:published_time" content="'+iso+'">'+
  '<script type="application/ld+json">'+JSON.stringify(articleLD)+'</script></head><body>'+
  '<h2>'+eventTitle+'</h2><p>The community attended the Annual Deaf Sports Awards in '+year+'.</p></body></html>';
test('publisher receipt, event year, signed wire and receiver are jointly bound',()=>{
  const draft=[jaEvent,jaEvent], r=row(event,{draft});
  assert.equal(decision(r),'page');
  assert.equal(decision({...r,page:receipt}),'direct');
  assert.notEqual(decision({...r,page:receipt,hold:true}),'direct');
  assert.notEqual(decision({...r,page:receipt},{reviewRequired:[storyKey(event)]}),'direct');
  const send=x=>importNotices(signed({...batch,items:[x],digest:releaseHash([x])}),ctx);
  const item={...directWire({...event,title:jaEvent}),page:receipt};
  assert.equal(send(item)[0].title,jaEvent);
  assert.equal(Object.hasOwn(send(item)[0],'page'),false);
  for(const change of [{page:undefined},{page:'bad'},{page:pageReceipt(event,new Date(now).toISOString())},
    {title:jaEvent.replace(year,year+1)},{id:event.id+'?id=x'},{publishedAt:new Date(now).toISOString()},{extra:1}])
    assert.throws(()=>send({...item,...change}));
  for(const text of [jaEvent+' ②',jaEvent+'１',jaEvent.replace('年','年度'),jaEvent.replace('年','年生'),
    jaEvent+'受賞者',jaEvent.replace('年','歳'),jaEvent.replace('スポーツ','')])
    assert.equal(checkedYear(event,text),undefined);
});
test('origin, time, headline, structured article, body and social metadata must agree',async()=>{
  assert.equal(agrees(event,page,now),true);
  const evening='An Evening of Celebration at Deaf Sports Awards '+year;
  const e={...event,originalTitle:evening,originalSummary:evening};
  const report=page.replaceAll(eventTitle,evening).replace('attended the Annual','celebrated the Annual');
  assert.ok(agrees(e,report,now));
  assert.equal(agrees(e,report.replace('community','morning ceremony'),now),false);
  assert.equal(checkedYear(e,jaEvent),undefined);
  assert.equal(checkedYear(e,year+'年のデフスポーツ賞を祝う夕べ'),String(year));
  assert.equal(checkedYear(e,year+'年のデフスポーツ賞を祝う朝'),undefined);
  for(const alt of [page.replace('canonical','alternate'),page.replace('og:title','other'),page.replace('content="'+eventTitle,'content="Other '+eventTitle),
    page.replace(iso,new Date(now).toISOString()),page.replace('#article','-other#article'),page.replace('datePublished','dateModified'),
    page.replace('Annual Deaf Sports Awards in','another ceremony in'),page.replace('attended','cancelled'),
    page.replace('<h2>','<h1>Other</h1><h2>'),page.replace('headline','summary'),page.replace('og:url','link'),
    page.replace('<head>','<head><base href="/">'),page.replace('</html>','')])assert.equal(agrees(event,alt,now),false);
  const seen=[];
  const req={requests:[event],checkedAt:iso};
  const res=await confirmPages(req,async (url,o)=>{
    assert.equal(o.redirect,'error');assert.equal(o.credentials,'omit');seen.push(url);
    return {status:200,url,headers:new Headers({'Content-Type':'text/html'}),body:[Buffer.from(page)]};
  },()=>now);
  assert.deepEqual(seen,[event.id]);assert.deepEqual(res.receipts,{[receipt]:true});
  const limited=await confirmPages(req,async()=>new Response('',{status:429,headers:{'retry-after':'7500'}}),()=>now);
  assert.deepEqual(limited.receipts,{});
  let count=0;
  await confirmPages({...req,wait:limited.wait},async()=>{count++},()=>now);
  for(const part of ['../','%2e/','dr/','person-name-','age-','phone-','hospital-','a@b-','?x=','#','//host/']){
    const a={...event,id:event.id.replace('deaf-',part+'deaf-')};
    assert.equal(pageRoute(a),undefined);
    await confirmPages({...req,requests:[a]},async()=>{count++},()=>now);
  }
  assert.equal(count,0);
});
test('one terminology pass may repair a role but cannot retry a safety or ledger hold',()=>{
  const title='School pupils explore Deaf culture at Deaf Action';
  const a={...event,sourceUrl:'https://deafaction.org/',id:'https://deafaction.org/news/school-pupils-explore-deaf-culture/',
    originalTitle:title,originalSummary:title,topic:'education',topicLabel:'教育'};
  const ja='生徒たちがDeaf Actionでろう文化を探る';
  assert.ok(retryPrefix(title).includes('学校の生徒'));
  const r=row(a,{draft:[ja,ja],allowTerms:true}), k=storyKey(a);
  const review=(x,opts={})=>planReview({...ctx,rows:{[k]:x},...opts})[k];
  assert.equal(review(r),'retry');
  for(const change of [{hold:true},{termTrial:{state:'started'}},{allowTerms:false},{offered:iso},{context:null},
    {context:{...r.context,margins:[1,-1,-1,-1]}},{context:{...r.context,margins:[-1,-1,-1,1]}}])
    assert.notEqual(review({...r,...change}),'retry');
  assert.notEqual(review(r,{ledger:{entries:[{id:a.id,status:'held'}]}}),'retry');
});

import {pairIssue} from '../src/lib/world-fact-review.mjs';
import {contextAudit,clinicalText} from '../src/lib/world-context.mjs';

test('a community topic cannot clear a safety alert on either side or a retained veto',()=>{
  const r=row(article,{draft:[translated,translated],allowTerms:true});
  const c=r.context;
  c.topicContrast=[-201,-304];
  c.scores[1]=1200;
  assert.equal(decision(r),'clinical-conflict');
  c.topicContrast[1]=0;
  assert.equal(decision(r),'clinical-uncertain');
  c.scores[4]=1500;
  assert.equal(decision(r),'entity');
  const audit=contextAudit(originalTitle,translated,c);
  assert.ok(audit.sides[0].clinical&&audit.sides[1].entity);
  c.scores[4]=0;
  c.scores[1]=0;
  c.probes[4]=6000;
  assert.equal(decision(r),'clinical');
  c.probes[4]=0;
  assert.equal(decision(r),'direct');
  r.safetyLock='clinical';
  assert.equal(decision(r),'safety-lock');
  c.scores[8]=500;
  const k=storyKey(article);
  assert.equal(planReview({...ctx,rows:{[k]:r}})[k],'safety-lock');
  for(const text of ['医薬品','symptoms','santé','tratamiento','cirurgia','진단'])
    assert.ok(clinicalText(text));
  assert.ok(!clinicalText('Library offers captioned movie screenings'));
});

test('private context binds complete aligned sentences and rejects old or damaged readings',()=>{
  const a='A; B',b='甲。乙',p=[9000,0,8800,0];
  const c={...row().context,id:releaseHash([contextPolicy,a,b]),parts:[p,p]};
  const why=(patch)=>contextReason(a,b,{...c,...patch});
  assert.equal(why({}),null);
  for(const patch of [{id:releaseHash(['context-1',a,b])},{probes:undefined},{topicContrast:[0,null]},
    {parts:[p]},{parts:[[1,true,2,3],p]},{parts:[p,[9000,0,8800,10001]]}])
    assert.equal(why(patch),'unchecked');
  for(const [scores,issue] of [[[5999,50,8000,20],'addition-risk'],[[7700,0,5999,0],'omission-risk'],
    [[7600,801,8900,0],'contradiction'],[[9900,600,9000,20],'invalid']]){
    const partial={...c,parts:[p,scores]};
    assert.equal(contextReason(a,b,partial),'clauses');
    assert.equal(contextAudit(a,b,partial).part,issue);
  }
  for(const [x,y] of [[a,'甲'],['A;B;C;D','甲。乙。丙。丁']])
    assert.equal(contextReason(x,y,{...c,parts:[],id:releaseHash([contextPolicy,x,y])}),'clauses');
  const old=signed(batch);
  assert.throws(()=>importNotices({...old,policy:'context-1'},ctx));
});

test('role and number bindings keep providers, recipients, time and conditions distinct',()=>{
  const t='The museum offers sign language classes to schools';
  assert.equal(pairIssue(t,'博物館が学校向けに手話教室を開く'),null);
  assert.equal(pairIssue(t,'学校が博物館向けに手話教室を開く'),'direction');
  const n='The association trains 45 sign language interpreters in 3 schools';
  assert.equal(pairIssue(n,'協会は3校で45人の手話通訳者を養成する'),null);
  assert.equal(pairIssue(n,'協会は45校で3人の手話通訳者を養成する'),'unit');
  assert.equal(pairIssue('City offers at least 20 sign language classes','市は20回以上の手話教室を開く'),null);
  assert.equal(pairIssue('City offers at least 20 sign language classes','市は20回未満の手話教室を開く'),'bound');
  for(const [src,ja] of [
    ['The library provides captions on request','図書館が字幕を提供'],
    ['The library provides captions by Friday','図書館が金曜に字幕を提供'],
    ['El museo ofrece visitas en marzo','博物館が4月に見学を提供'],
    ['A escola oferece aulas presenciais','学校が授業を提供'],
    ['The museum offers free captions; the library charges a fee','博物館が字幕を提供。図書館は無料'],
    ['The museum offers captions in 2 schools and 4 schools','博物館が4校と2校で字幕を提供']
  ])assert.ok(pairIssue(src,ja));
});

import {compareReview} from '../src/lib/world-auto.mjs';
import {alignedCondition} from '../src/lib/world-conditions.mjs';

test('exceptions require matched institutional roles, calendar, units and exact bounds',()=>{
  const pairs=[
    ['Museum offers sign language tours by request','博物館が依頼に応じて手話ツアーを提供する','博物館が手話ツアーを提供する'],
    ['The university offers sign language classes to schools','大学が学校向けに手話教室を開催する','学校が大学向けに手話教室を開催する'],
    ['The city provides more than 10 captioned videos','市が10本超の字幕付き動画を提供する','市が10本以上の字幕付き動画を提供する'],
    ['City offers 10 hours of sign language training','市が10時間の手話研修を提供する','市が10回の手話研修を提供する'],
    ['Library opens sign language classes in April','図書館が4月に手話教室を開講する','図書館が4月から手話教室を開講する'],
    ['Library opens sign language classes in May','図書館が5月に手話教室を開講する','図書館が6月に手話教室を開講する']
  ];
  for(const [t,j,wrong] of pairs){
    assert.equal(directReview(t,j),null,t);
    assert.equal(pairIssue(t,j),null,t);
    assert.ok(directReview(t,wrong)||pairIssue(t,wrong),wrong);
    assert.deepEqual(alignedCondition(t+' by someone',j),{});
    assert.deepEqual(alignedCondition(t,j+'と医療相談'),{});
    assert.deepEqual(alignedCondition(t,j.replace('が','から')),{});
  }
  assert.ok(directReview('Library may open sign language classes','図書館が手話教室を開講する'));
  assert.ok(directReview('Museum offers sign language tours by someone','博物館が手話ツアーを提供する'));
});

test('frequency belongs to each clause and may not be added, moved, lost or changed',()=>{
  const base='Library offers weekly sign language classes', j='図書館が毎週手話教室を開催する';
  for(const t of [base,base.replace('weekly ','')+' every week'])assert.equal(pairIssue(t,j),null);
  for(const alt of ['毎月','毎日','毎年','隔週','週に二回','','毎週と毎月'])
    assert.ok(pairIssue(base,j.replace('毎週',alt)),alt);
  for(const alt of ['biweekly','twice weekly','monthly','daily','weekly and monthly',''])
    assert.ok(pairIssue(base.replace('weekly',alt),j),alt);
  assert.ok(pairIssue(base+'; '+base.replace('weekly','monthly'),j.replace('毎週','毎月')+'。'+j));
  assert.ok(pairIssue(base,j+'。'+j));
  assert.ok(pairIssue(base,j.replace('毎週','毎週英語で')));
});

test('rank and 55% are independent, private comparisons, never retries or permissions',()=>{
  const r=row(), key=storyKey(r.article);
  const run=(entry,overrides={})=>{
    const c={...ctx,rows:{[key]:entry},...overrides};
    const copy=structuredClone(c);
    const answer=compareReview(c)[key];
    assert.equal(decide(c,'rank')[key],decide(c)[key]);
    assert.deepEqual(c,copy);
    return answer;
  };
  const rank={match:false,peer:false,tie:false,rank:3,count:600,gap:10000,id:r.context.id};
  const miss={...r,match:false,passed:false,ranking:rank};
  assert.equal(decision(miss),'quality');
  assert.deepEqual(run(miss),{rank:'ready',meaning55:'quality'});
  assert.equal(planReview({...ctx,rows:{[key]:miss}})[key],'quality');
  assert.equal(run({...miss,ranking:{...rank,rank:2,gap:9999}}).rank,'ready');
  for(const bad of [{rank:4},{rank:1},{gap:0},{gap:10001},{tie:true},{peer:true},{count:2},{id:'old'},{gap:NaN}]){
    assert.equal(run({...miss,ranking:{...rank,...bad}}).rank,'quality');
  }
  const score=(a,b,c=800,d=799)=>({...r.context,scores:[...r.context.scores.slice(0,8),a,c,b,d]});
  const almost={...r,context:score(5500,6000)};
  assert.equal(decision(almost),'entailment');
  assert.deepEqual(run(almost),{rank:'entailment',meaning55:'ready'});
  assert.deepEqual(run({...miss,context:almost.context}),{rank:'entailment',meaning55:'quality'});
  for(const s of [score(5499,6000),score(6000,5499),score(5500,5500,801),score(5999,5999,0,801),score(5500,9900)]){
    assert.notEqual(run({...r,context:s}).meaning55,'ready');
  }
  for(const entry of [miss,almost]){
    for(const change of [{hold:true},{end:false},{warnings:['denial']},{context:null},{safetyLock:'entity'},
      {context:{...entry.context,margins:[-500,-500,1,-300]}},{fingerprint:'old'}]){
      assert.ok(Object.values(run({...entry,...change})).every(v=>!['ready','direct'].includes(v)));
    }
    assert.deepEqual(run(entry,{reviewRequired:[key]}),{rank:'hold',meaning55:'hold'});
    assert.deepEqual(run(entry,{published:{[key]:iso}})[entry===miss?'rank':'meaning55'],'ledger');
  }
  assert.throws(()=>importNotices(signed({...batch,items:[{...item,parallel:run(miss)}],
    digest:releaseHash([{...item,parallel:run(miss)}])}),ctx));
});

test('additional desks are exact origin, publication window, mode and service specific',()=>{
  for(const [host,t] of [
    ['radiovillamaria.com.ar','La biblioteca ofrece cursos de lengua de señas'],
    ['www.kbsm.net','공공도서관, 수어 교실 운영'],
    ['www.portalmarcossantos.com.br','Biblioteca oferece curso de Libras'],
    ['www.srf.ch','Bibliothek bietet Kurse in Gebärdensprache'],
    ['www.nn.de','Bibliothek bietet Kurse in Gebärdensprache'],
    ['www.leparisien.fr','La bibliothèque offre des cours de langue des signes']
  ]){
    const x={...article,sourceUrl:'https://'+host,originalTitle:t,originalSummary:t};
    assert.ok(directSource(x,now).article,host);
    for(const props of [{sourceUrl:x.sourceUrl+'.invalid'},{sourceUrl:x.sourceUrl+'/x'},
       {sourceUrl:x.sourceUrl+':443'},{sourceUrl:'https://x@'+host},{topic:'health'},
       {sourceMode:'major-media'},{publishedAt:new Date(now-7*86400000-1).toISOString()},
       {originalTitle:'A sporting event'}])assert.equal(regionalDesk({...x,...props},now),false);
    assert.equal(directSource({...x,id:x.id+'&more'},now).reason,'link');
  }
  for(const host of ['www.shorouknews.com','www.elbalad.news','www.soutalomma.com','news.pchome.com.tw',
    'www.lejsl.com','fr.style.yahoo.com','sabq.org','www.sanrafael.gov.ar','www.mp-news.com']){
    assert.equal(regionalDesk({...article,sourceUrl:'https://'+host},now),false);
  }
});
test('quote pairs designate a service, never an arbitrary assertion, speaker or translated name',()=>{
  const t='Library offers “sign language classes”', j='図書館が「手話教室」を開催する';
  const a={...article,originalTitle:t,originalSummary:t};
  assert.equal(decision(row(a,{draft:[j,j]})),'direct');
  for(const x of ['Library says “sign language classes”','“Library offers sign language classes”',
     'Library offers “sign language classes','Library offers “sign language classes””',
     'Library offers “sign language classes」','Library offers “A. Example”',
     'Library offers “sign language classes” “live captions”','Library offers “sign language classes” : “fine”']){
    assert.equal(directSource({...a,originalTitle:x},now).reason,'scope',x);
  }
  assert.ok(directSource({...a,originalTitle:'Library offers this year’s sign language classes'},now).article);
  assert.equal(directReview(t,'図書館が「手話通訳」を開催する'),'format');
  assert.equal(directReview(t,'図書館が「手話教室を開催する'),'format');
  assert.equal(directReview(t,'図書館が手話教室を開催する'),null);
  assert.ok(directSource({...a,sourceUrl:'https://no.invalid'},now).reason);
});
function reading(t,j,props={}){
  const a={...article,originalTitle:t,originalSummary:t};
  return {...row(a,{draft:[j,j]}).context,...props};
}
test('capacity survives the complete fact and context path only when the participant counts agree',()=>{
  for(const [t,j] of [
    ['City offers sign language classes for 25 participants','市が25人向けに手話教室を開催する'],
    ['La biblioteca ofrece cursos de lengua de señas para 25 participantes','図書館が25名向けに手話教室を開催する'],
    ['도서관, 25명 대상 수어 교실 개최','図書館が25人向けに手話教室を開催する']
  ]){
    const verdict=(s,z)=>{
      const a={...article,originalTitle:s,originalSummary:s};
      const context=reading(s,z);
      context.scores[4]=9000;
      context.entities=[[],[[z.indexOf('25'),z.indexOf('25')+2,'age']]];
      return decision(row(a,{draft:[z,z],context}));
    };
    assert.equal(verdict(t,j),'direct');
    for(const z of [j.replace('25','26'),j.replace(/人|名/,'歳'),j.replace(/人|名/,'校'),j+'と個人名'])
      assert.ok(!['ready','direct'].includes(verdict(t,z)));
    assert.ok(!['ready','direct'].includes(verdict(t.replace('25','24'),j)));
  }
  for(const unit of ['años','escuelas','horas']){
    assert.equal(pairIssue('25 '+unit,'25人'),unit==='escuelas'?'participant':'unit');
  }
  for(const s of ['25-year-old','25 years old','25 años','25 anos de idade','25 ans','25세의'])
    assert.equal(quantityType(s),'age-or-duration');
});
test('narrow person/number exceptions require every risk span and bilingual facts',()=>{
  for(const [s,label]of [['25人','people'],['25歳','age-or-duration'],['25 participants','people'],
    ['25 years old','age-or-duration'],['٢٥ شخصا','people'],['25명','people'],['25살','age-or-duration']]){
    assert.equal(quantityType(s),label);
  }
  for(const [t,j,token,z,category]of [
   ['City offers sign language classes for 25 participants','市が25人向けに手話教室を開催する','25','25','age'],
   ['City of London offers sign language classes','ロンドン市が手話教室を開催する','London','ロンドン','name'],
   ['British Deaf Association offers sign language classes','英国ろう協会が手話教室を開催する','British','英国','name']
  ]){
    const x=reading(t,j),a=t.indexOf(token),b=j.indexOf(z);
    x.scores[0]=x.scores[4]=9000;
    x.entities=[[[a,a+token.length,category]],[[b,b+z.length,category]]];
    assert.equal(contextReason(t,j,x),null);
    assert.equal(directReview(t,j),null);
    for(const [u,v]of [[t+' by Riley Carter',j],[t,j+'と氏名'],[t,j.replace(z,'99')],[t+' (age 18)',j]]){
      assert.equal(contextReason(u,v,{...x,id:releaseHash([contextPolicy,u,v])}),'entity');
    }
    assert.equal(contextReason(t,j,{...x,entities:[x.entities[0],[]]}),'entity');
    x.entities[0].push([0,1,'other']);
    assert.equal(contextReason(t,j,x),'entity');
  }
  assert.ok(!pairedCount('City offers sign language classes for 25 participants','市が25歳向けに手話教室を開催する'));
});
test('medical edge requires a known notice and both public probes, primary indicators never yield',()=>{
  const t=originalTitle,j=canonical(article),c=reading(t,j,{expanded:[-200,-100,-200,-100],topicContrast:[-200,-100]});
  c.margins[0]=-36;c.scores[1]=900;c.scores[3]=200;
  assert.equal(contextReason(t,j,c),null);
  assert.equal(contextAudit(t,j,c).sides[0].topic,'verified-public-boundary');
  for(const [key,i,v]of [['scores',1,1200],['scores',0,1500],['scores',6,1500],['margins',0,0],
    ['expanded',0,-149],['expanded',3,0],['probes',2,200],['probes',4,1200],['topicContrast',1,0]]){
    const changed=structuredClone(c);changed[key][i]=v;
    assert.ok(contextReason(t,j,changed));
  }
  for(const s of [t+' and publishes an individual diagnosis',t+' for a patient',t+' at a clinic']){
    assert.equal(contextReason(s,j,{...c,id:releaseHash([contextPolicy,s,j])}),'clinical');
  }
  assert.equal(contextReason(t,j,{...c,expanded:null}),'clinical');
});
test('only the literal notice can use its independent audit, queue and signed digest',()=>{
  const k=storyKey(article),candidate=row(),bad=row(article,{draft:[translated,translated]});
  bad.context.scores[8]=100;
  candidate.ranking={match:true,peer:false,tie:false,gap:0,rank:1,count:599,id:candidate.context.id};
  const {draft,fingerprint,context,ranking,match,passed,end,warnings}=candidate;
  bad.noticeTrial={draft,fingerprint,context,ranking,match,passed,end,warnings};bad.allowTerms=true;
  const check=r=>planReview({...ctx,rows:{[k]:r}})[k];
  assert.equal(check(bad),'notice');
  const noRank={...bad,match:false,passed:false,ranking:{id:bad.context.id,peer:true,rank:2,match:false}};
  assert.equal(check(noRank),'notice');
  const risky=structuredClone(noRank);
  risky.context.scores[0]=1800;
  assert.notEqual(check(risky),'notice');
  assert.notEqual(check({...noRank,warnings:['contactOrTerm']}),'notice');
  assert.notEqual(check({...noRank,context:null}),'notice');
  assert.notEqual(check({...noRank,noticeTrial:{...bad.noticeTrial,context:bad.context}}),'notice');
  assert.equal(planReview({...ctx,rows:{[k]:noRank},reviewRequired:[k]})[k],'hold');
  assert.equal(planReview({...ctx,rows:{[k]:noRank},ledger:{entries:[{id:article.id,status:'held'}]}})[k],'hold');
  assert.equal(check({...bad,...bad.noticeTrial,noticeOnly:true}),'ready');
  assert.equal(check({...bad,...bad.noticeTrial,noticeOnly:true,ranking:{...ranking,peer:true}}),'quality');
  for(const change of [{safetyLock:'entity'},{hold:true},{offered:iso},{context:null},
    {noticeTrial:{...bad.noticeTrial,ranking:{...ranking,id:'stale'}}},
    {noticeTrial:{...bad.noticeTrial,draft:[translated,translated]}},
    {noticeTrial:{...bad.noticeTrial,ranking:{...ranking,tie:true}}}])assert.notEqual(check({...bad,...change}),'notice');
  assert.notEqual(decision(row(article,{draft:['無関係な別訳','無関係な別訳']})),'ready');
  for(const n of [wire(article),{...item,noticeDigest:'0'.repeat(64)}]){
    assert.throws(()=>importNotices(signed({...batch,items:[n],digest:releaseHash([n])}),ctx));
  }
});

test('social title may only add an exact, publisher-specific brand suffix',()=>{
  const change=title=>page.replace('content="'+eventTitle,'content="'+title);
  assert.ok(agrees(event,change(eventTitle+' | UK Deaf Sport'),now));
  assert.ok(agrees(event,change(eventTitle.replace(' ','&nbsp;')),now));
  for(const t of [eventTitle+' | Deaf Action',eventTitle+' | UPDATE',eventTitle.slice(0,-1),'Cancelled '+eventTitle])
    assert.equal(agrees(event,change(t),now),false);
  assert.equal(agrees(event,page.replace('<script','<!--<script').replace('</script>','</script>-->'),now),false);
  assert.equal(agrees(event,page.replace('og:title"','og:title" content="bad"'),now),false);
});
