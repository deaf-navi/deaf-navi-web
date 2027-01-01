import {headlineShape,targetParts} from './world-headline.mjs';
import {publisherFeed,publisherLink} from './world-publisher-feeds.mjs';
import {pageRoute,currentPage,checkedNumber} from './world-page.mjs';
import {institution,withinWeek,reviewableDay,resolvedPress} from './world-institutions.mjs';
import {eventIndex} from './world-events.mjs';
import {journal,journalTopic,journalLink,editionKey} from './world-journals.mjs';
import {factIssue} from './world-fact-review.mjs';
import {contextAudit,clinicalText} from './world-context.mjs';
import {releaseHash} from './world-release.mjs';
import {planWorldQueue,storyKey} from './world-queue.mjs';
import {heldPublicationReason,sourceFingerprint} from './publication-ledger.mjs';
import {worldLocation} from './world-location.mjs';
import {readHeadline} from './world-local-translation.mjs';
import {factHeadline} from './world-local-facts.mjs';
import {publicNotice} from './world-notices.mjs';
import {isWeakJapaneseTranslation,polishJapaneseWithSource,translationReviewReason} from './world-translation.mjs';
import {generalPublisher} from '../../scripts/world-public-facts.mjs';
import {articleDate} from '../../scripts/world-source-dates.mjs';
import {regionalDesk,regionalSubject,quotedLabel} from './world-evidence.mjs';
import {flags,role} from '../../ops/world/filters.mjs';
import {verify} from 'node:crypto';
import {catalogueSource,educationDesk,deskTranslation,directReview,contextPolicy} from './world-direct.mjs';

// Inference bindings stay stable. Old approvals cannot cross this release.
export const handoffPolicy=contextPolicy+'-evidence-2';
const DAY=86400000;
export const autoProvider='Deaf Navi local rules v2';
export const directProvider='Hy-MT3 local (automatic)';
const topics={accessibility:'アクセシビリティ・情報保障',rights:'権利・制度',education:'教育',
  technology:'技術・AI',culture:'文化・社会',sports:'デフスポーツ',general:'一般'};
const medical=/\b(?:patient\w*|diagnos\w*|treatment|therapy|medical|clinical|hospital|implant\w*|surgery|hearing loss|hearing aids?|paciente\w*)\b|患者|医療|醫療|病院|診断|治療|補聴器|人工内耳|手術|疾患|환자|질환|의료|진단|인공와우|병원/iu;
const personal=/(?:meine? (?:mutter|vater|tochter|sohn)|familie|opfer|tätere?|betroffene[rn]? |henkilötied|perheeni|äitini|isäni|uhri|пострадавш|родител|ребёнок|ребенок|персональные данн|(?<!\p{L})(?:сын|дочь|мать|отец|семья|жертв\p{L}*|мо[яйёие])(?!\p{L}))|\b(?:famil(?:y|ies)|father|mother|sister|brother|wife|husband|daughter|son|my|his|her|victim\w*|suspect\w*|fam[ií]lias?)\b|家族|父親|母親|被害者|容疑者|가족|사연/iu;
function sensitive(text){
  if(medical.test(text)||clinicalText(text))return 'medical';
  if(personal.test(text))return 'personal';
}
function safeLink(a,origin){
  if(a.sourceMode==='official-feed'){
    const slug=a.originalTitle.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    const date=a.publishedAt.slice(0,10).replaceAll('-','/');
    return slug.length>=12 && [slug,date+'/'+slug].some(p=>[origin+'/'+p,origin+'/'+p+'/'].includes(a.id));
  }
  // Only opaque Google News RSS envelopes, no embedded URL or tracking suffix.
  const token=/^https:\/\/news\.google\.com\/rss\/articles\/(CBMi[A-Za-z0-9_-]{55,796})\?oc=5$/.exec(a.id)?.[1];
  if(!token)return false;
  const b=Buffer.from(token,'base64url');
  const i=b[3]<128?4:5, n=i===4?b[3]:(b[3]&127)+128*b[4];
  return b.toString('base64url')===token && b[0]===8 && b[1]===19 && b[2]===34 &&
    (i===4 || b[4]>0) && b.length===i+n && /^AU_yq[A-Za-z0-9_-]+$/.test(b.subarray(i).toString('latin1'));
}

// Only the approved Japanese headline extends the public source metadata.
export const wire=({id,originalTitle,sourceUrl,sourceMode,publishedAt,topic})=>
  ({id,originalTitle,sourceUrl,sourceMode,publishedAt,topic});
export const directWire=a=>({...wire(a),title:a.title});

function screenSource(input,now,direct,verifiedPage=false,preflight=false){
  const raw=wire(input), t=raw.originalTitle;
  if(Object.values(raw).some(x=>typeof x!=='string'||!x||x.length>1024))return {reason:'shape'};
  if(raw.topic==='health')return {reason:'medical'};
  const risk=sensitive(t);
  if(risk)return {reason:risk};
  const layout=headlineShape(raw);
  if(layout&&(!direct||layout.reason))return {reason:layout.reason??'scope'};
  if(layout?.stamp&&!withinWeek(raw,now))return {reason:'date'};
  const quote=quotedLabel(t);
  if(quote===false||quote&&!direct)return {reason:'scope'};
  if(!Object.hasOwn(topics,raw.topic) || t.length>180 || t!==t.normalize('NFC') || t.trim()!==t ||
     /[‘“「」”"|｜—–<>@\\/\p{C}\p{Zl}\p{Zp}]|[。.].|\d{5}|(?:\d[ -]?){7}/u.test(layout?.plain??quote?.plain??t.replace(/(?<=\p{Script=Latin})’(?=\p{Script=Latin})/gu,"'")))return {reason:'scope'};
  const a={...raw,originalSummary:t,topicLabel:topics[raw.topic]};
  const world={sourceUrl:a.sourceUrl,url:a.id,mode:a.sourceMode,publishedAt:a.publishedAt};
  const feed=direct && publisherFeed(a);
  const desk=journal(a);
  if(desk){
    if(!direct||!journalTopic(t))return {reason:'source'};
    if(!withinWeek(a,now))return {reason:'date'};
    if(!journalLink(a.id,desk.root))return {reason:'link'};
  }
  if(feed?.weekly&&!withinWeek(a,now))return {reason:'date'};
  const civic=institution(a);
  if(civic){
    if(!direct)return {reason:'source'};
    if(a.publishedAt.length===10){
      if(preflight&&reviewableDay(a,now)&&pageRoute(a))return {pendingTime:true};
      return {reason:'date'};
    }
    if(!withinWeek(a,now))return {reason:'date'};
    if(!pageRoute(a))return {reason:'source'};
    if(!verifiedPage)return {reason:'page'};
  }
  if(!desk&&!civic&&!feed&&!generalPublisher(world,now,a.topicLabel)&&!(direct&&(catalogueSource(a)||educationDesk(a)||regionalDesk(a,now))))
    return {reason:direct&&regionalSubject(a)?'date':'source'};
  const url=new URL(a.sourceUrl);
  if(url.protocol!=='https:'||url.port||![url.origin,url.origin+'/'].includes(a.sourceUrl)||
     !desk && !(verifiedPage && pageRoute(a)) && !(feed ? publisherLink(a,feed) : safeLink(a,url.origin)))return {reason:'link'};
  if(!Number.isFinite(Date.parse(a.publishedAt))||new Date(a.publishedAt).toISOString()!==a.publishedAt ||
     Date.parse(a.publishedAt)>now||now-Date.parse(a.publishedAt)>30*DAY ||
     ['conflict','batch'].includes(articleDate(a)))return {reason:'date'};
  return {article:{...a,sourceName:url.hostname.replace(/^www\./,'')}};
}

export function directSource(input,now=Date.now()){
  return screenSource(input,now,true);
}

// This alternative is a private translation candidate only. A signed page
// receipt is mandatory on both sides of the eventual handoff.
export function pageCandidate(a,now){
  if(!pageRoute(a))return false;
  const check=screenSource(a,now,true,true,true);
  return !!(check.article||check.pendingTime);
}

// Recheck the exact title on the receiving end, without editing the AI output.
export function projectDirect(input,now=Date.now(),checkedAt){
  if(journal(input)){
    const at=Date.parse(input.editionAt);
    if(input.edition!==editionKey(input)||Object.hasOwn(input,'page')||!Number.isFinite(at)||
       input.editionAt!==new Date(at).toISOString()||at>Date.parse(input.publishedAt)+7*86400000||
       at<Date.parse(input.publishedAt)||at>now||now-at>13*3600000)return {reason:'source'};
  }else if(Object.hasOwn(input,'edition')||Object.hasOwn(input,'editionAt'))return {reason:'source'};
  const evidence=Object.hasOwn(input,'page');
  if(evidence&&!currentPage(input,input.page,checkedAt,now))return {reason:'page'};
  const result=screenSource(input,now,true,evidence);
  if(result.reason)return result;
  const a=result.article, ja=input.title;
  if(typeof ja!=='string'||sensitive(ja))return {reason:'target'};
  if(educationDesk(a)&&!deskTranslation(a.originalTitle,ja))return {reason:'meaning'};
  const layout=headlineShape(a);
  if(layout){
    const sections=targetParts(layout,ja);
    if(!sections)return {reason:'format'};
    for(const [i,source] of layout.parts.entries()){
      const reason=directReview(source,sections[i],undefined,!!journal(a));
      if(reason)return {reason};
      if(factIssue({...a,originalTitle:source,originalSummary:source},sections[i]))return {reason:'facts'};
    }
  }else{
    const reason=directReview(a.originalTitle,ja,evidence?checkedNumber(a,ja):undefined,!!journal(a));
    if(reason)return {reason};
  }
  if(factIssue(a,ja))return {reason:'facts'};
  return {article:{...a,title:ja,summary:ja,...worldLocation(a,{reviews:[]}),translationProvider:directProvider}};
}

export function projectNotice(input,now=Date.now()){
  const result=screenSource(input,now,false);
  if(result.reason)return result;
  const a=result.article,t=a.originalTitle;
  // Only complete parses, never a partial fact digest or free-form machine output.
  const title=publicNotice(t) ?? readHeadline(t) ?? factHeadline(a,now,{whole:true});
  if(!title || !/手話|ろう|難聴|聴覚障害|字幕|デフリンピック|Auslan/u.test(title))return {reason:'grammar'};
  const ja=polishJapaneseWithSource(t,title);
  if(sensitive(ja)||isWeakJapaneseTranslation(t,ja)||translationReviewReason(t,ja)||
     flags(t,ja).length||!role({original:t,translated:{text:ja}},'translated'))return {reason:'quality'};
  if(factIssue(a,ja))return {reason:'facts'};
  return {article:{...a,title:ja,summary:ja,
    ...worldLocation(a,{reviews:[]}),translationProvider:autoProvider}};
}

function eligible(candidates,{previous,ledger,published,now}){
  if(!Array.isArray(ledger?.entries)||!previous.length)throw Error('Missing publication history');
  const seen=new Set(previous.flatMap(a=>[a.id,a.originalTitle]));
  const events=eventIndex(previous);
  const blocked=new Set(ledger.entries.filter(e=>['held','archived','excluded'].includes(e.status))
    .flatMap(e=>[e.id,e.sourceFingerprint]));
  const {fresh}=planWorldQueue({state:{published,pending:[]},selected:candidates,previous,ledger,now});
  fresh.sort((a,b)=>Number(!!institution(b))-Number(!!institution(a)));
  return fresh.filter(a=>{
    if(seen.has(a.id)||seen.has(a.originalTitle)||published[storyKey(a)]||
       blocked.has(a.id)||blocked.has(sourceFingerprint(a))||heldPublicationReason(a,ledger))return false;
    if(events.add(a))return false;
    seen.add(a.id);seen.add(a.originalTitle);
    return true;
  }).slice(0,20);
}

// Compare one change at a time, only after validating the binding. These
// paths never plan requests, retries, or produce publishable projections.
function closeRank(r){
  const x=r.ranking;
  return r.match===false&&r.passed===false&&x?.match===false&&x.peer===false&&x.tie===false&&
    x.id===r.context?.id&&[2,3].includes(x.rank)&&Number.isInteger(x.count)&&x.count>=x.rank&&x.count<=600&&
    Number.isInteger(x.gap)&&x.gap>0&&x.gap<=10000;
}

function nearMeaning(audit,r){
  if(audit.reason!=='entailment'||audit.part!==null||
     !['both','addition-risk','omission-risk'].includes(audit.full))return false;
  // contextAudit has checked the vector, probabilities, contradictions,
  // privacy on BOTH sides and 60% for each individual aligned clause.
  const s=r.context.scores;
  return Math.min(s[8],s[10])>=5500&&Math.max(s[9],s[11])<=800;
}

function inspect(key,r,ctx,comparison){
  const a=r.article, now=ctx.now;
  if(r.hold!==false||ctx.reviewRequired.includes(key)||ctx.previous.some(p=>p.id===a.id||p.originalTitle===a.originalTitle))
    return {reason:'hold'};
  if(r.phase!=='review'||r.version!=='hy-mt3-q4-terms1'||storyKey(a)!==key||r.end!==true||
    ((r.match!==true||r.passed!==true)&&!(comparison==='rank'&&closeRank(r)))||
    !Array.isArray(r.warnings)||r.warnings.length||
    !Array.isArray(r.draft)||r.draft.length!==2||typeof r.draft[0]!=='string'||!r.draft[0].trim()||
    r.draft[0]!==r.draft[1]||r.fingerprint!==releaseHash([r.version,a,r.draft]))return {reason:'quality'};
  if(a.topic==='health'||a.topicLabel==='医療・補聴')return {reason:'medical'};
  const risk=sensitive([a.originalTitle,a.originalSummary,...r.draft].join(' '));
  if(risk)return {reason:risk};
  if(!(r.first*1000<=now && now-r.first*1000<14*DAY))return {reason:'expired'};
  if(a.originalTitle!==a.originalSummary || a.topicLabel!==topics[a.topic])return {reason:'scope'};
  if(ctx.alignmentRequired&&!r.context?.alignment)return {reason:'unchecked'};
  const audit=contextAudit(a.originalTitle,r.draft[0],r.context,a);
  if(audit.reason==='clinical'){
    const topics=audit.sides.map(s=>s.topic);
    if(topics.includes('medical-evidence'))return {reason:'clinical'};
    return {reason:topics.includes('uncertain')?'clinical-uncertain':'clinical-conflict'};
  }
  if(r.safetyLock&&!['entity','individual','unchecked'].includes(audit.reason))return {reason:'safety-lock'};
  if(audit.reason&&!(comparison==='meaning55'&&nearMeaning(audit,r)))return {reason:audit.reason};
  // A new alternative must pass without stacking exceptions.
  if(r.noticeOnly&&audit.sides.some(s=>s.support||s.topic==='verified-public-boundary'||s.topic==='verified-public-service'))return {reason:'review'};
  const ja=r.draft[0];
  let input=wire(a);
  if(journal(a)){
    // Evidence is replaced on every collection, including on partial failure.
    const at=Date.parse(ctx.directCheckedAt);
    const edition=editionKey(a);
    if(!Number.isFinite(at)||at>now||at<Date.parse(a.publishedAt)||now-at>13*3600000||
       !Array.isArray(ctx.editionKeys)||!ctx.editionKeys.includes(edition))return {reason:'source'};
    input.edition=edition;
    input.editionAt=ctx.directCheckedAt;
  }
  if(r.pageTime!==undefined){
    if(!r.page||!resolvedPress(a,r.pageTime,now))return {reason:'date'};
    input={...input,publishedAt:r.pageTime};
  }
  // Never certify a derived Japanese headline on the strength of a different draft.
  const notice=projectNotice(a,now);
  if(notice.article?.title===ja&&!r.page){
    if(r.noticeOnly){
      const z=r.ranking;
      if(!z||z.id!==r.context.id||z.match!==true||z.rank!==1||z.gap!==0||z.peer!==false||z.tie!==false||
         !Number.isInteger(z.count)||z.count<2||z.count>600)return {reason:'quality'};
    }
    return notice;
  }
  if(r.noticeOnly)return {reason:'notice-binding'};
  const direct=projectDirect({...input,title:ja,...(r.page?{page:r.page}:{})},now,ctx.checkedAt);
  if(direct.article)return direct;
  if(pageCandidate(a,now)&&['link','format','page','date'].includes(direct.reason)){
    const issue=directReview(a.originalTitle,ja,checkedNumber(a,ja))??(factIssue(a,ja)?'facts':null);
    return {reason:issue??'page'};
  }
  return direct;
}

// Only decisions cross the private subprocess boundary.
function evaluate(ctx,comparison){
  const reasons={}, candidates=[];
  for(const [key,r] of Object.entries(ctx.rows)){
    const {reason,article}=inspect(key,r,ctx,comparison);
    reasons[key]=reason??'ledger';
    if(article)candidates.push(article);
  }
  for(const a of eligible(candidates,ctx))reasons[storyKey(a)]=a.translationProvider===directProvider?'direct':'ready';
  return reasons;
}

export function decide(ctx){return evaluate(ctx,'');}

export function compareReview(ctx){
  const rank=evaluate(ctx,'rank'), meaning55=evaluate(ctx,'meaning55');
  return Object.fromEntries(Object.entries(ctx.rows).map(([k,r])=>[k,{
    rank:r.match===false&&!r.ranking&&rank[k]==='quality'?'unmeasured':rank[k],meaning55:meaning55[k]
  }]));
}

// Only the isolated publisher has the signing key. Bind the time window, slot,
// policy and exact public projection, never the private predictions.
const publicKey=`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEATBwaeSKUurvfmeoC1MZ6A5jVsYoxRrwD7RjPD8AY9zU=
-----END PUBLIC KEY-----`;
export function importNotices(batch,ctx,verificationKey=publicKey){
  const {checkedAt,now=Date.now()}=ctx;
  const time=Date.parse(batch.generatedAt);
  if(batch.version!==1||batch.checkedAt!==checkedAt||!(time>=Date.parse(checkedAt)&&time<=now+60000&&now-time<=1200000)
     ||!Array.isArray(batch.items)||batch.items.length>20||releaseHash(batch.items)!==batch.digest)
    throw Error('Invalid or stale World notice batch');
  if(batch.items.length){
    const message=releaseHash([handoffPolicy,checkedAt,batch.generatedAt,batch.digest]);
    if(batch.policy!==handoffPolicy || !/^[A-Za-z0-9+/]{85}[AQgw]==$/.test(batch.signature)||
       !verify(null,Buffer.from(message),verificationKey,Buffer.from(batch.signature,'base64')))
      throw Error('Missing World context approval');
  }
  const candidates=batch.items.map(item=>{
    const direct=Object.hasOwn(item,'title');
    const {article}=direct?projectDirect(item,now,checkedAt):projectNotice(item,now);
    if(!article)throw Error('Unverified World notice');
    const expected=direct?directWire(article):{...wire(article),noticeDigest:releaseHash([contextPolicy,article.originalTitle,article.title])};
    if(direct&&journal(article)){
      if(Date.parse(item.editionAt)>time)throw Error('Unverified World evidence time');
      expected.edition=editionKey(article);
      expected.editionAt=item.editionAt;
    }
    if(direct&&Object.hasOwn(item,'page'))expected.page=item.page;
    if(releaseHash(expected)!==releaseHash(item))throw Error('Unverified World notice');
    return article;
  });
  return eligible(candidates,{...ctx,now});
}
