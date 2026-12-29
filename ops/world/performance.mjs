import {WORLD_DIRECT_FEEDS,normalizeTitleKey} from '../../src/world-curate.mjs';
import {storyKey} from '../../src/lib/world-queue.mjs';
import {releaseHash} from '../../src/lib/world-release.mjs';
import {withinWeek} from '../../src/lib/world-institutions.mjs';

const DAY=86400000;
const sources=new Map(WORLD_DIRECT_FEEDS.map((f,i)=>[f.name,i]));
export const feedIndex=a=>a.sourceMode==='official-feed'?sources.get(a.sourceName):undefined;

// The private 30-day cohort is keyed by story, not by poll. Keep the first
// source attribution. Alternate channels must not improve a publisher's yield.
export function evaluateSources({history={},observations,selected,delivered={},now}){
  const records={},links=new Set(),titles=new Set();
  const counts=WORLD_DIRECT_FEEDS.map(()=>({recent:0,selected:0,published:0,closed:0,closedPublished:0}));
  const add=(k,v)=>{
    if(!counts[v.feed]||now-v.at>30*DAY||v.at>now||links.has(v.link)||titles.has(v.title))return;
    links.add(v.link);titles.add(v.title);
    const deliveredAt=delivered[k]??v.deliveredAt;
    const timely=Number.isFinite(deliveredAt)&&deliveredAt>=v.at&&deliveredAt-v.at<=7*DAY;
    const c=counts[v.feed];
    c.recent++;
    if(v.selected||selected.has(k))c.selected++;
    if(timely)c.published++;
    if(now-v.at>7*DAY){
      c.closed++;
      if(timely)c.closedPublished++;
    }
    records[k]={...v,selected:v.selected||selected.has(k),deliveredAt};
  };
  for(const [k,v] of Object.entries(history))add(k,v);
  for(const a of observations){
    const feed=feedIndex(a),at=Date.parse(a.publishedAt);
    if(feed===undefined||!Number.isFinite(at)||!withinWeek(a,now))continue;
    add(storyKey(a),{feed,at,link:releaseHash(a.id),title:releaseHash(normalizeTitleKey(a.originalTitle))});
  }
  return {records,counts};
}

// Only complete seven-day observation windows affect priority. Never drop
// a source, change a request budget, or let an old success displace fresh news.
export function priorityOf(a,counts){
  const c=counts?.[feedIndex(a)];
  return c?(c.closedPublished+1)/(c.closed+4):0.25;
}
