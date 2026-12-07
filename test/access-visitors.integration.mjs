import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import vm from 'node:vm';

const root=resolve(import.meta.dirname,'..'), dir=mkdtempSync(join(tmpdir(),'dn-visitors-'));
const env={...process.env,DEAFNAVI_LOCAL_TEST:'1',DEAFNAVI_VISITOR_DIR:dir,DEAFNAVI_DATA_DIR:dir};
const run=code=>spawnSync('php',['-r',`require 'server/access-visitors.php';${code}`],{cwd:root,env,encoding:'utf8'});
assert.equal(run('access_visitor_init();').status,0);
let checks=0; const ok=(value,label)=>{assert.ok(value,label);checks++;};
const ua='Mozilla/5.0 TestBrowser';
const fixture=run(`$at=new DateTimeImmutable('2026-09-08T00:00:00+09:00');
    for($i=0;$i<20;$i++) access_record_visit('/','192.0.2.1','${ua}',$at);
    access_record_visit('/guide.html','192.0.2.1','${ua}',$at);
    access_record_visit('/','192.0.2.2','${ua}',$at);
    access_record_visit('/','192.0.2.1','${ua} Other',$at);
    access_record_visit('/','192.0.2.1','${ua}',$at->modify('-1 second'));
    echo json_encode(access_visitor_db()->query('SELECT * FROM visits')->fetchAll());`);
assert.equal(fixture.status,0,fixture.stderr);
const rows=JSON.parse(fixture.stdout);
ok(rows.length===5,'daily per-page dedup and different connections');
ok(new Set(rows.map(r=>r.visitor)).size===4,'no cross-day identifier');
ok(rows.every(r=>/^[0-9a-f]{64}$/.test(r.visitor)),'HMAC only');
const report=JSON.parse(run(`echo json_encode(access_unique_report(['from'=>'2026-09-07','to'=>'2026-09-08','q'=>'']));`).stdout);
ok(report.days['2026-09-08']===3 && report.total===4,'same visitor across pages counted once per day');
const contentReport=JSON.parse(run(`echo json_encode(access_unique_report(['from'=>'2026-09-07','to'=>'2026-09-08','q'=>'','content'=>'guide']));`).stdout);
ok(contentReport.total===1 && contentReport.contents.guide===1 && contentReport.contents.web===4,'content UU counts deduplicate per day and filter the total');
ok(!readFileSync(join(dir,'visitors.sqlite')).includes(Buffer.from('192.0.2.')) && !readFileSync(join(dir,'visitors.sqlite')).includes(Buffer.from(ua)),'raw IP and UA absent from DB');
for(const [agent,marker,expected] of [[ua,'','human'],['Googlebot','','bot'],['GPTBot','','ai'],['curl/8','','automation'],[ua,'codex','ai'],['','','unknown']])
    ok(run(`echo access_client(${JSON.stringify(agent)},${JSON.stringify(marker)});`).stdout===expected,'class '+expected);
// Concurrent retries resolve through the unique database key.
await Promise.all(Array.from({length:8},()=>new Promise((resolve,reject)=>{
    const p=spawn('php',['-r',`require 'server/access-visitors.php';access_record_visit('/guide.html','192.0.2.3','${ua}',new DateTimeImmutable('2026-09-08'));`],{cwd:root,env,stdio:'ignore'});
    p.on('exit',code=>code===0?resolve():reject(new Error('parallel insert '+code)));
})));
ok(run("echo access_visitor_db()->query('SELECT COUNT(*) FROM visits')->fetchColumn();").stdout==='6','concurrent requests dedup');
const excluded=run(`access_exclude_visitor('192.0.2.1','${ua}','ai',new DateTimeImmutable('2026-09-08'));
    access_record_visit('/later/','192.0.2.1','${ua}',new DateTimeImmutable('2026-09-08'));
    echo json_encode(access_unique_report(['from'=>'2026-09-07','to'=>'2026-09-08','q'=>'']));`);
ok(JSON.parse(excluded.stdout).days['2026-09-08']===3 && JSON.parse(excluded.stdout).days['2026-09-07']===1,'later Codex recognition excludes only that day and inferred connection');
ok(run("echo access_visitor_db()->query('SELECT COUNT(*) FROM visits')->fetchColumn();").stdout==='6','original rows retained and later unmarked retry excluded');
const port=5201,origin=`http://127.0.0.1:${port}`;
const server=spawn('php',['-S',`127.0.0.1:${port}`,'-t','docs','server/local-router.php'],{cwd:root,env,stdio:'ignore'});
try {
    for(let i=0;i<40;i++){try{await fetch(origin);break;}catch{await new Promise(r=>setTimeout(r,100));}}
    const post=(data,headers={})=>fetch(origin+'/_access/visit',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','User-Agent':ua,...headers},body:JSON.stringify(data)});
    const before=Number(run("echo access_visitor_db()->query('SELECT COUNT(*) FROM visits')->fetchColumn();").stdout);
    let r=await post({path:'/'});ok(r.status===204 && !r.headers.has('set-cookie'),'beacon success with no cookie');
    await post({path:'/'});
    const count=()=>Number(run("echo access_visitor_db()->query('SELECT COUNT(*) FROM visits')->fetchColumn();").stdout);
    ok(count()===before+1,'same browser repeated beacon adds one row');
    const writer=spawn('php',['-r',`require 'server/access-visitors.php';$db=access_visitor_db(true);$db->exec('BEGIN IMMEDIATE');echo "ready";fflush(STDOUT);usleep(2000000);$db->exec('COMMIT');`],{cwd:root,env});
    await new Promise((resolve,reject)=>{writer.stdout.once('data',resolve);writer.once('error',reject);writer.once('exit',()=>reject(new Error('lock fixture exited')));});
    ok((await post({path:'/'})).status===204 && count()===before+1,'idempotent visit survives two-second writer contention');
    for(const data of [{path:'/guide.html',automated:true},{path:'/guide.html'}]) {
        const headers=data.automated?{}:{'User-Agent':'Googlebot'};
        ok((await post(data,headers)).status===204,'bot acknowledged');
    }
    await post({path:'/guide.html'},{'X-DeafNavi-Client':'codex'});
    ok(count()===before+1,'bot, webdriver and Codex excluded');
    ok((await post({path:'/'},{Origin:'https://elsewhere.invalid'})).status===403,'cross-origin rejected');
    for(const path of ['/admin/','/submit/','/../../secret','/app/v1/index.json','/?q=PRIVATE','/unknown-not-a-page/'])
        ok((await post({path})).status===400,'reject non-public page '+path);
    ok((await fetch(origin+'/_access/visit')).status===405,'GET cannot record');
    ok((await post({path:'/',unused:'x'.repeat(1100)})).status===413,'body bounded');
    const beforeEvent=count();
    r=await post({path:'/connect/sign-cafe/events/'},{'User-Agent':ua+' EventRoute'});
    ok(r.status===204&&!r.headers.has('set-cookie')&&count()===beforeEvent+1,'public cafe event tab recognized without cookies');
    for(const path of ['/connect/sign-cafe/events/','/connect/sign-cafe/events/index.html'])
        ok((await post({path},{'User-Agent':'Codex-DeafNavi-Verification','X-DeafNavi-Client':'codex'})).status===204,'Codex event beacon acknowledged '+path);
    ok(count()===beforeEvent+1,'event verification visits excluded from normal measurement');
    ok(run("echo access_content('/events.html');").stdout==='events','general event page has a separate content category');
    r=await post({path:'/events.html'},{'User-Agent':ua+' GeneralEventRoute'});
    ok(r.status===204&&count()===beforeEvent+2,'general event page beacon accepted');
    r=await post({path:'/events.html'},{'User-Agent':'Codex-DeafNavi-Verification','X-DeafNavi-Client':'codex'});
    ok(r.status===204&&count()===beforeEvent+2,'general event verification remains excluded');
    const beforeStay=count();
    r=await post({path:'/guide/guesthouses/'},{'User-Agent':ua+' GuesthouseRoute'});
    ok(r.status===204&&count()===beforeStay+1,'guesthouse guide beacon accepted');
    ok(run("echo access_content('/guide/guesthouses/');").stdout==='guide','guesthouse visits counted as guides');
    r=await post({path:'/guide/guesthouses/index.html'},{'User-Agent':'Codex-DeafNavi-Verification','X-DeafNavi-Client':'codex'});
    ok(r.status===204&&count()===beforeStay+1,'guesthouse verification remains excluded');
    const beforeDisaster=count();
    r=await post({path:'/guide/hearing-disaster/'},{'User-Agent':ua+' HearingDisasterRoute'});
    ok(r.status===204&&!r.headers.has('set-cookie')&&count()===beforeDisaster+1,'hearing disaster feature beacon accepted without cookies');
    ok(run("echo access_content('/guide/hearing-disaster/');").stdout==='guide','hearing disaster feature counted as guides');
    r=await post({path:'/guide/hearing-disaster/index.html'},{'User-Agent':'Codex-DeafNavi-Verification','X-DeafNavi-Client':'codex'});
    ok(r.status===204&&count()===beforeDisaster+1,'hearing disaster verification remains excluded');
    ok((await post({path:'/guide/nonexistent/'})).status===400,'unlisted guide path still rejected');
    mkdirSync(join(dir,'stories'));
    ok(run("$db=new PDO('sqlite:'.getenv('DEAFNAVI_DATA_DIR').'/stories/stories.sqlite');$db->exec(\"CREATE TABLE stories(slug TEXT,status TEXT,published_at TEXT); INSERT INTO stories VALUES('public-fixture','published','2020-01-01'),('draft-fixture','draft',NULL),('future-fixture','published','2099-01-01')\");").status===0,'isolated editorial fixture');
    const beforeStory=count();
    for(const path of ['/stories/','/stories/public-fixture/']) {
        r=await post({path},{'User-Agent':ua+' Stories'});
        ok(r.status===204&&!r.headers.has('set-cookie'),'dynamic story page records without session '+path);
    }
    ok(count()===beforeStory+2,'dynamic story pages no longer depend on physical HTML');
    for(const path of ['/stories/draft-fixture/','/stories/future-fixture/','/stories/missing/'])
        ok((await post({path})).status===400,'reject nonpublic editorial page '+path);
    r=await post({path:'/stories/public-fixture/'},{'User-Agent':'Codex-DeafNavi-Verification','X-DeafNavi-Client':'codex'});
    ok(r.status===204&&count()===beforeStory+2,'story verification stays excluded');
    ok(run("echo access_visitor_db()->query(\"SELECT value FROM metadata WHERE key='stories_started_at'\")->fetchColumn();").stdout.length>10,'actual first story measurement recorded without backdating');
} finally {server.kill();}
// Browser script payload never includes search values, cookies, referrer or page text.
const source=readFileSync(join(root,'src/access-visit.js'),'utf8');
function browser(url,referrer='',webdriver=false) {
    const calls=[],events={};
    const link=(href,download=false)=>({href,hasAttribute:name=>name==='download'&&download,getAttribute(){return this.href;},setAttribute(name,value){this.href=value;}});
    const links=[link('/world/'),link('https://external.invalid/'),link('/export.csv',true)];
    const document={referrer,querySelectorAll:()=>links,addEventListener:(name,fn)=>{events[name]=fn;},createElement:()=>({})};
    const context={window:{},document,location:new URL(url),navigator:{webdriver},URL,URLSearchParams,fetch:(...args)=>{calls.push(args);return Promise.resolve();}};
    vm.runInNewContext(source,context);vm.runInNewContext(source,context);
    return {calls,events,links};
}
const explicit=browser('https://deafnavi.com/?q=PRIVATE&dn_client=codex');
ok(explicit.calls.length===1 && explicit.calls[0][1].credentials==='omit' && !JSON.stringify(explicit.calls).includes('PRIVATE'),'one beacon and no cookie/query data');
ok(explicit.calls[0][1].headers['X-DeafNavi-Client']==='codex','explicit Codex marker retained as category');
ok(explicit.links[0].href==='https://deafnavi.com/world/?dn_client=codex' && explicit.links[1].href==='https://external.invalid/' && explicit.links[2].href==='/export.csv','marker follows only same-site non-download links, including new tabs');
const form={tagName:'FORM',method:'get',action:'https://deafnavi.com/search/',getAttribute(name){return this[name];},setAttribute(name,value){this[name]=value;},querySelector:()=>null,append(field){this.field=field;}};
explicit.events.submit({target:form});
ok(form.field.name==='dn_client' && form.field.value==='codex','GET forms retain category');
ok(browser('https://deafnavi.com/world/','https://deafnavi.com/?dn_client=codex').calls[0][1].headers['X-DeafNavi-Client']==='codex','same-origin navigation retains category');
ok(!browser('https://deafnavi.com/world/','https://evil.invalid/?dn_client=codex').calls[0][1].headers['X-DeafNavi-Client'],'foreign referrer cannot set category');
ok(browser('https://deafnavi.com/', '',true).calls[0][1].headers['X-DeafNavi-Client']==='automation','webdriver supplies exclusion header');
const adminPage=browser('https://deafnavi.com/admin/?dn_client=codex');
ok(adminPage.calls.length===0 && adminPage.links[0].href.includes('dn_client=codex'),'admin navigation retains marker without recording a visit');
const normal=browser('https://deafnavi.com/?q=PRIVATE');
ok(normal.links[0].href==='/world/' && Object.keys(normal.events).length===0,'normal browser links and forms are unchanged');
console.log(JSON.stringify({result:'ACCESS_VISITORS_TESTS_OK',checks}));
