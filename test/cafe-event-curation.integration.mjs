import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {randomBytes} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=mkdtempSync(join(tmpdir(),'deafnavi-event-curation-'));
const env={...process.env,DEAFNAVI_DATA_DIR:dir,DEAFNAVI_LOCAL_TEST:'1'},password=randomBytes(18).toString('hex');
const run=(args,input)=>spawnSync('php',args,{cwd:root,env,input,encoding:'utf8'});
const hash=run(['test/directory-hash.php'],password);assert.equal(hash.status,0);
assert.equal(run(['server/cli.php','init'],JSON.stringify({username:'curationfixture',password_hash:hash.stdout})).status,0);
const phpPath=s=>s.replaceAll('\\','/');
const sql=code=>{const r=run(['-r',`require '${phpPath(join(root,'server/core.php'))}'; require '${phpPath(join(root,'server/cafe-event-registry.php'))}'; ${code}`]);assert.equal(r.status,0,r.stderr);return r.stdout;};
const snap=()=>sql(`$out=[];foreach(query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")->fetchAll() as $r)$out[$r['name']]=query('SELECT * FROM '.$r['name'].' ORDER BY 1')->fetchAll();echo json($out);`);
const day=sql('echo cafe_registry_today();'),backup=join(dir,'backups'),file=join(dir,'batch.json');mkdirSync(backup);
const record=JSON.parse(sql("echo json(expanded(record('knot')));"));
const fixture={...record,slug:'curation-event-a',name:'全国手話カフェ fixture',country_code:'JP',prefecture:'大阪府',city:'吹田市',publication:'public',status:'unknown',type:'limited',shop_type:'event',activity_date:'2099-10-18',confirmation_status:'confirmed',verification_level:'organizer',verification_sources:['https://example.org/event'],last_verified_at:day,first_found_at:day,schedule_verified_at:day,last_researched_at:day,attribute_sources:[],is_deaf_owned:null,has_deaf_staff:null,official_url:'https://example.org/event',address:'同じ会場',venue_name:'同じ会場',venue_address:'同じ会場',event_reported:false,internal_note:'PRIVATE_CURATION_SENTINEL'};
let manifest={version:1,batch:'fixture-first-curation',checked_on:day,series:[{id:'fixture-series',expected_revision:0,data:{title:'追跡する企画',organizer:'主催者',country_code:'JP',prefecture:'大阪府',city:'吹田市',series_kind:'oneoff',state:'watching',source_urls:['https://example.org/event'],next_check_on:day,annual_review_due_on:day}}],checks:[{series_id:'fixture-series',expected_revision:0,result:'updated',evidence_urls:['https://example.org/event'],next_check_on:day,next_event_on:'2099-10-18',annual_review:true,notes:'告知を確認。実施を証明するものではない。'}],upserts:[{id:'curation-event-a',series_id:'fixture-series',expected_revision:0,data:fixture}],links:[],discovery:{regions:['近畿'],prefectures:['大阪府'],queries:['手話カフェ 大阪府'],notes:'fixture'}};
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;};
const batch=(m,mode='--dry-run',plan)=>{writeFileSync(file,JSON.stringify(m));return run(['server/curate-cafe-events.php',mode,file,...(mode==='--apply'?[backup,plan]:[])]);};
const before=snap();let r=batch(manifest);assert.equal(r.status,0,r.stderr);const firstPlan=JSON.parse(r.stdout);
ok(firstPlan.summary.added===1,'first occurrence addition planned');ok(snap()===before,'dry run creates no tables or records');
r=batch(manifest,'--apply','bad-plan');ok(r.status!==0&&snap()===before,'unreviewed plan rejected without mutations');
r=batch(manifest,'--apply',firstPlan.plan_sha256);assert.equal(r.status,0,r.stderr);let applied=JSON.parse(r.stdout);
ok(applied.result==='CAFE_CURATION_APPLIED','reviewed batch applied');ok(readdirSync(backup).length===1,'consistent backup created');
const after=JSON.parse(snap()),previous=JSON.parse(before);
for(const table of ['users','settings','submissions','outbox'])ok(JSON.stringify(previous[table])===JSON.stringify(after[table]),'protected '+table);
for(const row of previous.records)ok(JSON.stringify(after.records.find(x=>x.id===row.id))===JSON.stringify(row),'unchanged record '+row.id);
ok(after.cafe_event_series[0].annual_reviewed_on===day&&after.cafe_event_series[0].annual_review_due_on>day,'annual review advances only after explicit verified review');
ok(after.cafe_event_occurrences[0].event_date==='2099-10-18','occurrence linked with date');
const stable=snap();r=batch(manifest,'--apply',firstPlan.plan_sha256);ok(r.status===0&&JSON.parse(r.stdout).result==='ALREADY_APPLIED'&&snap()===stable,'retry is idempotent');
manifest.checks[0].notes='tampered';r=batch(manifest);ok(r.status!==0&&snap()===stable,'batch contents cannot be changed on retry');
manifest={version:1,batch:'fixture-next-curation',checked_on:day,series:[],checks:[{series_id:'fixture-series',expected_revision:1,result:'updated',evidence_urls:['https://example.org/event'],next_check_on:day,next_event_on:'2099-11-18',notes:'次の開催告知'}],upserts:[{id:'curation-event-b',series_id:'fixture-series',expected_revision:0,data:{...fixture,slug:'curation-event-b',activity_date:'2099-11-18'}}],links:[],discovery:{}};
r=batch(manifest);assert.equal(r.status,0,r.stderr);let nextPlan=JSON.parse(r.stdout);
r=batch(manifest,'--apply',nextPlan.plan_sha256);assert.equal(r.status,0,r.stderr);
ok(JSON.parse(snap()).cafe_event_occurrences.length===2,'same source and venue may have a later dated occurrence');
ok(JSON.parse(sql("echo json(expanded(record('curation-event-a')));" )).activity_date==='2099-10-18','previous date and URL retained');
let bad=structuredClone(manifest);bad.batch='fixture-date-duplicate';bad.checks[0].expected_revision=2;bad.upserts[0].id='curation-event-c';bad.upserts[0].data.slug='curation-event-c';
const two=snap();r=batch(bad);ok(r.status!==0&&snap()===two,'same series date slot duplicate rejected');
bad=structuredClone(manifest);bad.batch='fixture-series-conflict';bad.upserts=[];r=batch(bad);ok(r.status!==0&&snap()===two,'concurrent series revision conflict rejected');
bad.checks[0].expected_revision=2;bad.batch='fixture-annual-unavailable';bad.checks[0].annual_review=true;bad.checks[0].result='unavailable';r=batch(bad);ok(r.status!==0&&snap()===two,'failed fetch cannot certify yearly inventory');
bad=structuredClone(manifest);bad.batch='fixture-hidden';bad.checks[0].expected_revision=2;bad.upserts[0]={id:'curation-event-a',series_id:'fixture-series',expected_revision:1,data:{publication:'private'}};r=batch(bad);ok(r.status!==0&&snap()===two,'curation cannot hide published records');
bad.upserts[0].data={slug:'changed-existing-url',last_verified_at:day};bad.batch='fixture-url-change';r=batch(bad);ok(r.status!==0&&snap()===two,'existing public URL immutable');
manifest={version:1,batch:'fixture-no-change',checked_on:day,checks:[{series_id:'fixture-series',expected_revision:2,result:'no_change',evidence_urls:['https://example.org/event'],next_check_on:day,next_event_on:'',notes:'次回告知未発表'}],discovery:{regions:['沖縄'],prefectures:['沖縄県'],queries:['手話カフェ 沖縄県']}};
r=batch(manifest);assert.equal(r.status,0,r.stderr);const noChangePlan=JSON.parse(r.stdout);
sql("query(\"UPDATE cafe_event_series SET revision=revision+1 WHERE id='fixture-series'\");");const concurrent=snap();r=batch(manifest,'--apply',noChangePlan.plan_sha256);ok(r.status!==0&&snap()===concurrent,'plan prevents overwrite after concurrent edit');
manifest.checks[0].expected_revision=3;r=batch(manifest);assert.equal(r.status,0,r.stderr);r=batch(manifest,'--apply',JSON.parse(r.stdout).plan_sha256);assert.equal(r.status,0,r.stderr);
const exportResult=run(['server/curate-cafe-events.php','--export']);assert.equal(exportResult.status,0,exportResult.stderr);
const exp=JSON.parse(exportResult.stdout);ok(exp.series[0].next_event_on===null,'absence of next announcement remains unknown');ok(exp.series[0].occurrences.length===2,'past listings remain in registry');ok(Object.keys(exp.coverage).length===47,'47-prefecture coverage including zero');ok(!exportResult.stdout.includes('PRIVATE_CURATION_SENTINEL')&&!exportResult.stdout.includes('password_hash'),'export excludes private record extensions and authentication');
sql(`query('INSERT INTO cafe_event_source_runs VALUES(?,?,?)',[cafe_registry_today(),json(['sources'=>0]),now()]);`);
r=run(['server/check-cafe-event-sources.php','--apply']);ok(r.status===0&&JSON.parse(r.stdout).result==='SOURCE_CHECK_ALREADY_DONE','source polling runs at most once per Japan day');
// A later unchanged poll must not erase a change that this series has not had
// successfully researched. Checking an inaccessible page does not clear it.
sql(`query("INSERT INTO cafe_event_series SELECT 'fixture-pending-series',title,organizer,country_code,prefecture,city,series_kind,state,source_urls,cadence,notes,listing_id,NULL,NULL,NULL,next_check_on,annual_reviewed_on,annual_review_due_on,1,created_at,updated_at FROM cafe_event_series WHERE id='fixture-series'");$yesterday=(new DateTimeImmutable(cafe_registry_today()))->modify('-1 day')->format('Y-m-d');query('INSERT INTO cafe_event_source_runs VALUES(?,?,?)',[$yesterday,json(['sources'=>1]),gmdate('c',time()-60)]);query('INSERT INTO cafe_event_source_checks VALUES(?,?,?,?,?)',[$yesterday,'https://example.org/event','changed',200,hash('sha256','changed')]);query('INSERT INTO cafe_event_source_checks VALUES(?,?,?,?,?)',[cafe_registry_today(),'https://example.org/event','unchanged',200,hash('sha256','changed')]);`);
let pending=JSON.parse(run(['server/curate-cafe-events.php','--export']).stdout).series.find(s=>s.id==='fixture-pending-series');
ok(pending.source_health[0].result==='unchanged'&&pending.source_health[0].needs_review,'unreviewed change survives a later unchanged poll');
let pendingBatch={version:1,batch:'fixture-pending-unavailable',checked_on:day,checks:[{series_id:'fixture-pending-series',expected_revision:1,result:'unavailable',evidence_urls:['https://example.org/event'],next_check_on:day,notes:'取得不可'}]};
r=batch(pendingBatch);assert.equal(r.status,0,r.stderr);r=batch(pendingBatch,'--apply',JSON.parse(r.stdout).plan_sha256);assert.equal(r.status,0,r.stderr);
ok(JSON.parse(run(['server/curate-cafe-events.php','--export']).stdout).series.find(s=>s.id==='fixture-pending-series').source_health[0].needs_review,'unsuccessful research does not clear pending changes');
pendingBatch.batch='fixture-pending-reviewed';pendingBatch.checks[0].expected_revision=2;pendingBatch.checks[0].result='no_change';pendingBatch.checks[0].notes='内容を確認';r=batch(pendingBatch);assert.equal(r.status,0,r.stderr);r=batch(pendingBatch,'--apply',JSON.parse(r.stdout).plan_sha256);assert.equal(r.status,0,r.stderr);
ok(!JSON.parse(run(['server/curate-cafe-events.php','--export']).stdout).series.find(s=>s.id==='fixture-pending-series').source_health[0].needs_review,'successful content research clears the pending change');
const fetchHelper=phpPath(join(root,'server/cafe-event-fetch.php'));
ok(sql(`require '${fetchHelper}';echo json([cafe_event_fetch_target('https://127.0.0.1/')===null,cafe_event_fetch_target('https://a.local/')===null,cafe_event_fetch_target('https://user:pass@example.org/')===null,cafe_event_fetch_target('http://example.org/')===null,cafe_event_fetch_target('https://example.org:8443/')===null,!cafe_event_public_ips(['127.0.0.1']),!cafe_event_public_ips(['169.254.169.254']),!cafe_event_public_ips(['100.100.100.200']),!cafe_event_public_ips(['8.8.8.8','10.1.1.1']),cafe_event_public_ips(['8.8.8.8'])]);`)==='[true,true,true,true,true,true,true,true,true,true]','source requests reject unsafe DNS targets and credentials');
ok(sql(`require '${fetchHelper}';echo cafe_event_redirect('https://example.org/news/page','/next');`)==='https://example.org/next','relative redirect resolution');
ok(sql(`require '${fetchHelper}';echo cafe_event_redirect('https://example.org/news/page','http://127.0.0.1/');`)==='','insecure redirect rejected');
ok(sql(`require '${fetchHelper}';$body='<main>'.str_repeat('Event information ',20).'</main>';echo json(cafe_event_fingerprint($body.'<script>1</script>','text/html')===cafe_event_fingerprint($body.'<script>2</script>','text/html'));`)==='true','dynamic scripts excluded from event-content fingerprints');
ok(sql(`require '${fetchHelper}';ini_set('pcre.backtrack_limit','1000000');$body='<nav>'.str_repeat('x',1200000).'</nav><main>'.str_repeat('Event information ',20).'</main>';echo json(cafe_event_fingerprint($body,'text/html')===null);`)==='true','large HTML requiring manual review does not abort the source check at the regular-expression limit');
ok(sql(`require '${fetchHelper}';$body='<meta charset="shift_jis"><main>'.str_repeat('手話カフェの開催情報 ',20).'</main>';echo json(cafe_event_fingerprint(iconv('UTF-8','CP932',$body),'text/html')===cafe_event_fingerprint($body,'text/html'));`)==='true','declared Japanese legacy encoding is normalized for source changes');
ok(JSON.parse(sql(`echo json(array_map(fn($d)=>cafe_registry_discovery_regions($d),['2026-10-05','2026-10-06','2026-10-07','2026-10-08','2026-10-09','2026-10-10','2026-10-11']));`)).flat().length===10,'weekly discovery rotation covers every domestic region');
// Distinct, non-overlapping programs at one venue require an explicit reviewed collision.
sql(`$p=expanded(record('curation-event-a'));$p['business_hours']='10:00〜12:00';save_record($p,'cafe','curation-event-a',$p['revision']);$r=record('curation-event-a');query('INSERT INTO cafe_event_source_reviews VALUES(?,?,?,?,?,?)',['curation-event-a',$r['revision'],'https://example.org/event','visual',null,gmdate('c',time()-30)]);`);
const morning=JSON.parse(sql("echo json(expanded(record('curation-event-a')));"));
const separate={version:1,batch:'fixture-distinct-session',checked_on:day,
 series:[{id:'fixture-other-series',expected_revision:0,data:{title:'別企画',country_code:'JP',prefecture:'大阪府',city:'吹田市',series_kind:'oneoff',state:'watching',source_urls:['https://example.org/event'],next_check_on:day,annual_review_due_on:day}}],
 checks:[{series_id:'fixture-other-series',expected_revision:0,result:'updated',evidence_urls:['https://example.org/event'],next_check_on:day}],
 upserts:[{id:'curation-event-afternoon',series_id:'fixture-other-series',expected_revision:0,data:{...fixture,slug:'curation-event-afternoon',name:'別企画の手話交流 fixture',business_hours:'13:00〜16:00'},distinct_from:[{record_id:'curation-event-a',expected_revision:morning.revision,evidence_url:'https://example.org/event',reason:'同じ公式募集欄で午前と午後の異なる企画・時刻を実確認。'}]}],
 source_reviews:[{record_id:'curation-event-afternoon',expected_revision:0,url:'https://example.org/event',mode:'visual',reviewed_at:new Date(Date.now()-20000).toISOString()}]};
const beforeSeparate=snap();
for(const [label,mutate] of [
 ['implicit',m=>delete m.upserts[0].distinct_from],
 ['wrong revision',m=>m.upserts[0].distinct_from[0].expected_revision++],
 ['same name',m=>m.upserts[0].data.name=fixture.name],
 ['overlap',m=>m.upserts[0].data.business_hours='11:00〜14:00'],
 ['unknown time',m=>m.upserts[0].data.business_hours='午後'],
 ['partial time',m=>m.upserts[0].data.business_hours='13:00〜16:00、延長あり'],
 ['overnight',m=>m.upserts[0].data.business_hours='23:00〜02:00'],
 ['invalid clock',m=>m.upserts[0].data.business_hours='25:00〜26:00'],
 ['wrong evidence',m=>m.upserts[0].distinct_from[0].evidence_url='https://example.org/unrelated'],
 ['no source review',m=>m.source_reviews=[]],
 ['stale new review',m=>m.source_reviews[0].reviewed_at='2020-01-01T00:00:00Z'],
 ['repeated declaration',m=>m.upserts[0].distinct_from.push({...m.upserts[0].distinct_from[0]})]
]){const m=structuredClone(separate);mutate(m);r=batch(m);ok(r.status!==0&&snap()===beforeSeparate,'distinct collision rejects '+label+' without changes');}
sql("query(\"UPDATE cafe_event_source_reviews SET record_revision=0 WHERE record_id='curation-event-a'\");");
const staleSeparate=snap();r=batch(separate);ok(r.status!==0&&snap()===staleSeparate,'stale existing source review cannot authorize a separate session');
sql(`query("UPDATE cafe_event_source_reviews SET record_revision=? WHERE record_id='curation-event-a'",[${morning.revision}]);`);
r=batch(separate);assert.equal(r.status,0,r.stderr);const separatePlan=JSON.parse(r.stdout);ok(snap()===beforeSeparate,'reviewed distinct-session dry run is read only');
r=batch(separate,'--apply',separatePlan.plan_sha256);assert.equal(r.status,0,r.stderr);
const afterSeparate=JSON.parse(snap()),beforeSeparateObject=JSON.parse(beforeSeparate);
ok(afterSeparate.records.length===beforeSeparateObject.records.length+1,'one reviewed afternoon event added');
for(const row of beforeSeparateObject.records)ok(JSON.stringify(afterSeparate.records.find(x=>x.id===row.id))===JSON.stringify(row),'distinct session preserves original '+row.id);
for(const table of ['users','settings','submissions','outbox'])ok(JSON.stringify(afterSeparate[table])===JSON.stringify(beforeSeparateObject[table]),'distinct session protects '+table);
const finalSeparate=snap();r=batch(separate,'--apply',separatePlan.plan_sha256);ok(r.status===0&&JSON.parse(r.stdout).result==='ALREADY_APPLIED'&&snap()===finalSeparate,'distinct session remains idempotent');
const recurringId='fixture-recurring-series';
const parentId='curation-recurring-parent';
const occurrenceId='curation-recurring-december';
const seriesData={title:'定期手話カフェ fixture',country_code:'JP',prefecture:'大阪府',city:'吹田市',
 series_kind:'recurring',state:'watching',source_urls:['https://example.net/recurring-cafe'],next_check_on:day,annual_review_due_on:day};
const recurringCheck={series_id:recurringId,expected_revision:0,result:'updated',evidence_urls:['https://example.net/recurring-cafe'],next_check_on:day};
const parentManifest={version:1,batch:'fixture-recurring-parent',checked_on:day,
 series:[{id:recurringId,expected_revision:0,data:seriesData}],checks:[recurringCheck],
 upserts:[{id:parentId,series_id:recurringId,expected_revision:0,data:{...fixture,slug:parentId,
  name:'定期手話カフェ fixture',instagram_url:'',official_url:'https://example.net/recurring-cafe',verification_sources:['https://example.net/recurring-cafe'],address:'定期手話交流の別会場',venue_name:'定期手話交流の別会場',venue_address:'定期手話交流の別会場',shop_type:'recurring_program',activity_date:'',status:'active_recurring'}}]};
r=batch(parentManifest);assert.equal(r.status,0,r.stderr);
r=batch(parentManifest,'--apply',JSON.parse(r.stdout).plan_sha256);assert.equal(r.status,0,r.stderr);
const parentBefore=sql("echo json(record('curation-recurring-parent'));");
const readRecurring=()=>JSON.parse(sql('echo json(cafe_registry_export());')).series.find(entry=>entry.id===recurringId);
const revision=readRecurring().revision;
const dated={version:1,batch:'fixture-recurring-dated',checked_on:day,
 checks:[{...recurringCheck,expected_revision:revision}],
 upserts:[{id:occurrenceId,series_id:recurringId,expected_revision:0,data:{...fixture,slug:occurrenceId,
  name:'定期手話カフェ fixture 12月',official_url:'https://example.net/recurring-cafe',verification_sources:['https://example.net/recurring-cafe'],activity_date:'2099-12-11'}}],
 source_reviews:[{record_id:occurrenceId,expected_revision:0,url:'https://example.net/recurring-cafe',mode:'visual',reviewed_at:new Date().toISOString()}]};
const beforeDated=snap();
r=batch({...dated,source_reviews:[]});
ok(r.status!==0&&snap()===beforeDated,'recurring dates require fresh evidence');
r=batch(dated);assert.equal(r.status,0,r.stderr);ok(snap()===beforeDated,'recurring occurrence dry run is read only');
r=batch(dated,'--apply',JSON.parse(r.stdout).plan_sha256);assert.equal(r.status,0,r.stderr);
ok(sql("echo json(record('curation-recurring-parent'));")===parentBefore,'the parent listing is unchanged');
const linked=readRecurring().occurrences.find(entry=>entry.record_id===occurrenceId);
assert.equal(linked?.series_id,recurringId);
assert.equal(linked?.event_date,'2099-12-11');
const duplicate=structuredClone(dated);
duplicate.batch='fixture-repeat-recurring-date';
duplicate.checks[0].expected_revision=readRecurring().revision;
duplicate.upserts[0].id='curation-recurring-duplicate';
duplicate.upserts[0].data={...duplicate.upserts[0].data,slug:'curation-recurring-duplicate',name:'別名',venue_name:'別会場'};
duplicate.source_reviews[0].record_id='curation-recurring-duplicate';
const afterDated=snap();
r=batch(duplicate);ok(r.status!==0&&snap()===afterDated,'recurring series and dated slot cannot be duplicated');
const noParent={...dated,batch:'fixture-recurring-without-listing',
 series:[{id:'fixture-no-parent',expected_revision:0,data:seriesData}],
 checks:[{...recurringCheck,series_id:'fixture-no-parent'}],
 upserts:[{...duplicate.upserts[0],series_id:'fixture-no-parent'}],source_reviews:duplicate.source_reviews};
r=batch(noParent);ok(r.status!==0&&snap()===afterDated,'unlinked recurring series cannot publish dates');
sql("query('UPDATE users SET must_change=0');");
const server=spawn('php',['-S','127.0.0.1:5232','-t','docs','server/local-router.php'],{cwd:root,env,stdio:['ignore','ignore','pipe']});let logs='';server.stderr.on('data',b=>logs+=b);let cookie='';
const request=async(path,data)=>{const r=await fetch('http://127.0.0.1:5232'+path,{method:data?'POST':'GET',redirect:'manual',headers:{cookie,...(data?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:data?new URLSearchParams(data):undefined});for(const c of r.headers.getSetCookie())if(c.startsWith('deafnavi_directory='))cookie=c.split(';')[0];return {status:r.status,text:await r.text()};};
try{
    for(let i=0;i<50;i++){try{await request('/');break;}catch{await new Promise(r=>setTimeout(r,100));}}
    r=await request('/admin/?view=cafe-events');ok(!r.text.includes('追跡する企画'),'anonymous visitor cannot read registry');
    let csrf=r.text.match(/name="csrf" value="([a-f0-9]+)"/)[1];ok((await request('/admin/',{action:'login',csrf,username:'curationfixture',password})).status===303,'fixture admin login');
    for(const review of ['','due','annual','changed','unavailable']){r=await request('/admin/?view=cafe-events&review='+review);ok(r.status===200&&r.text.includes('手話カフェイベントの追跡台帳'),'tracking view and filter '+review);}
    r=await request('/admin/?view=cafe-events&q=%3Cscript%3E');ok(r.status===200&&r.text.includes('&lt;script&gt;')&&!r.text.includes('<script>'),'admin search escaped');
    cookie='';r=await request('/connect/sign-cafe/events/?region='+encodeURIComponent('近畿')+'&prefecture='+encodeURIComponent('大阪府'));ok(r.status===200&&r.text.includes('curation-event-a')&&r.text.includes('curation-event-b'),'regional and prefecture filters');
    ok(r.text.includes('name="prefecture"')&&r.text.includes('沖縄県'),'visible prefecture selector');
    ok(!r.text.includes('PRIVATE_CURATION_SENTINEL')&&!r.text.includes('追跡する企画'),'public event page excludes tracking details');
    r=await request('/connect/sign-cafe/events/?region='+encodeURIComponent('沖縄'));ok(r.status===200&&r.text.includes('掲載がないことは'),'empty coverage is not equated with no events');
    ok(run(['server/cli.php','check']).status===0,'integrity and foreign keys after curation');
    ok(!/Fatal error|Warning:|Uncaught/.test(logs),'no PHP runtime warnings');
    console.log(`Cafe event curation integration: ${checks} checks passed`);
}finally{server.kill();}
