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

import {worldScheduleDecision} from '../scripts/world-schedule-guard.mjs';

test('World: the domestic receipt and delayed morning schedule share one slot', () => {
 const now = new Date('2026-12-18T00:13:00Z');
 const receipt = 'Domestic news 2026-12-18T06:10+09:00';
 for(const event of ['workflow_run','schedule']){
  assert.equal(worldScheduleDecision({event,receipt,now,generatedAt:'2026-12-17T09:41:20.997Z'}).generate,true);
  assert.equal(worldScheduleDecision({event,receipt,now,generatedAt:'2026-12-17T21:11:20Z'}).generate,false);
  assert.throws(()=>worldScheduleDecision({event,receipt,now,generatedAt:null}));
 }
 assert.equal(worldScheduleDecision({event:'workflow_run',receipt,now:new Date('2026-12-18T03:10Z'),generatedAt:'2026-12-17T09:41:20Z'}).generate,false);
 for(const invalid of ['', 'Domestic news 2026-12-18T12:10+09:00',receipt+' more']){
  assert.throws(()=>worldScheduleDecision({event:'workflow_run',receipt:invalid,now}));
 }
 for(const event of ['push','workflow_dispatch']){
  assert.equal(worldScheduleDecision({event,now,generatedAt:now.toISOString()}).generate,true);
 }
});
test('World: only successful local main receipts wake collection, approval and publication gates stay separate',async()=>{
 const text=await readFile(new URL('../.github/workflows/curate-world.yml',import.meta.url),'utf8');
 for(const rule of ["conclusion == 'success'", "event == 'workflow_dispatch'", "head_repository.full_name == github.repository",
    "head_branch == 'main'", "path == '.github/workflows/curate.yml'", "github.event.schedule != '20 0,4,10,22 * * *'", "github.event.schedule == '20 0,4,10,22 * * *'",
    "ref: ${{ github.event_name == 'workflow_dispatch' && github.ref || 'refs/heads/main' }}",
    "chore(curate-world): scheduled $GITHUB_RUN_ID"]) assert.ok(text.includes(rule),rule);
 assert.equal(text.split("steps.slot.outputs.generate != 'false' && steps.morning.outputs.proceed != 'false'").length,4);
 assert.equal(text.split('git commit -m "$title"').length,3);
 assert.equal(text.split('cron:').length,3);
 for (const hour of ['06','12','18']) assert.ok(text.includes(`endsWith(github.event.workflow_run.display_title, 'T${hour}:10+09:00')`));
});

test('World midday and evening run once in either wake-up order, even if cron arrives late',()=>{
  for(const hour of ['12','18']){
    const slot = `2026-12-18T${hour}:10+09:00`;
    const receipt = 'Domestic news '+slot;
    const now = new Date(Date.parse(slot)+5*60000);
    for(const event of ['schedule','workflow_run']){
      assert.equal(worldScheduleDecision({event,receipt,now,generatedAt:new Date(Date.parse(slot)-1).toISOString()}).reason,'slot-due');
      assert.equal(worldScheduleDecision({event,receipt,now,generatedAt:slot}).reason,'slot-already-generated');
    }
    const later = new Date(Date.parse(slot)+12*3600000);
    assert.equal(worldScheduleDecision({event:'workflow_run',receipt,now:later,generatedAt:slot}).reason,'superseded-slot');
  }
  assert.throws(()=>worldScheduleDecision({event:'workflow_run',receipt:'Domestic news 2026-12-18T09:20+09:00'}));
});
