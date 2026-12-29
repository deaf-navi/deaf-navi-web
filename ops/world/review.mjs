import {decide,directSource,pageCandidate} from '../../src/lib/world-auto.mjs';
import {heldPublicationReason,sourceFingerprint} from '../../src/lib/publication-ledger.mjs';
import {textReason,publicHeadline} from '../../src/lib/world-direct.mjs';
import {retryPrefix} from './terms.mjs';

// Only after the normal checks of identity, both privacy predictions,
// translation quality, date and explicit holds. Never retry a safety signal.
export function planReview(ctx){
  const reasons=decide(ctx);
  for(const [key,r] of Object.entries(ctx.rows)){
    const a=r.article,why=reasons[key];
    if(!['entailment','role','meaning','clauses','facts','page'].includes(why)||r.safetyLock)continue;
    if(ctx.published[key]||heldPublicationReason(a,ctx.ledger)||
       ctx.ledger.entries.some(e=>['held','excluded','archived'].includes(e.status)&&
         (e.id===a.id||e.sourceFingerprint===sourceFingerprint(a)))){
      reasons[key]='hold';
      continue;
    }
    if(why==='page')continue;
    if(!r.allowTerms||r.termTrial||r.offered||textReason(a.originalTitle)||textReason(r.draft[0])||
       !publicHeadline(a.originalTitle)||!retryPrefix(a.originalTitle))continue;
    if(directSource(a,ctx.now).article||pageCandidate(a,ctx.now))reasons[key]='retry';
  }
  return reasons;
}
