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
  const message=releaseHash([handoffPolicy,b.checkedAt,b.generatedAt,b.digest]);
  return {...b,policy:handoffPolicy,signature:sign(null,Buffer.from(message),privateKey).toString('base64')};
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

import {measures,civilYear,gamesIssue,ministry} from '../src/lib/world-measures.mjs';
import {flags as draftFlags} from '../ops/world/filters.mjs';
import {terms as firstTerms} from '../ops/world/terms.mjs';

test('a calendar year is paired across languages, not inferred from equal digits',()=>{
  const t='Библиотека организует курс жестового языка в 2026 году';
  const j='図書館が2026年に手話講座を開催';
  assert.equal(civilYear(t,j),'2026');
  assert.equal(directReview(t,j,undefined,true),null);
  assert.ok(directReview(t,j,undefined,false));
  for(const v of ['2027年に','2026年後','2026年間','2026年生','2026年度に','2026人に','令和2026年に',
    '2026年の','2026年に3回','2026年に2026年に','2026年に十年'])
    assert.equal(civilYear(t,j.replace('2026年に',v)),undefined,v);
  assert.equal(civilYear('born in 2026','2026年に'),undefined);
  assert.equal(civilYear('за 2026 год','2026年の'),'2026');
  assert.equal(journalFactIssue('Фестиваль без субтитров в 2026 году','映画祭が2026年に字幕を提供'),'polarity');
});
test('mixed rates and Arabic academic terms must preserve units and order',()=>{
  const good=[['三成與15%','3割と15%','rate'],['الترم الأول ٢٠٢٦','2026年第1学期','term'],
    ['الفصل الدراسي الأول ٢٠٢٥_٢٠٢٦','2025～2026年度の第1学期','term']];
  for(const [src,ja,kind]of good){
    assert.equal(measures(src,ja)?.kind,kind);
    assert.ok(!draftFlags(src,ja).includes('number'));
  }
  for(const [src,ja]of [
    ['三成與15%','3%と15%'],['三成與15%','15%と3割'],['三成與15%','4割と15%'],
    ['三成立','3割'],['三成','3割増'],['不足三成','不足3割'],['近三成','3割'],['三成','約3割'],['三成','3割引'],['三成','3割強'],['三成','3割と4人'],
    ['三成與15%','3割と1.15%'],['三成','3割と1年間'],['三成','3割と二人'],
    ['الترم الأول 2026','2026年第1四半期'],['الترم الأول 2026','2026年の1年生'],
    ['الترم الأول 2026','2026年第1ラウンド'],['الترم الأول 2026','2026年第2学期'],
    ['الترم الأول 2026','2026歳の第1学期'],['الترم الأول 2026','2027年第1学期'],
    ['الفصل الدراسي الأول ٢٠٢٥_٢٠٢٦','2026～2025年度の第1学期'],
    ['الفصل الدراسي الأول ٢٠٢٥_٢٠٢٦','2025～2026年度の第2学期'],
    ['الترم الأول 2026','2026年に第1学期と第2学期']]){
    assert.equal(measures(src,ja),undefined,ja);
  }
  assert.ok(draftFlags('الترم الأول 2026','2026年第1ラウンド').includes('number'));
});
test('a retained event spelling cannot absorb a changed sport or season',()=>{
  const x='Deaflympics', y='Deaflympics';
  assert.equal(gamesIssue(x,y),undefined);
  assert.equal(journalFactIssue(x,y),null);
  assert.equal(gamesIssue('Winter Deaflympics','冬季デフリンピック'),undefined);
  assert.equal(gamesIssue('Winter Deaflympics','冬季デフオリンピック'),undefined);
  assert.equal(gamesIssue('Winter Deaflympics futsal','冬季デフオリンピック サッカー'),'games');
  assert.equal(gamesIssue('Deaflympics table tennis','デフリンピック卓球'),undefined);
  for(const z of ['Olympics','Paralympics','Deaflympics 予選','Deaflympics 冬季','Deaflympics ユース',
    'デフリンピック バスケットボール','Deaflympics サッカー','Deaflympics オリンピック','Deaflympics デフリンピック'])
    assert.ok(gamesIssue(x,z),z);
  assert.equal(gamesIssue('Summer Deaflympics','冬季デフリンピック'),'games');
  assert.ok(directReview(x,'Deaflympics選手にインタビュー',undefined,true));
});
test('ministry support is restricted to the paired publisher, actor, recipient and captioned films',()=>{
  const t='Минкультуры представило ВОГ каталог фильмов с субтитрами на 2026 год';
  const j='文化省はVOGに2026年の字幕付き映画のカタログを提示した';
  const root='https://voginfo.ru/';
  const a={...input,id:root+'public/catalogue/',sourceUrl:root,originalTitle:t,originalSummary:t};
  const c={...coded(t,j),margins:[-250,-200,-220,-220],entities:[[],[[0,3,'name']]]};
  c.scores[4]=9600;
  const r=row(a,{context:c,draft:[j,j],first:moment/1000-30});
  const proof={...checked,editionKeys:[editionKey(a)]};
  assert.deepEqual(firstTerms(t)[0],['Минкультуры','文化省']);
  assert.equal(ministry(t,j),'文化省');
  assert.equal(ministry(t,j.replace('VOGに','').replace('を提示','をVOGに提示')),'文化省');
  assert.equal(ministry(t,j.replace('提示','提案')),undefined);
  assert.equal(contextAudit(t,j,c).reason,'entity');
  assert.equal(contextAudit(t,j,c,{...a,sourceUrl:root+'other'}).reason,'entity');
  assert.equal(contextAudit(t,j,c,a).sides[1].support,'public-ministry');
  assert.equal(decision(r,proof),'direct');
  assert.equal(decision(r,{...proof,editionKeys:[]}),'source');
  assert.equal(decision({...r,safetyLock:'entity'},proof),'safety-lock');
  assert.equal(decision({...r,hold:true},proof),'hold');
  for(const patch of [{entities:[[],[[0,4,'name']]]},{entities:[[],[[0,3,'age']]]},
    {entities:[[],[[0,3,'name'],[11,12,'name']]]},{entities:[[[0,2,'name']],[[0,3,'name']]]},
    {entities:[[],[]]},{margins:[-1,-1,100,-10]},{topicContrast:[1,-1]},{expanded:undefined}]){
    assert.equal(contextAudit(t,j,{...c,...patch},a).reason,'entity');
  }
  for(const v of ['文化省の職員は','文化省の大臣は','市役所は','文化省は文化省の','文化省は患者を対象に']){
    assert.equal(ministry(t,j.replace('文化省は',v)),undefined);
  }
  for(const v of [j.replace('に','が'),j.replace('VOG','VOGと架空太郎'),j.replace('映画','映画公開'),j.replace('映画','ロシア語映画'),j.replace('提示した','取り消した'),j.replace('2026','2027'),j.replace('字幕','音声')])
    assert.equal(ministry(t,v),undefined);
  assert.equal(ministry(t.replace('представило','не представило'),j),undefined);
});
test('regional review is exact-origin, local-only, topic-limited and time-limited',()=>{
  for(const host of ['news.hket.com','www.stheadline.com']){
    const t='公共圖書館提供手語服務';
    const a={...article,sourceUrl:'https://'+host,originalTitle:t,originalSummary:t,topic:'accessibility'};
    assert.equal(regionalDesk(a,now),true);
    assert.ok(directSource(a,now).article);
    assert.equal(directSource(a,now+7*86400000).reason,'date');
    for(const change of [{sourceUrl:a.sourceUrl+'.invalid'},{sourceMode:'major-media'},
      {sourceUrl:a.sourceUrl+'/path'},{originalTitle:'手語新聞'},{originalTitle:'患者要求手語服務'},
      {topic:'health'},{originalTitle:'手語服務將取消'}])
      assert.equal(regionalDesk({...a,...change},now),false);
    assert.equal(pageRoute(a),undefined);
    assert.ok(!projectNotice(a,now).article);
  }
});
test('page checks record disagreements without leaking article fields or retrying',async()=>{
  const req={requests:[event,event],checkedAt:iso};
  for(const [html,reason]of [[page,'verified'],[page.replace('og:title" content="','og:title" content="Other '),'social-title'],
    [page.replace('canonical" href="','canonical" href="changed'),'canonical'],
    [page.replace('attended','cancelled'),'withdrawn'],[page.replace('attended','did not attend'),'withdrawn'],
    [page.replace('article:published_time','unknown'),'published']]){
    let calls=0;
    const res=await confirmPages(req,async url=>{
      calls++;return {url,status:200,headers:new Headers({'Content-Type':'text/html'}),body:[Buffer.from(html)]};
    },()=>now);
    assert.equal(calls,1);
    assert.deepEqual(res.checks,{[receipt]:reason});
    assert.equal(!!res.receipts[receipt],reason==='verified');
    assert.ok(!JSON.stringify(res.checks).includes(eventTitle));
  }
  let n=0;
  const timed=await confirmPages(req,async url=>({url,status:200,headers:new Headers({'Content-Type':'text/html'}),
    body:[Buffer.from(page)]}),()=>++n<4?now:now+14*3600000);
  assert.deepEqual(timed.receipts,{});
  const sig=sign(null,Buffer.from(releaseHash([contextPolicy,batch.checkedAt,batch.generatedAt,batch.digest])),privateKey).toString('base64');
  assert.throws(()=>importNotices({...batch,signature:sig,policy:contextPolicy},ctx));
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

import {directProvider,directWire,projectDirect,handoffPolicy} from '../src/lib/world-auto.mjs';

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

import {journalFeeds,editionKey,journalLink} from '../src/lib/world-journals.mjs';
import {collectWorldFeeds,WORLD_DIRECT_FEEDS} from '../src/world-curate.mjs';
import {publicAction,journalFactIssue} from '../src/lib/world-action-facts.mjs';
import {selectStories} from '../ops/world/select.mjs';

const moment=Date.parse('2026-12-31T14:00:00Z');
const stamp='2026-12-31T12:30:00.000Z';
const german='Das Museum bietet Führungen in Gebärdensprache an';
const japanese='博物館が手話ガイドツアーを実施';
const feedJobs=WORLD_DIRECT_FEEDS.slice(-8);
const desk=journalFeeds[4];
const url=desk.root+'meldung/museum/';
const input={id:url,originalTitle:german,originalSummary:german,publishedAt:stamp,sourceUrl:desk.root,
  sourceName:desk.name,sourceMode:'official-feed',topic:'accessibility',topicLabel:'アクセシビリティ・情報保障'};
const isoNow=new Date(moment).toISOString();
const checked={now:moment,checkedAt:isoNow,directCheckedAt:isoNow,editionKeys:[editionKey(input)]};
const coded=(t=german,j=japanese)=>({
  id:releaseHash([contextPolicy,t,j]),scores:[2,267,15,23,20,47,518,14,9400,300,8900,200],
  margins:[39,-372,-628,-766],probes:[329,600,429,368,88,608],parts:[],topicContrast:[-455,-313],
  expanded:[-50,-302,-628,-606],entities:[[],[]]
});
async function collect({previous,apiTitle=german,when=stamp,link=url,rssCode=200,postCode=200,items=1,extra=[],now=moment}={}){
  const calls=[];
  const result=await collectWorldFeeds(feedJobs.slice(4,6),async(u,{headers})=>{
    const rss=u===desk.url;
    calls.push(u);
    const status=rss?rssCode:postCode;
    if(status===304)assert.ok(headers['If-None-Match']);
    const entry='<item><title>'+german+'</title><link>'+url+'</link><pubDate>'+stamp+'</pubDate></item>';
    const body=rss?'<rss><channel>'+entry.repeat(items)+'</channel></rss>':
      JSON.stringify([{id:23,title:{rendered:apiTitle},link,date_gmt:when.slice(0,19),modified_gmt:'2026-12-23T08:00:00'},...extra]);
    return new Response(status===200?body:null,{status,headers:{etag:'"edition"','Content-Type':rss?'application/rss+xml':'application/json'}});
  },{previous,sleep:async()=>{},now:()=>now});
  return {...result,calls};
}
test('specialist feeds require two live matches and do not change old feed indices',async()=>{
  assert.deepEqual(feedJobs.map(x=>x.url),journalFeeds.map(x=>x.url));
  const x=await collect();
  assert.equal(x.all.length,1);
  assert.deepEqual(x.state.editionKeys,[editionKey(input)]);
  assert.equal(x.state.journals[0].paired,1);
  const e=selectStories({all:x.all,...ctx,now:moment});
  assert.equal(e.selection.priorityWeek,1);
  assert.equal(e.evidence[storyKey(input)].priority,-1);
  const cache=await collect({previous:x.state,rssCode:304,postCode:304});
  assert.equal(cache.all.length,1);
  for(const options of [{postCode:503},{rssCode:429},{apiTitle:german+' online'},{when:'2026-12-31T12:31:00Z'},
     {link:'https://elsewhere.test/item/'},{items:2},{now:moment+604800000}]){
    const out=await collect({...options,previous:x.state});
    assert.equal(out.all.length,0);
    assert.equal(out.state.editionKeys.length,0);
    if(options.rssCode===429)assert.equal(out.calls.length,1);
  }
});
test('journal pairs never certify ambiguous links or unknown/partial hosts',()=>{
  for(const s of ['','wp-admin/','tag/news/','a/../b/','a%2fb','a%252fb','a?next=somewhere','a#x','a%0ab/','a\\b'])
    assert.equal(journalLink(desk.root+s,desk.root),false);
  assert.equal(journalLink('https://www.taubenschlag.de.invalid/item/',desk.root),false);
});
test('complete service frames bind both sides, stage, institution, cost and direction',()=>{
  for(const [a,b]of [[german,japanese],['Библиотека открыла курсы русского жестового языка','図書館がロシア手話講座を開講した'],
    ['Kirjasto tarjoaa viittomakielen kursseja','図書館が手話講座を提供'],['The library starts sign language classes','図書館が手話教室を開始']]){
    assert.equal(publicAction(a,b)?.issue,null);
    assert.equal(journalFactIssue(a,b),null);
    for(const changed of [b+'予定',b.replace('が','に'),b.replace('が','が無料の'),b.replace('手話','字幕'),b.replace(/博物館|図書館/u,'大学')])
      assert.ok(journalFactIssue(a,changed));
  }
  for(const source of [german+' für Patienten',german+' ohne Anmeldung','Das Museum plant Führungen in Gebärdensprache',german+' 15'])
    assert.ok(journalFactIssue(source,japanese));
});
test('local weak public-service correction cannot cancel unknown, strong or compound alarms',()=>{
  const a=coded();
  const check=(r,t=german,j=japanese)=>contextAudit(t,j,r);
  assert.equal(check(a).sides[0].topic,'verified-public-service');
  assert.equal(check(a).reason,null);
  const ent={...a,margins:[-300,-300,-300,-300],scores:[4500,...a.scores.slice(1)],entities:[[[4,10,'name']],[]]};
  assert.equal(check(ent).sides[0].support,'public-institution');
  for(const spans of [[],[[0,10,'name']],[[4,12,'other']],[[4,5,'age']],[[4,5,'name'],[15,18,'name']]])
    assert.equal(check({...ent,entities:[spans,[]]}).reason,'entity');
  for(const fields of [{expanded:null},{topicContrast:[0,-100]},{scores:[0,1600,...a.scores.slice(2)]},
    {probes:[7000,...a.probes.slice(1)]},{margins:[0,-100,0,-100]},{entities:[[],[[1,2,'other']]]}])
    assert.ok(check({...a,...fields}).reason);
  for(const suffix of ['の医療情報',' 患者の記録',' 氏名','。個人の体験','。','予定']){
    const j=japanese+suffix;
    if(suffix!=='。')assert.ok(check(coded(german,j),german,j).reason);
  }
  assert.equal(check({...a,scores:[...a.scores.slice(0,8),8000,1100,8000,0]}).reason,'entailment');
});
test('both sender and receiver require current journal evidence and exact translation',()=>{
  const r=row(input,{draft:[japanese,japanese],context:coded(),first:moment/1000-30});
  assert.equal(decision(r,checked),'direct');
  for(const extra of [{editionKeys:[]},{directCheckedAt:undefined},{directCheckedAt:new Date(moment-14*3600000).toISOString()}])
    assert.notEqual(decision(r,{...checked,...extra}),'direct');
  for(const flag of [{safetyLock:'clinical'},{hold:true}])assert.notEqual(decision({...r,...flag},checked),'direct');
  const item={...wire(input),title:japanese,edition:editionKey(input),editionAt:isoNow};
  const receiveItem=x=>importNotices(signed({version:1,checkedAt:isoNow,generatedAt:isoNow,digest:releaseHash([x]),items:[x]}),{...ctx,...checked});
  assert.equal(receiveItem(item).length,1);
  for(const change of [{edition:'wrong'},{editionAt:null},{editionAt:new Date(moment+1).toISOString()},
    {editionAt:new Date(moment-14*3600000).toISOString()},{publishedAt:isoNow},{title:'大学が手話ガイドツアーを実施'},{title:japanese+'予定'},{title:japanese+'。治療を提供'}])
    assert.throws(()=>receiveItem({...item,...change}));
  assert.equal(projectDirect({...item,edition:undefined},moment).reason,'source');
});
test('a single syndicated link is never followed or counted as first-party evidence',async()=>{
  const outside={id:42,title:{rendered:german},link:'https://elsewhere.test/news/',date_gmt:'2026-12-30T14:00:00',modified_gmt:'2026-12-31T13:00:00'};
  const r=await collect({extra:[outside]});
  assert.equal(r.all.length,1);
  assert.equal(r.calls.length,2);
  const {inventory,items}=r.state.feeds[feedJobs[5].url];
  assert.equal(inventory.foreign,1);
  assert.equal(inventory.latestEdit,'2026-12-23T08:00:00Z');
  assert.equal(inventory.latestPublished,stamp);
  assert.equal(inventory.editedBeforePublication,1);
  assert.equal(items[0].firstSeenAt,isoNow);
  const refresh=await collect({now:moment+60000,previous:r.state});
  assert.equal(refresh.state.feeds[feedJobs[5].url].items[0].firstSeenAt,isoNow);
  const changed=await collect({now:moment+60000,apiTitle:german+' online',previous:r.state});
  assert.notEqual(changed.state.feeds[feedJobs[5].url].items[0].firstSeenAt,isoNow);
  assert.equal(changed.all.length,0);
  assert.equal((await collect({extra:[{...outside,id:23}]})).all.length,0);
});
test('action, stage and object stay tied to each explicit participant',()=>{
  const a='The library starts sign language classes and the museum offers sign language tours';
  const b='図書館が手話教室を開始、博物館が手話ガイドツアーを提供';
  assert.equal(journalFactIssue(a,b),null);
  for(const t of [b.replace('を開始','を開始した'),b.replace('が手話','に手話'),
    '博物館が手話教室を開始、図書館が手話ガイドツアーを提供','図書館が手話教室を開始'])
    assert.ok(journalFactIssue(a,t));
  assert.ok(journalFactIssue('Die Bibliothek startet heute Kurse in Gebärdensprache','今日、図書館に手話講座を提供'));
  const s='On 2026-12-03 the library offers 3 sessions of sign language interpreting';
  const j='2026年12月3日に図書館が3回の手話通訳を提供';
  assert.equal(journalFactIssue(s,j),null);
  for(const v of ['4日','3日から','3月','4回','3人'])
    assert.ok(journalFactIssue(s,v.endsWith('日')||v.endsWith('から')||v.endsWith('月')?j.replace('3日',v):j.replace('3回',v)));
});
test('unsupported place, topic and subject spans remain separate without releasing a hold',()=>{
  const s='Berlin Museum bietet Führungen in Gebärdensprache an';
  const a=contextAudit(s,japanese,{...coded(s),margins:[-300,-300,-300,-300],
    scores:[4500,...coded().scores.slice(1)],entities:[[[0,6,'name'],[7,13,'name'],[34,39,'name'],[15,17,'name']],[]]});
  assert.equal(a.reason,'entity');
  assert.deepEqual(a.sides[0].spans,{place:1,institution:1,topic:1,other:1});
  assert.equal(a.sides[0].raw.entity,true);
});
test('specialist discovery and explicit negative indicators apply to each language',async()=>{
  const {journalTopic}=await import('../src/lib/world-journals.mjs');
  for(const t of ['Кино с субтитрами','Bericht von den Deaflympics','DGS-Dolmetschen','Kurs in Gebärdensprache'])assert.ok(journalTopic(t));
  for(const t of ['Bibliothek für Patienten','Курс для пациентов','Kirjasto ja sairaala','Meine Familie','Моя семья']){
    assert.ok(['medical','personal'].includes(directSource({...input,originalTitle:t+' Gebärdensprache',originalSummary:t+' Gebärdensprache'},moment).reason));
  }
});
