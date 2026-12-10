import {readFile, appendFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

export function latestNewsSlot(now) {
  const jst = new Date(now.getTime() + 9 * 3600000);
  const midnight = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate()) - 9 * 3600000;
  const slots = [6, 12, 18].map(hour => midnight + (hour * 60 + 10) * 60000);
  return new Date(slots.filter(time => time <= now.getTime()).at(-1) ?? slots[2] - 86400000);
}

export function newsScheduleDecision({event, requestedSlot = '', generatedAt, now = new Date()}) {
  if (event !== 'schedule' && !requestedSlot) return {generate: true, reason: 'ordinary-update'};
  const slot = latestNewsSlot(now);
  if (requestedSlot) {
    if (!/^\d{4}-\d{2}-\d{2}T(06|12|18):10\+09:00$/.test(requestedSlot)
      || !Number.isFinite(Date.parse(requestedSlot)) || Date.parse(requestedSlot) > now.getTime()) {
      throw new Error('Invalid scheduled news slot');
    }
    if (Date.parse(requestedSlot) !== slot.getTime()) return {generate: false, reason: 'superseded-slot'};
  }
  const generated = Date.parse(generatedAt);
  if (!Number.isFinite(generated) || generated > now.getTime() + 300000) throw new Error('Invalid current news generation time');
  const fresh = generated >= slot.getTime();
  return {generate: !fresh, reason: fresh ? 'slot-already-generated' : 'slot-due', slot: slot.toISOString()};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const snapshot = JSON.parse(await readFile('docs/articles.json', 'utf8'));
  const decision = newsScheduleDecision({event: process.env.GITHUB_EVENT_NAME,
    requestedSlot: process.env.NEWS_SCHEDULED_SLOT || '', generatedAt: snapshot.generatedAt});
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `generate=${decision.generate}\n`);
  console.log(JSON.stringify(decision));
}
