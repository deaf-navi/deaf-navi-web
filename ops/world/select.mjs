import {MAX_ARTICLES,dedupeArticles,normalizeTitleKey,preferredDuplicateSort,selectFreshBalancedArticles,stripInternal} from '../../src/world-curate.mjs';
import {planWorldQueue,storyKey} from '../../src/lib/world-queue.mjs';
import {directSource,projectNotice,pageCandidate} from '../../src/lib/world-auto.mjs';
import {evaluateSources,priorityOf,feedIndex} from './performance.mjs';
import {textReason,publicHeadline} from '../../src/lib/world-direct.mjs';
import {headlineShape} from '../../src/lib/world-headline.mjs';
import {conditionCandidate} from '../../src/lib/world-conditions.mjs';
import {publisherFeed} from '../../src/lib/world-publisher-feeds.mjs';
import {institution,withinWeek,reviewableDay} from '../../src/lib/world-institutions.mjs';
import {eventIndex} from '../../src/lib/world-events.mjs';
import {journal} from '../../src/lib/world-journals.mjs';
import {sourceFingerprint,heldPublicationReason} from '../../src/lib/publication-ledger.mjs';

// A ranking signal only. Neither this check nor RSS membership can authorize
// publication. The offline worker must translate and verify the exact pair.
export function plausible(a,now){
  if(a.originalTitle!==a.originalSummary)return false;
  if(pageCandidate(a,now))return true;
  if(directSource(a,now).reason)return false;
  const layout=headlineShape(a);
  if(layout)return layout.parts?.every(t=>!textReason(t)&&publicHeadline(t))??false;
  return conditionCandidate(a.originalTitle)||(!textReason(a.originalTitle)&&publicHeadline(a.originalTitle)) || !!projectNotice(a,now).article;
}

// Private routing metadata only. The publication side always recomputes
// authority, identity, dates and safety from the original article.
export function intake(a,now){
  const week=withinWeek(a,now);
  const layout=headlineShape(a);
  const page=pageCandidate(a,now);
  const source=directSource(a,now);
  const reason=layout?.reason??(page?'page':source.reason??(plausible(a,now)?'candidate':'headline'));
  const priority=week&&journal(a)&&!source.reason ? -1 :
    ['candidate','page'].includes(reason)?(week?0:2):(week?1:3);
  return {week,priority,reason,route:a.sourceMode,sections:layout?.parts?.length??1,
    sourceCheck:page?'needs-page':source.reason??'verified',
    timestamp:a.publishedAt?.length===10?'day':'instant',
    topic:a.topic,feed:feedIndex(a)??null,
    datePrefix:!!layout?.stamp,publishedAt:a.publishedAt};
}

export function selectStories({all,previous,published,ledger,queued=[],now=Date.now(),history={},delivered={},unverified=new Set(),unconfirmed=[]}){
  if(!previous.length||!Array.isArray(ledger?.entries))throw Error('Missing World history');
  const blocked=new Set(ledger.entries.filter(e=>['held','excluded','archived'].includes(e.status))
    .flatMap(e=>[e.id,e.sourceFingerprint]).filter(Boolean));
  // A provisional secondary source may be superseded by an independently
  // verifiable primary report. Never transfer approvals or release a hold.
  const official=eventIndex(all.filter(a=>institution(a)&&!unverified.has(a.sourceName)&&pageCandidate(a,now)));
  const secondary=new Set(unconfirmed);
  const superseded=new Map(queued.filter(a=>secondary.has(storyKey(a))&&official.has(a)&&!institution(a)&&
    !blocked.has(a.id)&&!blocked.has(sourceFingerprint(a))&&!published[storyKey(a)]&&!heldPublicationReason(a,ledger))
    .map(a=>[storyKey(a),a.publishedAt]));
  const prior=[...previous,...queued.filter(a=>!superseded.has(storyKey(a)))];
  const priorEvents=eventIndex(prior);
  const liveEvents=eventIndex(previous);
  const ids=new Set([...previous,...queued].map(a=>a.id)), titles=new Set(prior.map(a=>normalizeTitleKey(a.originalTitle)).filter(Boolean));
  // Check dates (including batch dates) and the ledger on all sightings before
  // allowing a different route to win. Keep a blocked match in its cluster.
  const plan=planWorldQueue({state:{pending:[],published},selected:all,previous,ledger,now});
  const observation=a=>JSON.stringify([storyKey(a),a.sourceUrl,a.publishedAt]);
  const valid=new Set(plan.fresh.map(observation));
  const deny=new Set(), likely=new Set(), skip=new Set();
  const versions=new Map(), conflict=new Set();
  for(const a of all.filter(a=>a.sourceMode==='official-feed')){
    const v=observation(a);
    if(versions.has(a.id)&&versions.get(a.id)!==v)conflict.add(a.id);
    versions.set(a.id,v);
  }
  let eventDuplicates=0,eventQueued=0;
  for(const a of all){
    const k=storyKey(a);
    if(priorEvents.has(a)){
      deny.add(a);
      if(liveEvents.has(a))eventDuplicates++;
      else eventQueued++;
    }
    else if(conflict.has(a.id)||ids.has(a.id)||titles.has(normalizeTitleKey(a.originalTitle))||plan.published[k]||
       !valid.has(observation(a))||blocked.has(a.id)||blocked.has(sourceFingerprint(a)))deny.add(a);
    else if(headlineShape(a)?.reason==='programme'||a.sourceMode==='official-feed'&&unverified.has(a.sourceName))skip.add(a);
    else if(institution(a)&&(!(withinWeek(a,now)||reviewableDay(a,now))||unverified.has(a.sourceName)||a.topic==='health'))skip.add(a);
    else if(journal(a)){
      if(withinWeek(a,now)&&directSource(a,now).article)likely.add(a);
      else skip.add(a);
    }
    else if(plausible(a,now))likely.add(a);
    else if(publisherFeed(a))skip.add(a);
  }
  // Seed fuzzy matching with nearby published/held stories. Exact title and
  // permalink checks above also cover older stories, without a time cutoff.
  const anchors=prior.filter(a=>now-Date.parse(a.publishedAt)<=60*86400000)
    .map(a=>({...a,_dedupeKey:normalizeTitleKey(a.originalTitle)}));
  for(const a of anchors)deny.add(a);
  const priority=a=>deny.has(a)?(superseded.get(storyKey(a))===a.publishedAt&&!conflict.has(a.id)?0:4):
    likely.has(a)?(a.sourceMode==='official-feed'?3:2):skip.has(a)?0:1;
  const counts=evaluateSources({history,observations:[],selected:new Set(),now,delivered}).counts;
  const groups=dedupeArticles([...anchors,...all],(a,b)=>priority(b)-priority(a)||
    Number(unverified.has(a.sourceName))-Number(unverified.has(b.sourceName))||
    (feedIndex(a)??Infinity)-(feedIndex(b)??Infinity)||
    preferredDuplicateSort(a,b)||a.id.localeCompare(b.id));
  const selected=groups.filter(a=>!deny.has(a)&&!skip.has(a));
  const recent=a=>withinWeek(a,now);
  const tier=a=>likely.has(a)?(recent(a)?0:1):(recent(a)?2:3);
  const age=a=>Math.floor((now-Date.parse(a.publishedAt))/86400000);
  const ordered=[0,2,1,3].flatMap(n=>{
    const pool=selectFreshBalancedArticles(selected.filter(a=>tier(a)===n));
    return n===0?pool.sort((a,b)=>Number(!!journal(b))-Number(!!journal(a))||
      age(a)-age(b)||priorityOf(b,counts)-priorityOf(a,counts)):pool;
  });
  const fresh=ordered.slice(0,MAX_ARTICLES);
  const priorityRows=fresh.filter(a=>likely.has(a));
  const reasons={};
  for(const a of skip){
    const reason=unverified.has(a.sourceName)?'unverified':directSource(a,now).reason??textReason(a.originalTitle)??'topic';
    reasons[reason]=(reasons[reason]??0)+1;
  }
  const evidence=Object.fromEntries(fresh.map(a=>[storyKey(a),intake(a,now)]));
  const intakeCounts={};
  for(const v of Object.values(evidence))intakeCounts[v.reason]=(intakeCounts[v.reason]??0)+1;
  const selection={intakeCounts,seen:all.length,uniqueLinks:new Set(all.map(a=>a.id)).size,
    reasons,skippedFeeds:skip.size,eventDuplicates,eventQueued,duplicates:all.length-(deny.size-anchors.length)-skip.size-selected.length,
    overflow:selected.length-fresh.length,addedFeeds:all.filter(publisherFeed).length,blocked:deny.size-anchors.length,
    fresh:fresh.length,week:fresh.filter(recent).length,priority:priorityRows.length,
    priorityWeek:priorityRows.filter(recent).length,priorityFeeds:priorityRows.filter(publisherFeed).length};
  const observations=groups.filter(a=>!deny.has(a)&&!unverified.has(a.sourceName));
  const performance=evaluateSources({history,observations,selected:new Set(fresh.map(storyKey)),delivered,now});
  // Show overlapping category coverage separately from first-source credit.
  performance.coverage=counts.map((_,i)=>{
    const sightings=all.filter(a=>feedIndex(a)===i);
    const ids=new Set(sightings.map(a=>a.id));
    const recentIds=new Set(sightings.filter(recent).map(a=>a.id));
    const elsewhere=new Set(all.filter(a=>feedIndex(a)!==i).map(a=>a.id));
    const exclusive=links=>[...links].filter(id=>!elsewhere.has(id)).length;
    return {seen:ids.size,exclusive:exclusive(ids),week:recentIds.size,exclusiveWeek:exclusive(recentIds),
      reused:sightings.some(a=>unverified.has(a.sourceName))};
  });
  return {fresh:fresh.map(stripInternal),published:plan.published,selection,performance,evidence};
}
