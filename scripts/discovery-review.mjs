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
  generate,canSubmit=()=>false,approvalSignature='none',stopAfterError=false,reviewLimit=8,clock=()=>performance.now()}={}){
  if(!Number.isSafeInteger(reviewLimit)||reviewLimit<8||reviewLimit>80)throw Error('Invalid review limit');
  const LIMIT=reviewLimit;
  const targets=catalog.discoveryTargets??[];
  if(!Array.isArray(targets)||targets.length>200)throw new Error('Invalid discovery review catalog');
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
  // consume the entire bounded review queue indefinitely.
  valid.sort((a,b)=>(Date.parse(old.get(a.kind+':'+a.recordId)?.machineCheckedAt)||0)-(Date.parse(old.get(b.kind+':'+b.recordId)?.machineCheckedAt)||0)||a.recordId.localeCompare(b.recordId));
  const groups=new Map();for(const t of valid){const d=new URL(t.sourceUrl).hostname;if(!groups.has(d))groups.set(d,[]);groups.get(d).push(t);}
  const ordered=[];while([...groups.values()].some(x=>x.length))for(const g of groups.values())if(g.length)ordered.push(g.shift());
  const day=new Date(now+9*3600000).toISOString().slice(0,10);
  const signature=evidenceHash(JSON.stringify({version:4,targets,known:[...known].sort(),publishedRecords,approvalSignature}));
  if(!stopAfterError&&previous?.day===day&&previous.signature===signature&&LIMIT<=(previous.reviewLimit??8)&&Date.parse(previous.generatedAt)<=now
    &&now-Date.parse(previous.generatedAt)<48*3600000)return {...previous,reusedRun:true,submittedThisRun:0,eventCafeApiRequests:0,newOrChanged:[]};
  // Give one slot to an exact input that previously stopped before submission.
  // Some approvals only enter the allowance after the official HTML is rechecked in prepare().
  if(!stopAfterError&&waitingInputs.size){
    const waiting=ordered.filter(t=>waitingInputs.has(t.kind+':'+t.recordId));
    const resume=waiting.find(t=>canSubmit(waitingInputs.get(t.kind+':'+t.recordId)))??waiting[0];
    const index=ordered.indexOf(resume);
    if(index>=LIMIT){
      const domain=new URL(resume.sourceUrl).hostname;
      const sameDomain=ordered.slice(0,LIMIT).findLastIndex(t=>new URL(t.sourceUrl).hostname===domain);
      const slot=sameDomain<0?LIMIT-1:sameDomain;
      [ordered[slot],ordered[index]]=[ordered[index],ordered[slot]];
    }
  }
  const selected=ordered.slice(0,LIMIT);
  const end=clock()+180_000;
  let deferredReason=null;
  let submitted=0,cached=0,failed=stopAfterError;const sourceCache=new Map();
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
  for(let offset=0;offset<selected.length;offset+=4){
    if(!failed&&offset>=8&&clock()>=end){deferredReason='research-time-limit';selected.length=offset;break;}
    const batch=selected.slice(offset,offset+4);
    if(failed){entries.push(...batch.map(x=>issue(x,'batch-stopped-after-api-error')));continue;}
    const prepared=await prepare(batch,{now,sourceCache});
    entries.push(...prepared.exceptions.map(x=>issue(x,x.reason)));
    if(!prepared.tasks.length)continue;
    try{
      const r=await reviewCurationTasks(prepared.tasks,{stateDir,now,generate:measureGenerate,canSubmit,runMode:'routine'});
      submitted+=r.submitted;cached+=r.cached;
      for(const e of r.entries)entries.push(candidateDisposition(e,{now,eventKind:batch.find(x=>x.kind===e.kind&&x.recordId===e.recordId)?.eventKind}));
    }catch(error){
      if(error?.submissionState==='not-sent'&&['daily-token-budget','verified-free-headroom'].includes(error.deferReason)){
        deferredReason=error.deferReason;
        entries.push(...prepared.tasks.map(x=>issue(x,deferredReason)));
        selected.length=offset+batch.length;
        break;
      }
      failed=true;submitted=null;entries.push(...prepared.tasks.map(x=>issue(x,'api-or-cache-unavailable')));}
  }
  const stamp=new Date(now).toISOString(),newOrChanged=[];
  for(const e of entries){const prior=old.get(e.kind+':'+e.recordId);
    e.fingerprint=evidenceHash(JSON.stringify([e.status,e.disposition,e.reasons,e.decision??null,e.sourceUrl]));
    if(prior?.fingerprint!==e.fingerprint)newOrChanged.push(e.kind+':'+e.recordId);
    e.firstSeenAt=prior?.firstSeenAt??stamp;e.changedAt=prior?.fingerprint===e.fingerprint?prior.changedAt:stamp;
    e.machineCheckedAt=stamp;
  }
  const deferred=ordered.slice(selected.length).map(x=>({kind:x.kind,recordId:x.recordId,reason:deferredReason??'batch-limit'}));
  // Keep deferred history instead of falsely marking it resolved or re-sending it.
  for(const d of deferred){const prior=old.get(d.kind+':'+d.recordId);if(prior)entries.push({...prior,deferred:true});}
  const result={version:1,day,signature,reviewLimit,deferredReason,generatedAt:stamp,reusedRun:false,selected:selected.length,cached,submittedThisRun:submitted,
    entries,deferred,newOrChanged,eventCafeApiRequests,
    publicationApproved:false,reviewedAt:null};
  const tmp=path+'.tmp-'+randomUUID();await writeFile(tmp,JSON.stringify(result,null,2)+'\n',{mode:0o600});await rename(tmp,path);
  return result;
}
