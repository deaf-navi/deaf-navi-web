import {readFileSync} from 'node:fs';
import {buildQueryJobs,collectWorldFeeds} from '../../src/world-curate.mjs';
import {selectStories} from './select.mjs';
import {storyKey} from '../../src/lib/world-queue.mjs';
import {pageRoute,pageReceipt} from '../../src/lib/world-page.mjs';

// Never send a queue, an article URL or a headline to a search or translation API.
// Only preconfigured RSS, public post and newsroom lists and their own cache validators are requested.
const {previous,collection,published,ledger,queued,delivered,unconfirmed,publishersOnly}=JSON.parse(readFileSync(0,'utf8'));
const jobs=buildQueryJobs().filter(j=>!publishersOnly||j.sourceMode==='official-feed');
const allowed=new Set(jobs.map(j=>j.url));
const request=async(url,{headers={}}={})=>{
  if(!allowed.has(url)||new URL(url).protocol!=='https:')throw Error('unknown feed');
  return fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{'User-Agent':'DeafNaviWorld/1.0 (+https://github.com/deaf-navi/deaf-navi-web)',...headers}});
};
console.log=console.warn=()=>{};
const {all,sourceHealth,state}=await collectWorldFeeds(jobs,request,{previous:collection});
const directCheckedAt=new Date().toISOString();
if(publishersOnly){
  // A publisher-only rollout check must never advance search freshness,
  // consume a retry or reset its success map or cooldown.
  sourceHealth.search=collection.sourceHealth.search;
  for(const key of ['firstCheck','success','retryAt'])state[key]=collection[key];
}
const unverified=new Set(sourceHealth.direct.filter(r=>r.accepted===null).map(r=>r.sourceName));
const cooling=new Set(Object.entries(state.feeds).filter(([,f])=>Date.parse(f.retryAt)>Date.now())
  .map(([url])=>new URL(url).origin+'/'));
const {fresh,published:history,selection,performance,evidence}=selectStories({all,previous,published,ledger,queued,
  history:collection.performance?.records,delivered,unverified,unconfirmed});
const seen=new Set(queued.map(a=>a.id));
const pageKeys=new Set(),pageSources={};
const checkedAt=publishersOnly?collection.checkedAt:directCheckedAt;
for(const a of all){
  if(!pageRoute(a)||unverified.has(a.sourceName)||cooling.has(a.sourceUrl))continue;
  const peers=all.filter(b=>b.sourceMode==='official-feed'&&(a.id===b.id||a.originalTitle===b.originalTitle));
  if(peers.every(b=>storyKey(a)===storyKey(b)&&!unverified.has(b.sourceName)&&
      pageReceipt(a,checkedAt)===pageReceipt(b,checkedAt))&&
     peers.filter(b=>a.sourceName===b.sourceName).length===1){
    pageKeys.add(storyKey(a));
    pageSources[storyKey(a)]=pageReceipt(a,checkedAt);
  }
}
const observations=all.filter(a=>seen.has(a.id)).map(({id,originalTitle,originalSummary,publishedAt})=>
  ({id,originalTitle,originalSummary,publishedAt}));
process.stdout.write(JSON.stringify({
  collection:{...state,sourceHealth,selection,performance,pageKeys:[...pageKeys],pageSources,directCheckedAt,checkedAt},
  published:history, fresh, observations, evidence
}));
