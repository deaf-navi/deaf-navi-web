import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {prepareCurationReview} from './prepare-curation-review.mjs';
import {reviewCurationTasks} from './curation-review.mjs';
import {evidenceHash,prepareReviewItem} from './curation-review-contract.mjs';
import {curationHorizonEnd} from './curation-horizon.mjs';

const issue=(target,reason)=>({kind:target.kind,recordId:target.recordId,sourceUrl:target.sourceUrl,
  status:'exception',reasons:[reason],...(target.sourceChange?{sourceChange:target.sourceChange}:{}),publicationApproved:false,reviewedAt:null});
const urlKey=value=>{try{const u=new URL(value);u.hash='';return u.href;}catch{return null;}};

// Candidate extraction has no publication baseline. A valid extraction is a draft,
// never a match against an invented baseline or permission to publish.
export function candidateDisposition(entry,{now=Date.now(),eventKind}={}){
  if(!entry.decision)return {...entry,disposition:'needs-review'};
  const {decision}=entry;
  const reasons=entry.reasons.filter(x=>x!=='differs-from-current');
  const facts=Object.fromEntries(decision.facts.filter(x=>x.field!=='communication').map(x=>[x.field,x.value]));
  const today=new Date(now+9*3600000).toISOString().slice(0,10);
  const end=curationHorizonEnd({kind:entry.kind,eventKind,now});
  let disposition='needs-review';
  if(decision.relevance==='no')disposition='not-relevant-proposed';
  else if(decision.relevance==='yes'&&entry.kind==='news'&&!reasons.length)disposition='publication-review-required';
  else if(decision.relevance==='yes'&&!reasons.length){
    disposition=(facts.endDate??facts.startDate)<today||facts.startDate>end?'outside-horizon':'publication-review-required';
  }
  return {...entry,status:'candidate',reasons,disposition,publicationApproved:false,reviewedAt:null};
}

export function matchesPublishedCandidate(target,record){
 const binding=target.publishedIdentity;
 if(!binding||!record||record.publication!=='public'||record.kind!==target.kind||record.recordId!==target.recordId
  ||urlKey(record.sourceUrl)!==urlKey(target.sourceUrl))return false;
 try{
  if(binding.inputId!==prepareReviewItem({...target,text:target.fragments?.join(' ')}).id)return false;
  return ['startDate','endDate','venue','time'].every(key=>(binding[key]??null)===(record.occurrence?.[key]??record.baseline?.[key]??null))
   &&typeof binding.startDate==='string'&&typeof binding.venue==='string'&&binding.venue.trim().length>0;
 }catch{return false;}
}
export async function runDiscoveryReview({stateDir,catalog,knownUrls=[],publishedRecords=[],now=Date.now(),prepare=prepareCurationReview,
  generate,canSubmit=()=>false,approvalSignature='none',stopAfterError=false,resume=false,deadline,sourceCache=new Map(),clock=()=>performance.now()}={}){
  const targets=catalog.discoveryTargets??[];
  if(!Array.isArray(targets))throw new Error('Invalid discovery review catalog');
  const seen=new Set(),known=new Set(knownUrls.map(urlKey).filter(Boolean));
  const path=join(stateDir,'discovery-review.json');let previous;
  try{previous=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const old=new Map((previous?.entries??[]).map(x=>[x.kind+':'+x.recordId,x]));
  const valid=[],entries=[],waitingInputs=new Map();
  for(const target of targets){
    const id=target.kind+':'+target.recordId;
    if(seen.has(id)||!target.recordId)throw new Error('Duplicate candidate review identity');seen.add(id);
    const published=publishedRecords.find(r=>r.kind===target.kind&&r.recordId===target.recordId);
    if(target.kind==='news'&&known.has(urlKey(target.sourceUrl))||matchesPublishedCandidate(target,published)){
      entries.push({...issue(target,'already-published-identity'),status:'already-published',disposition:'published',publicationId:target.recordId});continue;
    }
    if(published){entries.push(issue(target,'published-identity-review-required'));continue;}
    if(!['news','event','cafe'].includes(target.kind)||target.officialVerified!==true||target.sourceMode!=='html'
      ||!Number.isFinite(Date.parse(target.sharingReviewedAt))||Date.parse(target.sharingReviewedAt)>now
      ||!/^[a-f0-9]{64}$/.test(target.approvedDocumentHash??'')){
      entries.push(issue(target,'review-catalog-required'));continue;
    }
    const input=prepareReviewItem({...target,text:target.fragments?.join(' ')});
    const prior=old.get(id);
    if(prior?.id===input.id&&!prior.decision&&prior.reasons?.length===1&&prior.reasons[0]==='sharing-approval-required'){
      waitingInputs.set(id,input);
    }
    valid.push({...target,baseline:{}});
  }
  // Least recently checked first, then interleave domains. Never let one source
  // consume the entire review window indefinitely.
  valid.sort((a,b)=>(Date.parse(old.get(a.kind+':'+a.recordId)?.machineCheckedAt)||0)-(Date.parse(old.get(b.kind+':'+b.recordId)?.machineCheckedAt)||0)||a.recordId.localeCompare(b.recordId));
  const groups=new Map();for(const t of valid){const d=new URL(t.sourceUrl).hostname;if(!groups.has(d))groups.set(d,[]);groups.get(d).push(t);}
  const ordered=[];while([...groups.values()].some(x=>x.length))for(const g of groups.values())if(g.length)ordered.push(g.shift());
  const day=new Date(now+9*3600000).toISOString().slice(0,10);
  const signature=evidenceHash(JSON.stringify({version:4,targets,known:[...known].sort(),publishedRecords,approvalSignature}));
  const sameRun=previous?.day===day&&previous.signature===signature&&Date.parse(previous.generatedAt)<=now
    &&now-Date.parse(previous.generatedAt)<48*3600000;
  // Continue only unsent work. Unknown outcomes and genuine API errors remain stopped.
  const continuation=sameRun&&!stopAfterError&&previous.submittedThisRun!==null&&previous.deferred?.length>0
    &&previous.deferred.every(x=>['research-time-limit','batch-limit'].includes(x.reason));
  if(sameRun&&!stopAfterError&&!continuation)return {...previous,reusedRun:true,
    submittedThisRun:previous.submittedThisRun===null?null:0,eventCafeApiRequests:previous.eventCafeApiRequests===null?null:0,newOrChanged:[]};
  const key=t=>t.kind+':'+t.recordId;
  const pending=new Set(continuation?previous.deferred.map(key):[]);
  const candidates=continuation?ordered.filter(t=>pending.has(key(t))||!old.has(key(t))):ordered;
  const carried=continuation?ordered.filter(t=>!pending.has(key(t))&&old.has(key(t))).map(t=>old.get(key(t))):[];
  // Prioritize newly approved exact inputs without crowding out the rest.
  if(!stopAfterError&&waitingInputs.size){
    const ranks=new Map([...waitingInputs].map(([id,input])=>[id,canSubmit(input)?0:1]));
    candidates.sort((a,b)=>(ranks.get(key(a))??2)-(ranks.get(key(b))??2));
  }
  const selected=candidates.slice();
  const end=deadline??clock()+180_000;
  let deferredReason=null;
  let submitted=0,cached=0,failed=stopAfterError;
  let eventCafeApiRequests=0;
  const measureGenerate=async(items,options)=>{
    const includesEvent=items.some(item=>['event','cafe'].includes(JSON.parse(item.summary).kind));
    try{
      const result=await generate(items,options);
      if(includesEvent&&eventCafeApiRequests!==null){
        eventCafeApiRequests=Number.isSafeInteger(result.apiRequests)&&result.apiRequests>=0?eventCafeApiRequests+result.apiRequests:null;
      }
      return result;
    }catch(error){
      if(includesEvent&&error?.submissionState!=='not-sent')eventCafeApiRequests=null;
      throw error;
    }
  };
  const budgetWait=[];
  async function review(tasks,batch){
    if(failed){entries.push(...tasks.map(x=>issue(x,'batch-stopped-after-api-error')));return;}
    try{
      const r=await reviewCurationTasks(tasks,{stateDir,now,generate:measureGenerate,canSubmit,runMode:'routine'});
      submitted+=r.submitted;cached+=r.cached;
      for(const e of r.entries)entries.push(candidateDisposition(e,{now,eventKind:batch.find(x=>key(x)===key(e))?.eventKind}));
    }catch(error){
      if(error?.submissionState==='not-sent'&&['daily-token-budget','verified-free-headroom'].includes(error.deferReason)){
        // No HTTP request occurred. A smaller reservation can still fit, and
        // a cached item in the same batch must not be marked budget-blocked.
        if(tasks.length>1){
          const mid=Math.ceil(tasks.length/2);
          await review(tasks.slice(0,mid),batch);
          await review(tasks.slice(mid),batch);
        }else{
          budgetWait.push({kind:tasks[0].kind,recordId:tasks[0].recordId,reason:error.deferReason});
          entries.push(issue(tasks[0],error.deferReason));
        }
        return;
      }
      failed=true;submitted=null;entries.push(...tasks.map(x=>issue(x,'api-or-cache-unavailable')));
    }
  }
  for(let offset=0;offset<selected.length;offset+=4){
    if(!failed&&clock()>=end){deferredReason='research-time-limit';selected.length=offset;break;}
    const batch=selected.slice(offset,offset+4);
    if(failed){entries.push(...batch.map(x=>issue(x,'batch-stopped-after-api-error')));continue;}
    const prepared=await prepare(batch,{now,sourceCache});
    entries.push(...prepared.exceptions.map(x=>issue(x,x.reason)));
    if(prepared.tasks.length)await review(prepared.tasks,batch);
    if(budgetWait.length){deferredReason=budgetWait[0].reason;selected.length=offset+batch.length;break;}
  }
  const stamp=new Date(now).toISOString(),newOrChanged=[];
  for(const e of entries){const prior=old.get(e.kind+':'+e.recordId);
    e.fingerprint=evidenceHash(JSON.stringify([e.status,e.disposition,e.reasons,e.decision??null,e.sourceUrl]));
    if(prior?.fingerprint!==e.fingerprint)newOrChanged.push(e.kind+':'+e.recordId);
    e.firstSeenAt=prior?.firstSeenAt??stamp;e.changedAt=prior?.fingerprint===e.fingerprint?prior.changedAt:stamp;
    e.machineCheckedAt=stamp;
  }
  entries.push(...carried);
  const deferred=candidates.slice(selected.length).map(x=>({kind:x.kind,recordId:x.recordId,reason:deferredReason}));
  // Keep deferred history instead of falsely marking it resolved or re-sending it.
  for(const d of deferred){const prior=old.get(d.kind+':'+d.recordId);if(prior)entries.push({...prior,deferred:true});}
  const result={version:1,day,signature,reviewLimit:null,deferredReason,budgetWait,carried:carried.length,generatedAt:stamp,reusedRun:false,selected:selected.length,cached,submittedThisRun:submitted,
    entries,deferred,newOrChanged,eventCafeApiRequests,
    publicationApproved:false,reviewedAt:null};
  // Combine only segments of this service invocation, never the totals of a previous run.
  if(resume&&continuation){
    result.selected+=previous.selected;
    result.cached+=previous.cached;
    result.carried=previous.carried??0;
    if(submitted!==null)result.submittedThisRun+=previous.submittedThisRun;
    result.eventCafeApiRequests=previous.eventCafeApiRequests===null||eventCafeApiRequests===null?null:
      previous.eventCafeApiRequests+eventCafeApiRequests;
    result.newOrChanged=[...new Set([...previous.newOrChanged,...newOrChanged])];
  }
  const tmp=path+'.tmp-'+randomUUID();await writeFile(tmp,JSON.stringify(result,null,2)+'\n',{mode:0o600});await rename(tmp,path);
  return result;
}
