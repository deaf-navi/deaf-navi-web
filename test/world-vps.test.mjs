import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {newlyReviewed,provider,validateRelease,releaseHash} from '../src/lib/world-release.mjs';
import {project} from '../scripts/world-vps-status.mjs';
import {WORLD_DIRECT_FEEDS} from '../src/world-curate.mjs';
import {terms} from '../ops/world/terms.mjs';
const now=Date.now(), iso=new Date(now).toISOString();
const article={id:'https://example.org/local/story',sourceUrl:'https://example.org',sourceName:'Local',
  originalTitle:'Library offers sign language workshops',originalSummary:'Library offers sign language workshops',
  title:'図書館で手話講座を開催',summary:'図書館で手話講座を開催',sourceMode:'official-feed',
  publishedAt:iso,region:'americas',topic:'education',translationProvider:provider};
const make=a=>({article:a,approval:{digest:releaseHash(a),publicOnly:true,sourceVerified:true,
  translationVerified:true,reviewedAt:iso}});
const ledger={entries:[]};
test('manual approval is content-bound, no implicit publication or duplicate',()=>{
 const r=make(article);
 assert.deepEqual(newlyReviewed([r,r],[],ledger,{},now),[article]);
 assert.deepEqual(newlyReviewed([r],[{...article,id:'https://example.org/second'}],ledger,{},now),[]);
 for(const k of ['title','originalTitle','id','publishedAt','sourceUrl']){
   assert.throws(()=>validateRelease({...r,article:{...article,[k]:article[k]+'X'}},ledger,now));
 }
 for(const k of ['publicOnly','translationVerified','sourceVerified']){
   assert.throws(()=>validateRelease({...r,approval:{...r.approval,[k]:false}},ledger,now));
 }
 assert.throws(()=>validateRelease(make({...article,topic:'health'}),ledger,now));
 assert.throws(()=>validateRelease(make({...article,id:'file:///etc/passwd'}),ledger,now));
 assert.throws(()=>validateRelease(r,{entries:[{id:article.id,status:'held'}]},now));
 assert.deepEqual(newlyReviewed([r],[],ledger,{},now+49*3600000),[]);
});
test('private fields never transit the status projector, stale data fails',()=>{
 const input={version:1,checkedAt:iso,updatedAt:iso,originalTitle:'PRIVATE',search:{
 configured:1,planned:1,deferred:0,requested:1,succeeded:1,empty:0,failed:0,rateLimited:0,skipped:0,
 accepted:4,covered24h:1,recent:{planned:1,succeeded:1},warmingUp:true,feed:'PRIVATE'},
 direct:WORLD_DIRECT_FEEDS.map(()=>({status:200,accepted:1,sourceName:'PRIVATE'})),
 local:{waiting:1,review:1,failed:0,passed:0,processed:1,stops:0,resumes:0,paused:false,rows:['PRIVATE']}};
 assert.doesNotMatch(JSON.stringify(project(input,now)),/PRIVATE/);
 assert.equal(project({...input,direct:input.direct.slice(0,21)},now).collection.sourceHealth.direct.length,21);
 assert.equal(project(input,now).collection.directCheckedAt,iso);
 assert.equal(project({...input,direct:input.direct.slice(0,25)},now).collection.sourceHealth.direct.length,25);
 assert.equal(project(input,now).collection.sourceHealth.direct[25].sourceName,WORLD_DIRECT_FEEDS[25].name);
 assert.throws(()=>project({...input,directCheckedAt:new Date(Date.parse(iso)+1).toISOString()},now));
 assert.throws(()=>project({...input,direct:input.direct.slice(0,24)},now));
 assert.equal(project(input,now).translation.local.checking,false);
 assert.equal(project({...input,local:{...input.local,checking:true}},now).translation.local.checking,true);
 assert.throws(()=>project({...input,local:{...input.local,checking:'false'}},now));
 assert.throws(()=>project(input,now+60*60000));
 assert.throws(()=>project({...input,local:{...input.local,waiting:'PRIVATE'}},now));
});
test('workflow requests no outside translator and keeps ingestion private',()=>{
 const workflow=readFileSync('.github/workflows/curate-world.yml','utf8');
 assert.doesNotMatch(workflow,/CODEX_APP_SERVER|WORLD_JP_CODEX|use_codex_post_edit|world-morning-check/);
 assert.match(workflow,/world-vps-status/);
 assert.equal(terms('O custo é de 30 libras esterlinas.').length,0);
 assert.equal(terms('curso de Libras')[0][1],'ブラジル手話');
 assert.equal(terms('수어 교육')[0][1],'手話');
 for(const name of ['translation','collection']){
   const data=readFileSync('.state/world-'+name+'.json','utf8');
   assert.doesNotMatch(data,/"(?:article|originalTitle|originalSummary|feeds|items|publicReview)"\s*:/);
 }
});
