import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

test('no-op recovery gates cannot cancel an already running production deployment',async()=>{
 for(const name of ['deploy-xserver.yml','deploy-github-pages-compat.yml']){
  const workflow=await readFile(new URL('../.github/workflows/'+name,import.meta.url),'utf8');
  assert.match(workflow,/concurrency:[\s\S]*?cancel-in-progress: false/);
  assert.match(workflow,/^  queue: max$/m);
  assert.ok(workflow.includes("needs.recovery-publication.outputs.publish == 'true'"));
 }
});

test('deployment gate distinguishes an actual recovery publication from a successful no-op run',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'dn-event-publication-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const git=(...args)=>execFileSync('git',args,{cwd:dir,stdio:'pipe'});
 git('init');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-m','chore(events): recover 123456');
 const script=fileURLToPath(new URL('../scripts/event-recovery-publication.mjs',import.meta.url));
 for(const [id,expected] of [['123456','publish=true'],['12345','publish=false'],['999999','publish=false']]){
  const output=join(dir,id+'.txt');execFileSync(process.execPath,[script],{cwd:dir,env:{...process.env,GITHUB_OUTPUT:output,RECOVERY_RUN_ID:id}});
  assert.equal((await readFile(output,'utf8')).trim(),expected);
 }
 git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-m','chore(curate-world): scheduled 234567');
 for(const [id,expected] of [['234567','publish=true'],['123456','publish=false'],['23456','publish=false']]){
  const output=join(dir,'world'+id+'.txt');
  execFileSync(process.execPath,[script],{cwd:dir,env:{...process.env,GITHUB_OUTPUT:output,RECOVERY_WORKFLOW:'Curate & Build World',RECOVERY_RUN_ID:id}});
  assert.equal((await readFile(output,'utf8')).trim(),expected);
 }
 assert.throws(()=>execFileSync(process.execPath,[script],{cwd:dir,env:{...process.env,GITHUB_OUTPUT:join(dir,'invalid'),RECOVERY_RUN_ID:'123.*'},stdio:'pipe'}));
});

test('a domestic publish retry preserves concurrent event publications and restores news independently', async () => {
  const workflow = await readFile(new URL('../.github/workflows/curate.yml', import.meta.url), 'utf8');
  const base = workflow.indexOf('event_base=$(git rev-parse HEAD)');
  assert.ok(base >= 0 && base < workflow.indexOf('for attempt'));
  const retry = workflow.split('git reset --hard origin/main')[1].split('npm run build')[0];
  assert.match(retry, /cp "\$RUNNER_TEMP"\/news-review-candidates\.json \.state\/[\s\S]*if git diff --quiet "\$event_base" HEAD -- content\/events \.state\/events\.json \.state\/thumbnails-events\.json; then\s+cp "\$RUNNER_TEMP"\/events\.json "\$RUNNER_TEMP"\/thumbnails-events\.json \.state\//);
  assert.equal(retry.match(/"\$RUNNER_TEMP"\/events\.json/g)?.length, 1);
});
