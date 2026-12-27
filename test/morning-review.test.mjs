import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm} from 'node:fs/promises';
import {runSourceDiscovery} from '../scripts/source-discovery.mjs';
import {join,dirname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {markMorningStart,syncMorningStart,previousMorning,selectMorning,morningStatus,recordOutcome} from '../scripts/morning-review.mjs';

const now = Date.parse('2026-12-11T01:00Z'), day = 86400000;
const report = (reviewQueue,time=now) => ({reviewQueue,day:new Date(time+9*3600000).toISOString().slice(0,10),generatedAt:new Date(time).toISOString()});
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(),'dn-morning-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'morning-review'));
  return dir;
}
const write = (dir,file,value) => writeFile(join(dir,file),JSON.stringify(value));
const old = Array.from({length:53},(_,i)=>({id:'old-'+String(i).padStart(2,'0'),url:'https://example.org/'+i,firstSeenAt:'2026-10-20T00:00Z'}));
const fresh = Array.from({length:9},(_,i)=>({id:'new-'+i,url:'https://example.org/new'+i,firstSeenAt:'2026-12-11T00:00Z'}));
test('a pre-09:00 JST discovery reused by the timer can fill today’s slots without refetching',async t=>{
  const dir=await fixture(t), early=Date.parse('2026-12-10T23:30Z');
  await write(dir,'morning-review/cohort.json',{items:[]});
  let calls=0;
  const args={stateDir:dir,sources:[{id:'salon',url:'https://example.org/',watchPage:true,discoveryGroup:'cafe'}],
    fetchResource:async()=>{calls++;return {status:200,headers:{'content-type':'text/html'},
      text:'<p>手話カフェ交流会のご案内</p><a href="/news/101">手話カフェ交流会のご案内</a>'};}};
  await runSourceDiscovery({...args,now:early});
  const check=async time=>morningStatus({dir,now:time,research:{state:'observed'},workItems:[],candidateUrls:[],
    discovery:JSON.parse(await readFile(join(dir,'curation-discovery.json'),'utf8'))});
  assert.equal((await check(early)).state,'awaiting-current-report');
  assert.equal((await runSourceDiscovery({...args,now})).reused,true);
  const plan=await check(now);
  assert.equal(plan.state,'allocated');
  assert.ok(plan.slots.some(x=>x.sourceId==='salon'));
  assert.equal(calls,1);
});
test('same-scan event and cafe announcements keep source order, not the hash order of their URLs',async t=>{
  const dir=await fixture(t);
  await write(dir,'morning-review/cohort.json',{items:[]});
  const sources=[{id:'cafe',url:'https://example.org/',discoveryGroup:'cafe'},
    {id:'news',url:'https://example.com/'}];
  const html=['1月の手話サロンのご案内','11月の手話サロンのご案内','6月の手話サロンのご案内']
    .map((title,i)=>`<a href="/news/${i}">${title}</a>`).join('');
  await runSourceDiscovery({stateDir:dir,now,sources,fetchResource:async()=>({
    status:200,headers:{'content-type':'text/html'},text:html})});
  const discovery=JSON.parse(await readFile(join(dir,'curation-discovery.json'),'utf8'));
  const plan=await morningStatus({dir,now,discovery,research:{state:'observed'},workItems:[],candidateUrls:[]});
  assert.equal(plan.slots.length,6);
  for(const source of sources){
    const links=plan.slots.filter(x=>x.sourceId===source.id).map(x=>x.url);
    assert.deepEqual(links,[0,1,2].map(i=>source.url+'news/'+i));
  }
});
test('mix sources, surface changed registered pages, retain old dates and freeze the daily plan',async t=>{
  const dir=await fixture(t);
  await write(dir,'morning-review/cohort.json',{items:old});
  const page={...old[0],id:'rolling',sourceId:'salon',reason:'rolling-source-body-review-required',
    discoveryGroup:'cafe',documentHash:'newBody',changedAt:'2026-12-11T00:15Z'};
  const queue=[...fresh.map(x=>({...x,sourceId:'busy'})),{...fresh[0],id:'art',url:'https://art.example/',sourceId:'arts'},page];
  const args={dir,now,research:{state:'observed'},workItems:[],candidateUrls:[page.url,fresh[0].url],discovery:report(queue)};
  for (const stamp of [now-day,now+60000]) {
    const before=await morningStatus({...args,discovery:report(fresh,stamp)});
    assert.equal(before.state,'awaiting-current-report');
    assert.deepEqual(before.slots,[]);
  }
  const {slots}=await morningStatus(args);
  assert.equal(slots.length,62);
  assert.deepEqual(slots.slice(0,3).map(x=>x.sourceId),['busy','salon','arts']);
  assert.equal(slots[1].revision,'newBody');
  assert.equal(slots[1].firstSeenAt,old[0].firstSeenAt);
  assert.equal(slots[1].slot,'current');
  assert.equal(new Set(slots.map(x=>x.url)).size,62);
  assert.deepEqual(slots.slice(6,8).map(x=>x.id),['old-01','old-02']);
  assert.ok(!slots.some(x=>x.url===fresh[0].url));
  assert.deepEqual((await morningStatus({...args,discovery:{reviewQueue:[]}})).slots,JSON.parse(JSON.stringify(slots)));
});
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
  const args={dir,now,research:{state:'observed'},workItems:[],candidateUrls:[],discovery:report([...fresh,...old].reverse())};
  const status=await morningStatus(args);
  const reserved=status.slots.filter(x=>x.slot==='aged');
  assert.equal(status.slots.length,62);assert.deepEqual(reserved.map(x=>x.id),old.map(x=>x.id));
  for(const x of reserved.slice(0,2)) {
    const data={id:x.id,url:x.url,disposition:'past',reason:'Previous edition only',evidenceUrl:x.url,checkedAt:new Date(now).toISOString()};
    assert.deepEqual(await recordOutcome(dir,data,now),await recordOutcome(dir,data,now));
    await assert.rejects(recordOutcome(dir,{...data,reason:'different receipt'},now),/conflicting/);
  }
  await assert.rejects(recordOutcome(dir,{id:'absent',url:old[2].url},now),/outside/);
  const changed=await morningStatus({...args,discovery:{reviewQueue:[]}});
  assert.equal(changed.cohortRemaining,51);
  assert.deepEqual(changed.slots.map(x=>x.id),status.slots.map(x=>x.id));
  assert.equal(changed.slots.filter(x=>x.outcome).length,2);
  const tomorrow=await morningStatus({...args,now:now+day,discovery:report(args.discovery.reviewQueue,now+day)});
  assert.deepEqual(tomorrow.slots.filter(x=>x.slot==='aged').map(x=>x.id),old.slice(2).map(x=>x.id));
  const work=new Map([[old[0].id,{category:'waiting-source',nextCheckAt:new Date(now+day).toISOString()}]]);
  assert.deepEqual(selectMorning({queue:[],cohort:old,receipts:[],work,now}).map(x=>x.id),old.slice(1).map(x=>x.id));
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

test('legacy reservations and evidence survive repeated same-day additions beyond 80 slots',async t=>{
  const dir=await fixture(t);
  await write(dir,'morning-review/cohort.json',{items:old});
  const queue=Array.from({length:90},(_,i)=>({...fresh[0],id:'new-'+i,url:'https://example.org/new'+i}));
  const day='2026-12-11';
  await write(dir,'morning-review/plan-'+day+'.json',{day,limit:8,slots:queue.slice(0,8)});
  await write(dir,'morning-review/extra-'+day+'.json',{day,limit:80,slots:queue.slice(8,80)});
  const args={dir,now,discovery:report(queue),research:{state:'observed'},workItems:[],candidateUrls:[]};
  const save=x=>recordOutcome(dir,{id:x.id,url:x.url,checkedAt:new Date(now).toISOString(),reason:'prior year',disposition:'past',evidenceUrl:x.url},now);
  await save(queue[79]);
  const next=await morningStatus(args);
  assert.equal(next.slots.length,143);
  assert.equal(next.reviewLimit,null);
  assert.equal(next.pendingCount,142);
  assert.equal(next.slots[79].outcome,'past');
  assert.equal(next.slots.filter(x=>x.slot==='aged').length,53);
  await save(next.slots[142]);
  args.discovery=report([...queue,{...fresh[0],id:'late',url:'https://example.org/late'}]);
  const results=await Promise.all([morningStatus(args),morningStatus(args)]);
  for(const r of results){
    assert.equal(r.slots.length,144);
    assert.equal(new Set(r.slots.map(x=>x.url)).size,144);
    assert.equal(r.slots[142].outcome,'past');
    assert.equal(r.slots[143].id,'late');
  }
});
