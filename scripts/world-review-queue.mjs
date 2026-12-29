// Local operator utility. Does not authorize or send any text.
// Review the exact originals in inspect output and select individual keys.
import { readFile } from 'node:fs/promises';
import { publicTextFingerprint } from './complimentary-text-client.mjs';
import { planWorldQueue, storyKey } from '../src/lib/world-queue.mjs';
import { readPublicationLedger } from '../src/lib/publication-ledger.mjs';
import { isTranslatedArticle } from '../src/lib/world-pending.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = async p => JSON.parse(await readFile(new URL('../' + p, import.meta.url), 'utf8'));
const state = await read('.state/world-translation.json');
const previous = (await read('docs/articles-world.json')).articles;
const ledger = await readPublicationLedger(root, 'world');
const {pending, counts} = planWorldQueue({state, previous, ledger});
const queue = [];
let excluded = 0;
for (const {article} of pending) {
  if (isTranslatedArticle(article) || state.reviewRequired?.includes(storyKey(article))) continue;
  const item = { id: storyKey(article), topic: article.topicLabel,
    original_title: article.originalTitle, original_summary: article.originalSummary };
  try {
    const fingerprint = publicTextFingerprint(item);
    queue.push({ ...item, fingerprint, publishedAt: article.publishedAt, source: article.sourceName, url: article.id });
  } catch { excluded++; }
}
queue.sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
const action = process.argv[2] ?? 'status';
if (action === 'prepare') {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const selected = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (selected.publicDataReviewed !== true || !Array.isArray(selected.keys) || !selected.keys.length
      || new Set(selected.keys).size !== selected.keys.length) throw new Error('Individual reviewed keys required');
  const reviewedPublicItems = selected.keys.map(key => {
    const row = queue.find(item => item.id === key);
    if (!row) throw new Error('Unknown or changed text selection');
    const { id, topic, original_title, original_summary } = row;
    return { id, topic, original_title, original_summary };
  });
  console.log(JSON.stringify({mode:'approve-text',publicDataReviewed:true,reviewedPublicItems}));
} else if (action === 'priorities') {
  // Operator triage only. No original text in the result, no approval
  // fingerprints, allowance changes, tickets or requests.
  const { publicReviewGroups }=await import('../src/lib/world-review-priority.mjs');
  const groups=publicReviewGroups(pending.filter(e=>!state.reviewRequired?.includes(storyKey(e.article)))
    .map(e=>e.article).filter(a=>!isTranslatedArticle(a)));
  console.log(JSON.stringify({groups}));
} else if (action === 'inspect') {
  if (process.env.CI) throw new Error('Do not print source texts in CI');
  console.log(JSON.stringify(queue));
} else if (action === 'status') {
  console.log(JSON.stringify({pending:pending.length, reviewable:queue.length, sharingRestricted:excluded, reconciliationRequired:state.reviewRequired?.length ?? 0, retired:counts}));
} else throw new Error('Use status, priorities, inspect or prepare');
