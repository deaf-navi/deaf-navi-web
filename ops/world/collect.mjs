import {readFileSync} from 'node:fs';
import {buildQueryJobs,collectWorldFeeds} from '../../src/world-curate.mjs';
import {selectStories} from './select.mjs';

// Never send a queue, an article URL or a headline to a search or translation API.
// Only preconfigured RSS URLs and their own cache validators are requested.
const {previous,collection,published,ledger,queued}=JSON.parse(readFileSync(0,'utf8'));
const jobs=buildQueryJobs();
const allowed=new Set(jobs.map(j=>j.url));
const request=async(url,{headers={}}={})=>{
  if(!allowed.has(url)||new URL(url).protocol!=='https:')throw Error('unknown feed');
  return fetch(url,{redirect:'error',signal:AbortSignal.timeout(18000),
    headers:{'User-Agent':'DeafNaviWorld/1.0 (+https://github.com/deaf-navi/deaf-navi-web)',...headers}});
};
console.log=console.warn=()=>{};
const {all,sourceHealth,state}=await collectWorldFeeds(jobs,request,{previous:collection});
const {fresh,published:history,selection}=selectStories({all,previous,published,ledger,queued});
const seen=new Set(queued.map(a=>a.id));
const observations=all.filter(a=>seen.has(a.id)).map(({id,originalTitle,originalSummary,publishedAt})=>
  ({id,originalTitle,originalSummary,publishedAt}));
process.stdout.write(JSON.stringify({
  collection:{...state,sourceHealth,selection,checkedAt:new Date().toISOString()},
  published:history, fresh, observations
}));
