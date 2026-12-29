import {readFileSync} from 'node:fs';
import {buildQueryJobs,collectWorldFeeds,dedupeArticles,selectFreshBalancedArticles,stripInternal,prioritizeRecentTranslations} from '../../src/world-curate.mjs';
import {planWorldQueue,storyKey} from '../../src/lib/world-queue.mjs';

// Never send a queue, an article URL or a headline to a search or translation API.
// Only preconfigured RSS URLs and their own cache validators are requested.
const {previous,collection,published,ledger}=JSON.parse(readFileSync(0,'utf8'));
const jobs=buildQueryJobs();
const allowed=new Set(jobs.map(j=>j.url));
const request=async(url,{headers={}}={})=>{
  if(!allowed.has(url)||new URL(url).protocol!=='https:')throw Error('unknown feed');
  return fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{'User-Agent':'DeafNaviWorld/1.0 (+https://github.com/deaf-navi/deaf-navi-web)',...headers}});
};
console.log=console.warn=()=>{};
const {all,sourceHealth,state}=await collectWorldFeeds(jobs,request,{previous:collection});
const plan=planWorldQueue({state:{pending:[],published},selected:dedupeArticles(all),previous,ledger});
const titles=new Set(previous.map(x=>x.originalTitle));
const fresh=prioritizeRecentTranslations(selectFreshBalancedArticles(plan.fresh.filter(a=>!plan.published[storyKey(a)]&&!titles.has(a.originalTitle))));
process.stdout.write(JSON.stringify({
  collection:{...state,sourceHealth,checkedAt:new Date().toISOString()},
  published:plan.published, fresh:fresh.map(stripInternal)
}));
