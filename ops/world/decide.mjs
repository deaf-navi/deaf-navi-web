import {readFileSync} from 'node:fs';
import {planReview} from './review.mjs';
import {factIssue} from '../../src/lib/world-fact-review.mjs';
import {contextAudit} from '../../src/lib/world-context.mjs';
const ctx=JSON.parse(readFileSync(0,'utf8'));
// Audit even explicitly held and safety-rejected drafts offline. A missing
// mismatch is never itself approval. Only private reason codes leave here.
const factChecks=Object.fromEntries(Object.entries(ctx.rows).map(([k,r])=>[k,
  typeof r.draft?.[0]==='string'&&r.draft[0]?factIssue(r.article,r.draft[0]):'missing']));
const audits=Object.fromEntries(Object.entries(ctx.rows).map(([k,r])=>[k,
  contextAudit(r.article.originalTitle,r.draft?.[0],r.context)]));
process.stdout.write(JSON.stringify({...planReview(ctx),factChecks,audits}));
