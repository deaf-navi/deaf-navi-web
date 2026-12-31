import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {latestNewsSlot} from './domestic-schedule-guard.mjs';
import {WORLD_DIRECT_FEEDS} from '../src/world-curate.mjs';

function count(n) {
  if(!Number.isSafeInteger(n)||n<0) throw Error('Invalid World metric');
  return n;
}
function flag(b) {
  if(typeof b!=='boolean') throw Error('Invalid World flag');
  return b;
}
const pick=(row,keys)=>Object.fromEntries(keys.map(k=>[k,count(row[k])]));
export function project(input,now=Date.now()){
  // Earlier layouts are unchanged prefixes during rollout and rollback.
  if(input.version!==1 || ![10,17,21,25,26,WORLD_DIRECT_FEEDS.length].includes(input.direct.length)) throw Error('Invalid World version');
  const checkedAt=new Date(input.checkedAt).toISOString(), updatedAt=new Date(input.updatedAt).toISOString();
  const directCheckedAt=new Date(input.directCheckedAt??checkedAt).toISOString();
  if(directCheckedAt<checkedAt||directCheckedAt>updatedAt)throw Error('Invalid World publisher time');
  if(Date.parse(updatedAt)<Date.parse(checkedAt)||Date.parse(updatedAt)>now+300000||
     now-Date.parse(updatedAt)>45*60000||now-Date.parse(checkedAt)>13*3600000) throw Error('World VPS status is stale');
  const s=input.search;
  const search=pick(s,['configured','planned','deferred','requested','succeeded','empty','failed','rateLimited','skipped','accepted','covered24h']);
  search.recent=pick(s.recent,['planned','succeeded']);
  search.warmingUp=flag(s.warmingUp);
  search.stopReason=s.rateStop?'rate-limit':null;
  const direct=input.direct.map((d,i)=>({
    sourceName:WORLD_DIRECT_FEEDS[i].name,status:d.status===null?null:count(d.status),
    accepted:d.accepted===null?null:count(d.accepted),failures:count(d.failures??0),
    revalidated:d.revalidated===1,reused:count(d.reused??0),error:d.accepted===null?'feed-unavailable':null
  }));
  const local=pick(input.local,['waiting','review','failed','passed','processed','stops','resumes']);
  local.paused=flag(input.local.paused);
  local.checking=flag(input.local.checking??false);
  for(const k of ['ready','delivered','direct','directDelivered'])local[k]=count(input.local[k]??0);
  if(local.direct>local.ready||local.directDelivered>local.delivered)throw Error('Invalid World counts');
  return {collection:{checkedAt,directCheckedAt,sourceHealth:{search,direct}},
    translation:{version:2,provider:'vps-local',checkedAt,updatedAt,local,pending:[]}};
}
async function sync(){
  const event=process.env.GITHUB_EVENT_NAME;
  const scheduled=['schedule','workflow_run'].includes(event);
  const slot=latestNewsSlot(new Date());
  for(let i=0;i<28;i++){
    try {
      const res=await fetch('https://deafnavi.com/stories/world-news-status.json',{
        redirect:'error',signal:AbortSignal.timeout(12500),headers:{'User-Agent':'Codex-DeafNavi-Verification'}});
      if(!res.ok)throw Error('World VPS report unavailable');
      const {collection,translation}=project(await res.json());
      if(scheduled&&new Date(collection.checkedAt)<slot)throw Error('Waiting for VPS slot');
      if(translation.local.checking)throw Error('Waiting for private contextual review');
      if(translation.local.waiting && !translation.local.paused && i<(scheduled?25:3))
        throw Error('Waiting for local translation');
      for(const [key,obj] of Object.entries({collection,translation})){
        await writeFile('.state/world-'+key+'.json',JSON.stringify(obj,null,2)+'\n');
      }
      console.log('VPS local',translation.local);
      return;
    }catch{
      if(i===27 || (!scheduled&&i>3))throw Error('World VPS did not confirm this slot. No external fallback.');
      await sleep(20000);
    }
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await sync();
