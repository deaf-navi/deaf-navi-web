import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,wire,projectNotice,importNotices} from '../src/lib/world-auto.mjs';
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
const item=wire(article);
const batch={version:1,items:[item],digest:releaseHash([item]),checkedAt:iso,generatedAt:iso};
function row(a=article,props={}){
  const r={article:a,phase:'review',version:'hy-mt3-q4-terms1',warnings:[],hold:false,
    first:now/1000-60,passed:true,match:true,end:true,draft:['PRIVATE','PRIVATE'],...props};
  return {...r,fingerprint:releaseHash([r.version,a,r.draft])};
}
function decision(r,overrides={}){
  const key=storyKey(r.article);
  return decide({...ctx,rows:{[key]:r},...overrides})[key];
}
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
