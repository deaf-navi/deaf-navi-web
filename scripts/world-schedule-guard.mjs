import {readFile, appendFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {newsScheduleDecision} from './domestic-schedule-guard.mjs';

// A successful domestic slot and the matching cron share the same snapshot.
// The independent 09:20 translation preflight bypasses this step in the workflow.
export function worldScheduleDecision({event, receipt, generatedAt, now = new Date()}) {
  if (event === 'workflow_run') {
    const match = /^Domestic news (\d{4}-\d{2}-\d{2}T(?:06|12|18):10\+09:00)$/.exec(receipt);
    if (!match) throw new Error('Unexpected domestic slot receipt');
    return newsScheduleDecision({event, requestedSlot: match[1], generatedAt, now});
  }
  return newsScheduleDecision({event, generatedAt, now});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {checkedAt:generatedAt} = JSON.parse(await readFile('.state/world-collection.json', 'utf8'));
  const decision = worldScheduleDecision({event:process.env.GITHUB_EVENT_NAME,
    receipt:process.env.WORLD_DOMESTIC_RECEIPT, generatedAt});
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `generate=${decision.generate}\n`);
  console.log(JSON.stringify(decision));
}
