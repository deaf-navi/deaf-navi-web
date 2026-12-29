import {decide,directSource,pageCandidate} from '../../src/lib/world-auto.mjs';
import {heldPublicationReason,sourceFingerprint} from '../../src/lib/publication-ledger.mjs';
import {textReason,publicHeadline} from '../../src/lib/world-direct.mjs';
import {contextAudit} from '../../src/lib/world-context.mjs';
import {releaseHash} from '../../src/lib/world-release.mjs';
import {retryPrefix} from './terms.mjs';

// Only after the normal checks of identity, both privacy predictions,
// translation quality, date and explicit holds. Never retry a safety signal.
export function noticeAlternatives(ctx){
  const rows={};
  for(const [k,r]of Object.entries(ctx.rows)){
    const n=r.noticeTrial;
    if(!n||r.noticeOnly||r.hold||r.safetyLock||r.offered||!r.allowTerms||!n.context)continue;
    // Do not spread alternate state over trusted identity, age or hold fields.
    const {draft,fingerprint,end,passed,match,warnings,ranking,context}=n;
    rows[k]={...r,draft,fingerprint,end,passed,match,warnings,ranking,context,noticeOnly:true};
  }
  if(!Object.keys(rows).length)return {};
  // The selected set is checked again together (including event collisions).
  return decide({...ctx,rows});
}

export function planReview(ctx,alternatives=noticeAlternatives(ctx)){
  const reasons=decide(ctx);
  for(const [key,r] of Object.entries(ctx.rows)){
    const a=r.article,why=reasons[key];
    if(!['entailment','role','meaning','clauses','facts','page','quality'].includes(why)||r.safetyLock)continue;
    if(why==='quality'&&!alternatives[key])continue;
    if(ctx.published[key]||heldPublicationReason(a,ctx.ledger)||
       ctx.ledger.entries.some(e=>['held','excluded','archived'].includes(e.status)&&
         (e.id===a.id||e.sourceFingerprint===sourceFingerprint(a)))){
      reasons[key]='hold';
      continue;
    }
    if(why==='page'||r.noticeOnly)continue;
    // A failed primary ranking is not approval of the alternative. Keep
    // primary safety checks even when the normal path stopped at quality.
    if(alternatives[key]==='ready'&&r.end===true&&r.allowTerms&&!r.offered&&!r.hold&&
       r.draft?.length===2&&r.draft[0]===r.draft[1]&&r.noticeTrial?.draft?.[0]!==r.draft[0]&&
       r.fingerprint===releaseHash([r.version,a,r.draft])&&Array.isArray(r.warnings)&&!r.warnings.length&&
       !textReason(r.draft[0])&&contextAudit(a.originalTitle,r.draft[0],r.context).sides?.every(
         s=>!s.entity&&!s.individual&&!s.clinical&&!s.support&&!s.topic)){
      reasons[key]='notice';
      continue;
    }
    if(why==='quality')continue;
    if(!r.allowTerms||r.termTrial||r.offered||textReason(a.originalTitle)||textReason(r.draft[0])||
       !publicHeadline(a.originalTitle)||!retryPrefix(a.originalTitle))continue;
    if(directSource(a,ctx.now).article||pageCandidate(a,ctx.now))reasons[key]='retry';
  }
  return reasons;
}
