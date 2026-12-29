import {createHash} from 'node:crypto';
import {heldPublicationReason} from './publication-ledger.mjs';
import {isTranslatedArticle} from './world-pending.mjs';
import {isHardNoiseWorldText} from './world-relevance.mjs';
import {articleDate} from '../../scripts/world-source-dates.mjs';
import {horizons,storyKey} from './world-queue.mjs';
import {eventIndex} from './world-events.mjs';
export const releaseHash = a=>createHash('sha256').update(JSON.stringify(a)).digest('hex');
export const provider='Hy-MT3 1.8B local';
export function validateRelease({article:a,approval},ledger,now=Date.now()) {
  const reject=()=>{throw Error('World release requires exact editorial and privacy approval')};
  if(!a || !approval || approval.digest!==releaseHash(a)||approval.publicOnly!==true||
     approval.sourceVerified!==true||approval.translationVerified!==true||a.translationProvider!==provider)reject();
  const date=Date.parse(a.publishedAt),review=Date.parse(approval.reviewedAt);
  if(!Number.isFinite(date)||!Number.isFinite(review)||review<date||review>now+300000||
     !Object.hasOwn(horizons,a.sourceMode)||review-date>86400000*horizons[a.sourceMode])reject();
  if(!ledger?.entries||heldPublicationReason(a,ledger)||articleDate(a)==='conflict'||a.topic==='health'||
     !isTranslatedArticle(a)||isHardNoiseWorldText(a.originalTitle+' '+a.originalSummary))reject();
  for(const k of ['originalTitle','originalSummary','title','summary','sourceName','region','topic']){
    if(typeof a[k]!=='string'||!a[k].trim()||/[<>\u0000-\u001f@]|(?:\d[- ]?){9}/u.test(a[k]))reject();
  }
  for(const field of ['id','sourceUrl']){
    const url=new URL(a[field]);
    if(url.protocol!=='https:'||url.username||url.password)reject();
  }
  return a;
}

export function newlyReviewed(entries,previous,ledger,published={},now=Date.now()){
  const seen=new Set(previous.flatMap(a=>[a.id,a.originalTitle]));
  const events=eventIndex(previous);
  const fresh=[];
  for(const item of entries) {
    if(!item.article || releaseHash(item.article)!==item.approval?.digest)throw Error('World release binding mismatch');
    if(published[storyKey(item.article)]||seen.has(item.article.id)||seen.has(item.article.originalTitle))continue;
    if(now-Date.parse(item.approval.reviewedAt)>48*3600000)continue;
    const article=validateRelease(item,ledger,now);
    if(events.add(article))continue;
    fresh.push(article);
    seen.add(article.id);seen.add(article.originalTitle);
  }
  return fresh;
}
