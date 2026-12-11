import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {publicUrl} from '../src/lib/thumbnail-metadata.mjs';
import {evidenceHash,prepareReviewItem,validateReviewResult} from './curation-review-contract.mjs';
import {curationDocumentEvidence,prepareCurationReview} from './prepare-curation-review.mjs';
import {fetchThumbnailResource} from '../src/lib/thumbnail-fetch.mjs';

const read=async file=>JSON.parse(await readFile(file,'utf8'));
const current=(date,now,age)=>Date.parse(date)<=now&&now-Date.parse(date)<age;
function candidateFor(queue,review,now){
 if(!current(queue.generatedAt,now,36*3600000))throw Error('Refresh the domestic CI queue');
 const candidate=queue.candidates.find(c=>c.sourceUrl===review.sourceUrl&&c.articleHash===review.articleHash);
 if(!candidate||!/^https:\/\//.test(candidate.sourceUrl)||publicUrl(candidate.sourceUrl)!==candidate.sourceUrl
   ||!/^[a-f0-9]{64}$/.test(candidate.articleHash))throw Error('Candidate URL or article hash changed');
 return candidate;
}
// Only an operator-supplied review can create a private catalog entry. The helper never edits the catalog.
export async function reviewedNewsTarget(queue,review,{now=Date.now(),fetchResource}={}){
 const candidate=candidateFor(queue,review,now);
 if(review.officialVerified!==true||!Number.isFinite(Date.parse(review.sharingReviewedAt))||Date.parse(review.sharingReviewedAt)>now
   ||!/^[a-f0-9]{64}$/.test(review.approvedDocumentHash??'')||!Array.isArray(review.fragments)
   ||!review.fragments.length||review.fragments.some(s=>typeof s!=='string'||!s.trim()))throw Error('Exact official HTML and sharing review required');
 const target={kind:'news',recordId:'news-'+evidenceHash(candidate.sourceUrl+'\n'+candidate.articleHash).slice(0,32),
  sourceUrl:candidate.sourceUrl,articleHash:candidate.articleHash,title:review.title,sourceMode:'html',officialVerified:true,
  sharingReviewedAt:review.sharingReviewedAt,approvedDocumentHash:review.approvedDocumentHash,fragments:review.fragments};
 const prepared=await prepareCurationReview([target],{now,fetchResource});
 if(prepared.tasks.length!==1)throw Error(prepared.exceptions[0]?.reason??'Source verification failed');
 return {target,task:prepared.tasks[0]};
}

export async function draftNewsAssistance(queue,review,report,options={}){
 const now=options.now??Date.now(),{target,task}=await reviewedNewsTarget(queue,review,{...options,now});
 const item=prepareReviewItem(task);
 const entry=report.entries.find(e=>e.kind==='news'&&e.recordId===target.recordId&&e.sourceUrl===target.sourceUrl&&e.id===item.id);
 if(!entry||entry.deferred||entry.status!=='candidate'||entry.disposition!=='publication-review-required'
   ||entry.publicationApproved!==false||entry.decision?.relevance!=='yes'||!current(entry.machineCheckedAt,now,36*3600000)
   ||!['gpt-6.1-sol','gpt-5.6-terra'].includes(entry.model))throw Error('Fresh matched API evidence required');
 validateReviewResult([item],{items:[entry.decision]});
 return {id:target.sourceUrl,sourceUrl:target.sourceUrl,articleHash:target.articleHash,sourceTextHash:task.sourceTextHash,
  model:entry.model,relevance:entry.decision.relevance,contentType:entry.decision.contentType,evidence:entry.decision.evidence,
  approved:false,reviewedAt:null};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [mode,queuePath,reviewPath,reportPath]=process.argv.slice(2);
 if(!['inspect','target','draft'].includes(mode)||!queuePath||!reviewPath||mode==='draft'&&!reportPath)throw Error('Use inspect/target QUEUE REVIEW or draft QUEUE REVIEW SERVER_REPORT');
 const queue=await read(queuePath),review=await read(reviewPath);
 let value;
 if(mode==='inspect'){
  const candidate=candidateFor(queue,review,Date.now());
  const response=await fetchThumbnailResource(candidate.sourceUrl,{userAgent:'Codex-DeafNavi-Verification',maxBytes:800000,timeoutMs:15000,allowUrl:url=>url===candidate.sourceUrl});
  if(response.status!==200||!/text\/html|application\/xhtml\+xml/i.test(response.headers?.['content-type']??''))throw Error('Official HTML unavailable');
  value={sourceUrl:candidate.sourceUrl,articleHash:candidate.articleHash,documentHash:curationDocumentEvidence(response.text).documentHash};
 }else value=mode==='target'?(await reviewedNewsTarget(queue,review)).target:await draftNewsAssistance(queue,review,await read(reportPath));
 console.log(JSON.stringify(value,null,2));
}
