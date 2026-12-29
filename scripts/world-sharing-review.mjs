import {createHash,randomUUID} from 'node:crypto';
import {publicTextFingerprint, accountReviewFingerprint} from './complimentary-text-client.mjs';
import {createOfficialCheck} from './world-official-feed.mjs';
import {worldPublicFacts} from './world-public-facts.mjs';

// A review authorizes one outgoing fact record in this process. It cannot
// change the organization allowance, approve raw text, or affect other jobs.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ttl = 10 * 60_000;
const maxReceipts = 1200;
function decision(item,lease,now,official) {
  // Keep the private rule translator independent of sharing restrictions.
  let host;
  try { host=new URL(item.world?.sourceUrl).hostname.replace(/^www\./,''); }
  catch { return {reason:'source'}; }
  if (['theguardian.com','thestar.com.my','peopo.org'].includes(host)) return {reason:'source'};
  const parsed=worldPublicFacts(item,now);
  const verified=parsed.claim&&official.verify(item,parsed.claim,now);
  const facts=parsed.claim?verified?.facts:parsed.facts;
  if (!facts) return {reason:parsed.reason,unconfirmed:!!parsed.claim};
  const record={id:item.id,title:facts,summary:facts};
  const output=publicTextFingerprint(record);
  const input=digest([item.original_title,item.original_summary,item.topic,item.world]);
  if (!lease || lease.version!==2) return {reason:'account'};
  const identity=digest([input,output,verified?.evidence,lease.utcDay,lease.checkedAt,accountReviewFingerprint(lease.accountReview)]);
  return {identity,record,input,output,confirmed:!!parsed.claim};
}

export function createWorldSharingReview({request=fetch}={}) {
  const official=createOfficialCheck(request);
  async function prepare(items,now=Date.now()){
    const claims=[];
    for(const item of items){
      try{publicTextFingerprint(item);}catch{continue;}
      const {claim}=worldPublicFacts(item,now);
      if(claim)claims.push(claim);
    }
    await official.prepare(claims,now);
  }
  const receipts=new Map();
  function screen(items,lease,{now=Date.now(),issue=true,factsOnly=false}={}) {
    for (const [key,value] of receipts) if (value.expires<=now) receipts.delete(key);
    const approved=new Set(lease?.approvedTextHashes??[]);
    const approvedIds=[], tickets=[], officialReview={matched:0,unconfirmed:0};
    const counts={checked:items.length,manual:0,automatic:0,sensitive:0,source:0,review:0,account:0};
    for (const item of items) {
      let key;
      try { key=publicTextFingerprint(item); } catch { counts.sensitive++;continue; }
      if (!factsOnly && approved.has(key)) {
        approvedIds.push(item.id);
        counts.manual++;
        continue;
      }
      const result=decision(item,lease,now,official);
      if(result.unconfirmed)officialReview.unconfirmed++;
      if (result.reason) { counts[result.reason]++;continue; }
      if (typeof item.id!=='string' || !/^\d{1,4}$/.test(item.id) || (issue && receipts.size>=maxReceipts)) {counts.review++;continue;}
      if (issue) {
        const ticket=randomUUID();
        receipts.set(ticket,{identity:result.identity,expires:Math.min(now+ttl,Date.parse(lease.expiresAt))});
        tickets.push({id:item.id,ticket});
      }
      approvedIds.push(item.id);
      counts.automatic++;
      if(result.confirmed)officialReview.matched++;
    }
    return {approvedIds,tickets,counts,officialReview};
  }

  // Called inside the existing budget lock after validating the active day's
  // account and unresolved requests. Reconstruct, never trust caller-provided facts.
  function consume(items,lease,now) {
    const accepted=new Map();
    for (const item of items) {
      if (!Object.hasOwn(item,'worldTicket')) continue;
      const proof=receipts.get(item.worldTicket);
      receipts.delete(item.worldTicket);
      if (!proof || proof.expires<=now || !/^\d{1,4}$/.test(item.id) || typeof item.id!=='string') return null;
      const result=decision(item,lease,now,official);
      if (proof.identity!==result.identity) return null;
      accepted.set(item.id,result);
    }
    return accepted;
  }
  return {prepare,screen,consume};
}
