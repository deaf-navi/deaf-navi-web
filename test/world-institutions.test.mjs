import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {WORLD_DIRECT_FEEDS,collectWorldFeeds,parseItems,dedupeArticles} from '../src/world-curate.mjs';
import {institutionFeeds,city,state,company,federation,withinWeek,validPressTime} from '../src/lib/world-institutions.mjs';
import {eventIdentity,sameEvent,fold} from '../src/lib/world-events.mjs';
import {factIssue,sourceFacts,targetFacts} from '../src/lib/world-fact-review.mjs';
import {contextPolicy} from '../src/lib/world-direct.mjs';
import {pageReceipt,pageRoute} from '../src/lib/world-page.mjs';
import {pageCandidate,projectDirect,projectNotice,directWire,decide,importNotices,handoffPolicy} from '../src/lib/world-auto.mjs';
import {storyKey} from '../src/lib/world-queue.mjs';
import {releaseHash} from '../src/lib/world-release.mjs';
import {selectStories} from '../ops/world/select.mjs';
import {agrees,confirmPages} from '../ops/world/pages.mjs';

const now=Date.parse('2026-12-29T11:00:00Z');
const date='2026-12-24T14:00:00.000Z';
const check='2026-12-29T10:00:00.000Z';
const ctx={now,checkedAt:check,ledger:{entries:[]},published:{},reviewRequired:[],
  previous:[{id:'other',originalTitle:'Other',originalSummary:'Other',publishedAt:date}]};
const jobs=WORLD_DIRECT_FEEDS.slice(21,21+institutionFeeds.length);
function make(originalTitle,sourceUrl=city,extra={}){
  const slug=fold(originalTitle).replaceAll(' ','-');
  const id=sourceUrl+(sourceUrl===state?'noticia/'+slug:slug+'/');
  return {sourceMode:'official-feed',sourceUrl,sourceName:institutionFeeds.find(f=>f.root===sourceUrl)?.name,id,
    originalTitle,originalSummary:originalTitle,publishedAt:date,topic:'education',topicLabel:'教育',...extra};
}
const course=make('San Rafael comienza un curso de lengua de señas');
const title='サンラファエル市が手話講座を開始した';
const mg=make('Central de Libras chega a todos os 853 municípios mineiros',state);
const regional=make('Serviço de intérprete de Libras chega a 853 municípios de Minas Gerais',state,
  {sourceMode:'regional-fresh',id:'regional',sourceUrl:'https://example.org/',sourceName:'regional'});
const es=make('e-distribución ha incorporado la lengua de signos a sus canales de atención para facilitar la comunicación con personas sordas',company,
  {id:company+'es/prensa/sala-de-prensa/noticias/social/e-distribucion-ha-incorporado-la-lengua-de-signos-a-sus-canales-de-atencion',publishedAt:date.slice(0,10)});
const post={id:1,link:course.id,date_gmt:date.slice(0,19),modified_gmt:'2026-12-27T14:00:00',title:{rendered:course.originalTitle}};
const json=v=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json','etag':'"v1"'}});
const card=s=>'<html><div class="NewsModuleItem col-12"><h3 class="title"><a class="link" href="'+
  new URL(es.id).pathname+'">'+es.originalTitle+'</a></h3><time class="time" datetime="'+s+'">24 diciembre 2026</time></div></html>';
const html=s=>new Response(s,{headers:{'content-type':'text/html'}});
const options={now:()=>now};
const parse=(i,res)=>collectWorldFeeds([jobs[i]],async()=>res,options);

test('fixed public lists isolate malformed rows and preserve first date on 304',async()=>{
  assert.deepEqual(jobs.map(j=>j.url),institutionFeeds.map(f=>f.url));
  assert.ok(jobs.every(j=>new URL(j.url).protocol==='https:'));
  const data=await parse(0,json([post,{...post,id:2,modified_gmt:'2025-01-01T00:00:00'}]));
  assert.equal(data.all.length,1);
  assert.equal(data.all[0].publishedAt,date);
  assert.equal(data.all[0].originalSummary,course.originalTitle);
  const restored=await collectWorldFeeds([jobs[0]],async(url,{headers})=>{
    assert.equal(url,jobs[0].url);
    assert.equal(headers['If-None-Match'],'"v1"');
    return new Response(null,{status:304});
  },{...options,previous:data.state});
  assert.deepEqual(restored.all,data.all);
  for(const body of [[{...post,link:city.slice(0,-1)+'.example.com/'}],[post,post],[],[{...post,date_gmt:'2026-02-31T10:00:00'}]])
    assert.equal((await parse(0,json(body))).sourceHealth.direct[0].accepted,null);
  assert.equal((await parse(3,json([{...post,link:federation+'news/'}]))).all.length,1);
  assert.equal((await parse(1,html(card('2026-12-24')))).sourceHealth.direct[0].accepted,null);
  assert.equal(parseItems('<item><link>'+mg.id+'</link><title>'+mg.originalTitle+'</title><pubDate>2026-12-24</pubDate></item>',jobs[1],now).length,0);
});

test('press day remains a day, no midnight or fabricated time for publishing',async()=>{
  const s=card('2026-12-24');
  const data=await parse(2,html(s));
  assert.equal(data.all[0].publishedAt,'2026-12-24');
  assert.equal(withinWeek(data.all[0],now),true);
  assert.equal(withinWeek(data.all[0],Date.parse('2026-12-24T10:00:00Z')),false);
  assert.equal(pageCandidate(data.all[0],now),true);
  assert.equal(pageCandidate(data.all[0],Date.parse('2026-12-24T10:00:00Z')),true);
  assert.equal(pageCandidate(data.all[0],Date.parse('2026-12-23T12:00:00Z')),false);
  assert.equal(validPressTime('2026-12-24T13:00:00+01:00'),true);
  assert.equal(validPressTime('2026-12-24T13:00:00+02:00'),false);
  const precise=await parse(2,html(card('2026-12-24T13:00:00+01:00')));
  assert.equal(precise.all[0].publishedAt,'2026-12-24T12:00:00.000Z');
  for(const bad of [s.replace('24 diciembre','25 diciembre'),s.replace('datetime','modified'),s.replace('href="/','href="https://example.org/'),'<html></html>'])
    assert.equal((await parse(2,html(bad))).sourceHealth.direct[0].accepted,null);
  assert.equal(projectDirect({...es,page:pageReceipt(es,check),title},now,check).reason,'date');
  assert.equal(selectStories({...ctx,all:[es],unverified:new Set([es.sourceName])}).fresh.length,0);
});

test('cross-source events honor scope, milestone, edition and 90 day horizon',()=>{
  assert.equal(sameEvent(mg,regional),true);
  const sp=make('Viaturas da PM e dos Bombeiros de SP terão acesso a intérpretes de Libras');
  const reprint=make('Intérpretes de Libras em viaturas da Polícia Militar e dos Bombeiros de SP terão nova central',
    state,{publishedAt:new Date(Date.parse(date)+20*86400000).toISOString()});
  assert.equal(sameEvent(sp,reprint),true);
  assert.equal(sameEvent(sp,{...reprint,publishedAt:'2026-09-23T12:00:00Z'}),false);
  const plan=make('Central de Libras planeja chegar a todos os 853 municípios mineiros',state);
  const subset=make('Central de Libras chega a um município de Minas Gerais',state);
  assert.equal(sameEvent(mg,plan),false);
  assert.equal(sameEvent(mg,subset),false);
  assert.equal(sameEvent(mg,make(mg.originalTitle+' em maio de 2027')),false);
  const items=[regional,plan,mg];
  for(const all of [items,[...items].reverse()]){
    const {fresh}=selectStories({...ctx,all});
    assert.equal(fresh.some(a=>a.id===mg.id),true);
    assert.equal(fresh.some(a=>a.id===regional.id),false);
    assert.equal(dedupeArticles(all).length,2);
  }
  const training=make('City of Bristol opens registration for first online sign language course for teachers 2027');
  assert.ok(eventIdentity(training));
  for(const [word,other] of [['Bristol','York'],['first','second'],['online','in person'],['2027','2028'],['teachers','students']]){
    const next=make(training.originalTitle.replace(word,other));
    assert.equal(sameEvent(training,next),false);
    assert.equal(dedupeArticles([training,next]).length,2);
  }
});

test('unverified secondary discovery may yield to primary evidence, holds and repeats cannot',()=>{
  const choose=overrides=>selectStories({...ctx,all:[regional,mg],...overrides});
  assert.equal(choose({previous:[regional]}).fresh.length,0);
  assert.equal(choose({queued:[regional]}).fresh.length,0);
  const soft={queued:[regional],unconfirmed:[storyKey(regional)]};
  assert.deepEqual(choose(soft).fresh.map(a=>a.id),[mg.id]);
  assert.equal(choose({...soft,ledger:{entries:[{id:regional.id,status:'held'}]}}).fresh.length,0);
  assert.equal(choose({queued:[mg]}).fresh.length,0);
  assert.equal(choose({previous:[regional]}).selection.eventQueued,0);
  assert.equal(choose({queued:[regional]}).selection.eventDuplicates,0);
});

test('fact units reject role reversal, negation, stage, scope, numbers and invented conditions',()=>{
  const good='ブラジル手話通訳センターのサービスがミナスジェライス州の全853自治体に広がった';
  const introduced='e-distribuciónはろう者とのコミュニケーションを円滑にするため顧客対応窓口に手話を導入した';
  for(const [a,text] of [[mg,good],[es,introduced],[course,title]]){
    assert.ok(sourceFacts(a));
    assert.deepEqual(sourceFacts(a),targetFacts(text));
    assert.equal(factIssue(a,text),null);
  }
  const mutations=[
    [mg,good.replace('853','835')],[mg,good.replace('全853自治体','853人の職員')],
    [mg,good.replace('全853','一部の853')],[mg,good.replace('に広がった','に広がる予定だ')],
    [mg,good.replace('州','市')],[mg,good.replace('広がった','広がっていない')],
    [mg,'ミナスジェライス州の全853自治体がブラジル手話通訳センターにサービスを提供している'],
    [es,introduced.replace('手話を導入した','手話を導入する')],[es,introduced.replace('ろう者との','ろう者ではなく市との')],
    [es,introduced.replace('に手話を','が手話に')],[es,introduced.replace('導入した','導入したのではない')],
    [es,introduced.replace('円滑にするため','困難にするため')],[course,title.replace('市が','市向けに')],
    [course,title.replace('講座','無料講座')],[course,title.replace('講座','オンライン講座')],
    [course,title.replace('開始した','延期した')],[course,title.replace('開始した','開始していない')],
  ];
  for(const [a,text] of mutations)assert.ok(factIssue(a,text),text);
});

test('public evidence and signed importer use the same projection, reject mutations and repeats',async()=>{
  const a=course,k=storyKey(a),page=pageReceipt(a,check);
  const prose=a.originalTitle+' en el municipio.';
  const pageHtml='<html><head><link rel="canonical" href="'+a.id+'"/></head><body><h1>'+a.originalTitle+
    '</h1><span class="published">Dic 24, 2026</span><p>'+prose+'</p></body></html>';
  assert.equal(agrees(a,pageHtml,now),true);
  for(const bad of [pageHtml.replace('Dic 24','Dic 25'),pageHtml.replace(prose,'Other service.'),pageHtml.replace(a.id,a.id+'other/'),
    pageHtml.replace('<p>','<p>Cancelado. '),pageHtml.replace('<body>','<base href="/">')])
    assert.equal(agrees(a,bad,now),false);
  const requests=[{...a,id:a.id+'extra/'},{...a,id:city+'?name=PRIVATE'},{...a,originalTitle:'PRIVATE '+a.originalTitle}];
  let calls=0;
  await confirmPages({requests,checkedAt:check},()=>calls++,()=>now);
  assert.equal(calls,0);
  assert.ok(pageRoute(a));
  assert.equal(projectNotice(a,now).article,undefined);
  assert.equal(projectDirect({...a,title},now).article,undefined);
  const version='hy-mt3-q4-terms1',draft=[title,title];
  const r={article:a,hold:false,version,phase:'review',end:true,match:true,passed:true,warnings:[],draft,
    fingerprint:releaseHash([version,a,draft]),first:now/1000-100,
    context:{id:releaseHash([contextPolicy,a.originalTitle,title]),margins:[-400,-400,-400,-400],
      probes:[400,500,5000,450,300,5600],parts:[],topicContrast:[-350,-360],
      scores:[10,300,200,400,15,300,200,500,9000,280,8900,100]}};
  const reason=change=>decide({...ctx,rows:{[k]:{...r,...change}}})[k];
  assert.equal(reason({}),'page');
  assert.equal(reason({page}),'direct');
  assert.equal(reason({page,hold:true}),'hold');
  assert.equal(reason({page,context:null}),'unchecked');
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const receive=(items,override={})=>{
    const digest=releaseHash(items);
    const signature=sign(null,Buffer.from(releaseHash([handoffPolicy,check,check,digest])),privateKey).toString('base64');
    return importNotices({version:1,items,digest,generatedAt:check,checkedAt:check,policy:handoffPolicy,signature},
      {...ctx,now:Date.parse(check)+30000,...override},publicKey);
  };
  const item={...directWire({...a,title}),page};
  assert.equal(receive([item,item]).length,1);
  assert.equal(receive([item],{previous:[a]}).length,0);
  assert.equal(receive([item])[0].page,undefined);
  for(const changed of [{page:undefined},{page:'wrong'},{title:title.replace('市が','市向けに')},{title:title+'病院'},
    {topic:'health'},{id:city+'other/'},{factIssue:'PRIVATE'}])
    assert.throws(()=>receive([{...item,...changed}]));
});

test('press day is resolved only by the primary article and the same local calendar date',async()=>{
  const t=es.originalTitle, time='2026-12-24T00:15:00+01:00', stamp='2026-12-23T23:15:00.000Z';
  const meta=(k,s)=>'<meta property="'+k+'" content="'+s+'">';
  const article={'@type':'NewsArticle','@id':es.id+'#article',headline:t,datePublished:time};
  const ld=obj=>'<script type="application/ld+json">'+JSON.stringify(obj)+'</script>';
  const published=meta('article:published_time',time);
  const doc='<html><head><link rel="canonical" href="'+new URL(es.id).pathname+'">'+
    meta('og:type','news')+meta('og:title',t)+meta('og:url',es.id)+published+ld(article)+
    '</head><body><h1>'+t+'</h1><div class="date">24 diciembre 2026</div><p>'+t+'</p></body></html>';
  for(const page of [doc,doc.replace(published,''),doc.replace(ld(article),''),doc.replace('href="/','href="'+company)])assert.ok(agrees(es,page,now));
  for(const page of [doc.replace(published,'').replace(ld(article),''),
    doc.replace(published,meta('article:modified_time',time)).replace(ld(article),''),
    doc.replace(published,published+published),doc.replace(ld(article),ld(article)+ld(article)),
    doc.replace(ld(article),ld({...article,'@id':es.id+'other'})),
    doc.replaceAll(time,'2026-12-24T00:15:00'),doc.replaceAll(time,'2026-12-24T00:15:00+02:00'),
    doc.replace(time,'2026-12-24T09:00:00+01:00'),doc.replaceAll(time,'2026-12-22T23:15:00.000Z'),
    doc.replace('24 diciembre','25 diciembre'),doc.replace('og:title','title'),doc.replace('<p>','<p>Retificación. '),
    doc.replace('<h1>','<h1>Cambio '),doc.replace('canonical','alternate')])assert.equal(agrees(es,page,now),false);
  assert.equal(agrees(es,doc,Date.parse(stamp)-1),false);
  assert.equal(validPressTime('2026-02-29'),false);
  assert.equal(validPressTime('2026-03-29T02:15:00+01:00'),false);
  assert.equal(validPressTime('2026-07-01T00:15:00+02:00'),true);
  const data=await confirmPages({requests:[es],checkedAt:check},async url=>({
    url,status:200,headers:new Headers({'Content-Type':'text/html'}),body:[Buffer.from(doc)]
  }),()=>now);
  const exact={...es,publishedAt:stamp}, page=pageReceipt(exact,check);
  assert.deepEqual(data.receipts,{[pageReceipt(es,check)]:{publishedAt:stamp,page}});
  assert.equal(storyKey(exact),storyKey(es));
  const ja='e-distribuciónはろう者とのコミュニケーションを円滑にするため顧客対応窓口に手話を導入した';
  const item={...directWire({...exact,title:ja}),page};
  assert.equal(projectDirect(item,now,check).article.publishedAt,stamp);
  const key=storyKey(es),draft=[ja,ja],version='hy-mt3-q4-terms1';
  const r={article:es,phase:'review',hold:false,match:true,passed:true,end:true,first:now/1000-5,version,draft,
    warnings:[],fingerprint:releaseHash([version,es,draft]),context:{id:releaseHash([contextPolicy,t,ja]),
    margins:[-400,-400,-400,-400],probes:[100,200,7000,100,200,7100],topicContrast:[-300,-300],parts:[],
    scores:[10,300,200,400,15,300,200,500,9000,280,8900,100]}};
  const outcome=props=>decide({...ctx,rows:{[key]:{...r,...props}}})[key];
  assert.equal(outcome({}),'page');
  assert.equal(outcome({page,pageTime:stamp}),'direct');
  assert.equal(es.publishedAt,'2026-12-24');
  for(const bad of [{page},{pageTime:stamp},{page,pageTime:date},{page,pageTime:stamp,hold:true},
     {page:pageReceipt(es,check),pageTime:stamp},{page,pageTime:'2026-12-24T23:01:00.000Z'}])
    assert.notEqual(outcome(bad),'direct');
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const receive=items=>{
    const digest=releaseHash(items);
    const signature=sign(null,Buffer.from(releaseHash([handoffPolicy,check,check,digest])),privateKey).toString('base64');
    return importNotices({version:1,items,digest,generatedAt:check,checkedAt:check,policy:handoffPolicy,signature},
      {...ctx,now:Date.parse(check)+10000},publicKey);
  };
  assert.equal(receive([item])[0].publishedAt,stamp);
  for(const change of [{publishedAt:es.publishedAt},{publishedAt:date},{pageTime:stamp},{page:'wrong'},{title:ja+'予定'}])
    assert.throws(()=>receive([{...item,...change}]));
});
