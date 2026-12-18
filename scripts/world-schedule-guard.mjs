import {readFile, appendFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {latestNewsSlot, newsScheduleDecision} from './domestic-schedule-guard.mjs';

// Only the 06:10 JST collection shares a wake-up with domestic news.
// The 09:20 translation check must still run even with a fresh news snapshot.
export function worldScheduleDecision({event, receipt, generatedAt, now = new Date()}) {
  const morning = latestNewsSlot(now).getUTCHours() === 21;
  if (event === 'workflow_run') {
    const match = /^Domestic news (\d{4}-\d{2}-\d{2}T06:10\+09:00)$/.exec(receipt);
    if (!match) throw new Error('Unexpected domestic slot receipt');
    return newsScheduleDecision({event, requestedSlot: match[1], generatedAt, now});
  }
  if (event === 'schedule' && morning) return newsScheduleDecision({event, generatedAt, now});
  return {generate:true, reason:'ordinary-update'};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {generatedAt} = JSON.parse(await readFile('docs/articles-world.json', 'utf8'));
  const decision = worldScheduleDecision({event:process.env.GITHUB_EVENT_NAME,
    receipt:process.env.WORLD_DOMESTIC_RECEIPT, generatedAt});
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `generate=${decision.generate}\n`);
  console.log(JSON.stringify(decision));
}
