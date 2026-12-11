import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {markMorningStart,syncMorningStart,previousMorning,selectMorning,morningStatus,recordOutcome} from '../scripts/morning-review.mjs';

const now = Date.parse('2026-12-11T01:00Z'), day = 86400000;
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(),'dn-morning-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'morning-review'));
  return dir;
}
const write = (dir,file,value) => writeFile(join(dir,file),JSON.stringify(value));
const old = Array.from({length:53},(_,i)=>({id:'old-'+String(i).padStart(2,'0'),url:'https://example.org/'+i,firstSeenAt:'2026-10-20T00:00Z'}));
const fresh = Array.from({length:9},(_,i)=>({id:'new-'+i,url:'https://example.org/new'+i,firstSeenAt:'2026-12-11T00:00Z'}));
test('operator CLI responds through the active release symlink',async t=>{
  const dir=await fixture(t), active=join(dir,'active');
  const scripts=dirname(fileURLToPath(new URL('../scripts/morning-review.mjs',import.meta.url)));
  await symlink(scripts,active,process.platform==='win32'?'junction':'dir');
  const out=execFileSync(process.execPath,[join(active,'morning-review.mjs'),'previous'],{
    env:{...process.env,DEAFNAVI_AI_STATE_DIR:dir},encoding:'utf8'});
  assert.equal(JSON.parse(out).state,'unknown');
});
test('14-day cutoff, same-day allocation, receipts and first-pass progression',async t=>{
  const dir=await fixture(t);
  await write(dir,'morning-review/cohort.json',{items:old});
  const args={dir,now,research:{state:'observed'},workItems:[],candidateUrls:[],discovery:{reviewQueue:[...fresh,...old].reverse()}};
  const status=await morningStatus(args);
  const reserved=status.slots.filter(x=>x.slot==='aged');
  assert.equal(status.slots.length,8);assert.deepEqual(reserved.map(x=>x.id),['old-00','old-01']);
  for(const x of reserved) {
    const data={id:x.id,url:x.url,disposition:'past',reason:'Previous edition only',evidenceUrl:x.url,checkedAt:new Date(now).toISOString()};
    assert.deepEqual(await recordOutcome(dir,data,now),await recordOutcome(dir,data,now));
    await assert.rejects(recordOutcome(dir,{...data,reason:'different receipt'},now),/conflicting/);
  }
  await assert.rejects(recordOutcome(dir,{id:old[2].id,url:old[2].url},now),/outside/);
  const changed=await morningStatus({...args,discovery:{reviewQueue:[]}});
  assert.equal(changed.cohortRemaining,51);
  assert.deepEqual(changed.slots.map(x=>x.id),status.slots.map(x=>x.id));
  assert.equal(changed.slots.filter(x=>x.outcome).length,2);
  const tomorrow=await morningStatus({...args,now:now+day});
  assert.deepEqual(tomorrow.slots.filter(x=>x.slot==='aged').map(x=>x.id),['old-02','old-03']);
  const work=new Map([[old[0].id,{category:'waiting-source',nextCheckAt:new Date(now+day).toISOString()}]]);
  assert.deepEqual(selectMorning({queue:[],cohort:old,receipts:[],work,now}).map(x=>x.id),['old-01','old-02']);
  const border={id:'border',url:'https://example.org/at',firstSeenAt:new Date(now-14*day).toISOString()};
  assert.equal(selectMorning({queue:[border],cohort:[],receipts:[],work,now})[0].slot,'aged');
  assert.equal(selectMorning({queue:[border],cohort:[],receipts:[],work,now:now-1})[0].slot,'current');
});
test('missing run, interrupted run, terminal partial coverage and corrupt evidence remain distinct',async t=>{
  const dir=await fixture(t);
  assert.equal((await previousMorning(dir,now)).state,'unknown');
  await write(dir,'morning-review/enabled.json',{enabledAt:'2026-12-09T02:00Z'});
  assert.equal((await previousMorning(dir,now)).state,'not-started');
  await assert.rejects(syncMorningStart(dir,{day:'2026-12-09',startedAt:new Date(now-2*day).toISOString()},now));
  await syncMorningStart(dir,{day:'2026-12-10',startedAt:new Date(now-day).toISOString()},now);
  const started=await Promise.all([markMorningStart(dir,now-day),markMorningStart(dir,now-day+100)]);
  assert.deepEqual(started[0],started[1]);
  assert.equal((await previousMorning(dir,now)).state,'started-without-completion');
  await write(dir,'operator-review-2026-12-10.json',{dailyCuration20261210:{day:'2026-12-10',status:'partial',checkedAt:'2026-12-10T01:30Z'}});
  assert.equal((await previousMorning(dir,now)).state,'completed');
  assert.equal((await previousMorning(dir,now)).coverage,'partial');
  await writeFile(join(dir,'operator-review-2026-12-10.json'),'{');
  assert.equal((await previousMorning(dir,now)).state,'unknown');
});
