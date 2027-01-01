import {readFileSync} from 'node:fs';
import {compareReview} from '../../src/lib/world-auto.mjs';
import {planReview,noticeAlternatives} from './review.mjs';
import {factIssue} from '../../src/lib/world-fact-review.mjs';
import {contextAudit} from '../../src/lib/world-context.mjs';
const ctx=JSON.parse(readFileSync(0,'utf8'));
// Audit even explicitly held and safety-rejected drafts offline. A missing
// mismatch is never itself approval. Only private reason codes leave here.
const factChecks=Object.fromEntries(Object.entries(ctx.rows).map(([k,r])=>[k,
  typeof r.draft?.[0]==='string'&&r.draft[0]?factIssue(r.article,r.draft[0]):'missing']));
const audits=Object.fromEntries(Object.entries(ctx.rows).map(([k,r])=>[k,
  contextAudit(r.article.originalTitle,r.draft?.[0],r.context,r.article)]));
const alternatives=noticeAlternatives(ctx);
const result=planReview(ctx,alternatives);
let comparisons={};
try{comparisons=compareReview(ctx);}catch{/* A failed experiment cannot change live decisions. */}
process.stdout.write(JSON.stringify({...result,factChecks,audits,comparisons,alternatives}));
