import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {latestNewsSlot, newsScheduleDecision} from '../scripts/domestic-schedule-guard.mjs';

const now = new Date('2026-12-11T03:15:00Z');
test('missing scheduled run is eligible at each JST slot', () => {
  for (const time of ['2026-12-10T21:10:00Z', '2026-12-11T03:10:00Z', '2026-12-11T09:10:00Z']) {
    assert.equal(latestNewsSlot(new Date(time)).getTime(), Date.parse(time));
    assert.equal(newsScheduleDecision({event:'schedule', generatedAt:'2026-12-10T09:12:00Z', now:new Date(time)}).generate, true);
  }
});
test('late GitHub fallback and duplicate server dispatch do not recollect', () => {
  for (const input of [{event:'schedule'}, {event:'workflow_dispatch',requestedSlot:'2026-12-11T12:10+09:00'}]) {
    assert.equal(newsScheduleDecision({...input, now, generatedAt:'2026-12-11T03:12:00Z'}).generate, false);
  }
});
test('manual and source-change updates remain available', () => {
  for (const event of ['push','workflow_dispatch']) assert.equal(newsScheduleDecision({event,now,generatedAt:now.toISOString()}).generate,true);
});
test('old slot is skipped; invalid or future slot is rejected', () => {
  assert.equal(newsScheduleDecision({event:'workflow_dispatch',requestedSlot:'2026-12-11T06:10+09:00', now,generatedAt:now.toISOString()}).reason,'superseded-slot');
  for (const requestedSlot of ['2026-12-11T18:10+09:00','2026-12-11T12:11+09:00','garbage']) {
    assert.throws(()=>newsScheduleDecision({event:'workflow_dispatch',requestedSlot,now,generatedAt:now.toISOString()}));
  }
});
test('invalid snapshot cannot be treated as already updated', () => {
  assert.throws(()=>newsScheduleDecision({event:'schedule',now,generatedAt:'bad'}));
});
test('workflow reads latest main inside existing publisher lock and gates generation and commit', async () => {
  const text=await readFile(new URL('../.github/workflows/curate.yml',import.meta.url),'utf8');
  assert.match(text,/group: deaf-navi-domestic-publisher\s+cancel-in-progress: false/);
  assert.match(text,/ref: main/);
  const steps=text.split(/^\s*- name: /m);
  for(const title of ['Generate domestic news and app API','Commit & push','Link the committed news review queue']){
    const step=steps.find(part=>part.split(/\r?\n/,1)[0]===title);
    assert.ok(step,title);
    assert.match(step,/^\s*if: steps.schedule.outputs.generate == 'true'\s*$/m,title);
  }
  assert.match(text,/cron: '10 3,9,21 \* \* \*'/);
});
