import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, writeFileSync, appendFileSync, renameSync, readFileSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {verifyCafeCheck} from './cafe-browse-check.mjs';

const root = resolve(import.meta.dirname, '..');
const preview = process.argv.includes('--preview');
const dir = mkdtempSync(join(tmpdir(), 'deafnavi-access-'));
const logsDir = join(dir, 'access-logs');
const env = {...process.env, DEAFNAVI_DATA_DIR:dir, DEAFNAVI_LOCAL_TEST:'1', DEAFNAVI_ACCESS_LOG_DIR:logsDir, DEAFNAVI_VISITOR_DIR:join(dir,'access-visitors')};
const password = preview ? 'Local-only-demo-2026' : randomBytes(18).toString('hex');
const run = (args, input) => spawnSync('php', args, {cwd:root, env, input, encoding:'utf8'});
const hash = run(['test/directory-hash.php'], password).stdout;
assert.equal(run(['server/cli.php','init'], JSON.stringify({username:'testadmin',password_hash:hash})).status, 0);
const core = join(root,'server/core.php').replaceAll('\\','/');
const access = join(root,'server/access-logs.php').replaceAll('\\','/');
const sql = code => run(['-r', `require '${core}';${code}`]);
assert.equal(sql("foreach(['jp'=>'JP','fr'=>'FR','fr-two'=>'FR'] as $slug=>$country) query(\"INSERT INTO records(id,kind,slug,name,country_code,payload,created_at,updated_at) VALUES(?,'cafe',?,?,?,'{}','2026-09-10','2026-09-10')\",[$slug,$slug,$slug,$country]);").status,0);
assert.equal(sql("query('UPDATE users SET must_change=0');query('INSERT INTO users(username,password_hash,role,must_change,created_at) SELECT ?,password_hash,?,0,created_at FROM users WHERE id=1',['testeditor','editor']);").status, 0);
const port = preview ? 5199 : 5198;
const server = spawn('php',['-S',`127.0.0.1:${port}`,'-t','docs','server/local-router.php'],{cwd:root,env,stdio:['ignore','ignore','pipe']});
let errors = '';
server.stderr.on('data', b => errors += b);
function client() {
    let cookie = '';
    return async (path, data) => {
        const r = await fetch(`http://127.0.0.1:${port}${path}`, {method:data?'POST':'GET', redirect:'manual', headers:{cookie,...(data?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:data?new URLSearchParams(data):undefined});
        for (const c of r.headers.getSetCookie()) if (c.startsWith('deafnavi_directory=')) cookie = c.split(';')[0];
        return {status:r.status,text:await r.text(),headers:r.headers};
    };
}
const admin = client(), editor = client(), anon = client();
const csrf = text => text.match(/name="csrf" value="([a-f0-9]+)"/)[1];
let checks = 0;
const ok = (v,m) => {assert.ok(v,m); checks++;};
const entry = (uri, ts, extra={}) => ({ts,request:{host:'deafnavi.com',method:'GET',uri},status:200,duration:0.0123,size:1234,client_kind:'human',...extra});
const now = Math.floor(Date.now()/1000);
const day = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date());
const start = Date.parse(`${day}T00:00:00+09:00`)/1000;
const query = `&from=${day}&to=${day}`;
const fixture = [entry('/previous-day/',start-1),entry('/',start),entry('/deaf-navi-world-jp.html',start+1),entry('/connect/sign-cafe/overseas/',start+2),
    entry('/app/v1/index.json',start+3),entry('/directory.css',start+4),entry('/admin/?csrf=PRIVATE_MARKER',start+5),
    entry('/missing/',start+6,{status:404}),entry('/broken/',start+7,{status:503}),entry('/head/',start+8,{request:{host:'deafnavi.com',method:'HEAD',uri:'/head/'}}),
    entry('/%3Cscript%3E/',start+9),entry('/<img src=x onerror=alert(1)>/',start+10),entry('/next-day/',start+86400)];
const report = opts => {
    const result = run(['-r',`require '${core}';require '${access}';echo json(access_report(json_decode($argv[1],true)));`,JSON.stringify({start,end:start+86400,group:'all',status:'',q:'',page:1,limit:25,...opts})]);
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout);
};
try {
    for(let i=0;i<40;i++){try{await anon('/admin/');break;}catch{await new Promise(r=>setTimeout(r,100));}}
    let r = await anon('/admin/?view=access');
    ok(r.status===200 && r.text.includes('管理画面にログイン') && !r.text.includes('URL別件数') && !r.text.includes('日別の参考PV') && !r.text.includes('検索経由の推定UU'),'anonymous sees login only');
    for (const [c,name] of [[admin,'testadmin'],[editor,'testeditor']]) {
        r = await c('/admin/');
        const login=await c('/admin/'+(name==='testadmin'?'?dn_client=codex':''),{csrf:csrf(r.text),action:'login',username:name,password});
        ok(login.status===303,'login');
        ok(login.headers.get('location')==='/admin/'+(name==='testadmin'?'?dn_client=codex':''),'login redirect preserves only explicit automation marker');
    }
    const lifetime='/admin/?view=access&period=lifetime';
    ok((await admin(lifetime)).text.includes('累計は未取得'),'lifetime unavailable before first publication');
    const missingCsv=await admin('/admin/?view=access&period=3m&export=csv');
    ok(missingCsv.status===503 && !missingCsv.headers.has('content-disposition'),'unavailable period never downloads a false zero');
    ok((await editor(lifetime)).status===403 && (await editor(lifetime+'&export=csv')).status===403,'lifetime admin authorization');
    ok(!(await anon(lifetime+'&export=csv')).headers.get('content-type').includes('text/csv'),'anonymous lifetime export denied');
    ok((await editor('/admin/?view=access')).status===403,'editor denied direct view');
    ok(!(await editor('/admin/')).text.includes('view=access'),'editor menu hidden');
    ok(!(await editor('/admin/')).text.includes('今日のアクセス'),'editor cannot see dashboard access summary');
    ok((await admin('/admin/')).text.includes('view=access'),'admin menu visible');
    r = await admin('/admin/?view=access');
    ok(r.status===200 && r.text.includes('アクセスログを読み取れません') && !r.text.includes('選択条件のリクエスト'),'missing is not zero');
    r=await admin('/admin/');
    ok(r.status===200 && r.text.includes('今日のアクセス') && r.text.includes('履歴は未取得です。'),'dashboard remains usable when logs unavailable');
    mkdirSync(logsDir);
    writeFileSync(join(logsDir,'access.log'),'');
    r = await admin('/admin/?view=access');
    ok(r.text.includes('一致するアクセスはありません') && !r.text.includes('読み取れません'),'empty valid log');
    writeFileSync(join(logsDir,'access-2026-09-08T00-00-00-time.log'),fixture.slice(0,4).map(JSON.stringify).join('\n')+'\n');
    writeFileSync(join(logsDir,'access.log'),fixture.slice(4).map(JSON.stringify).join('\n')+'\n');
    mkdirSync(join(dir,'access-visitors'),{recursive:true});
    const lifetimeJob=run(['server/access-lifetime.php']);
    assert.equal(lifetimeJob.status,0,lifetimeJob.stderr);
    const lifetimePage=await admin(lifetime);
    ok(lifetimePage.text.includes('期間内の分類別履歴') && lifetimePage.text.includes('アクセスの分類'),'classified lifetime overview and raw history');
    ok(lifetimePage.text.includes('記録月別の内訳') && lifetimePage.text.includes('status=5xx'),'lifetime month errors link to investigation');
    ok(lifetimePage.text.includes('日別の参考PV') && lifetimePage.text.includes('自動巡回疑い') && lifetimePage.text.includes('未判定'),'qualified reference is separate from the existing lifetime view');
    ok(lifetimePage.text.includes('検索経由の推定UU') && lifetimePage.text.includes('延べ推定UU（人日）'),'saved periods expose separate daily search visitor counts');
    const lifetimeCsv=await admin(lifetime+'&export=csv');
    for (const period of ['1m','3m','6m','12m']) {
        const route='/admin/?view=access&period='+period;
        const periodPage=await admin(route), csv=await admin(route+'&export=csv');
        ok(periodPage.status===200 && periodPage.text.includes('aria-current="page"') && periodPage.text.includes('昨日まで・日本時間'),'one action opens '+period);
        ok(periodPage.text.includes('日別のアクセス数') && periodPage.text.includes('role="group"') && periodPage.text.includes('href="#aa-day-') && periodPage.text.includes('id="aa-day-'),'period chart and matching table anchors '+period);
        ok(periodPage.text.includes('admin-chart-unknown') && periodPage.text.includes('>未取得</td>'),'missing dates are unknown in chart and table '+period);
        ok(csv.status===200 && csv.headers.get('content-disposition').includes(period+'.csv') && csv.text.includes('対象期間'),'period-specific CSV '+period);
        ok((await editor(route+'&export=csv')).status===403,'period export is private '+period);
    }
    ok(lifetimeCsv.headers.get('content-disposition').includes('lifetime.csv') && lifetimeCsv.text.includes('全期間累計') && !lifetimeCsv.text.includes('PRIVATE_MARKER'),'private aggregate CSV');
    const before = readFileSync(join(logsDir,'access.log'),'utf8');
    const a = report({});
    ok(report({traffic:'normal'}).total+report({traffic:'error'}).total+report({traffic:'probe'}).total===a.total,'traffic classes partition requests');
    ok(report({traffic:'error',status:'404'}).total===1,'404 investigation is independent of 5xx');
    ok(a.total===11 && a.pages===3 && a.not_found===1 && a.errors===1,'all files, JST boundaries; public views use the same eligible GET 200/304 definition');
    ok(a.days[day]===11 && a.rows[0].path==='/<img src=x onerror=alert(1)>/','daily and reverse order');
    ok(!JSON.stringify(a).includes('PRIVATE_MARKER'),'query removed again by reader');
    ok(report({group:'data'}).total===1 && report({group:'assets'}).total===1 && report({group:'management'}).total===1,'content classes');
    ok(report({status:'4xx'}).total===1 && report({status:'5xx'}).total===1,'status filter');
    ok(report({q:'sign-cafe'}).total===1,'path search');
    ok(report({page:2,limit:3}).rows[0].path===a.rows[3].path,'page slice');
    ok(report({q:"' OR 1=1 --"}).total===0,'search is literal');
    const clean=report({mode:'views',client:'human'});
    const categories=run(['-r',`require '${core}';require '${access}';echo json(array_map('access_content',json_decode($argv[1],true)));`,JSON.stringify(['/index.html','/deaf-navi-world-jp.html','/deaf-navi-world-original.html','/connect/sign-cafe/jp/','/connect/sign-cafe/fr/','/guide.html','/otomado/index.html','/about.html','/.env','/connect/sign-cafe/missing/'])]);
    ok(JSON.stringify(JSON.parse(categories.stdout))===JSON.stringify(['web','world_jp','world_original','cafe','cafe_overseas','guide','otomado','about',null,null]),'all eight contents, aliases, overseas detail and unknown probes classified');
    const outcomes=run(['-r',`require '${core}';require '${access}';$base=['path'=>'/','client'=>'human','method'=>'GET','status'=>200,'group'=>'pages'];echo json(array_map(fn($r)=>access_exclusion(array_replace($base,$r)),json_decode($argv[1],true)));`,JSON.stringify([{status:304},{client:'bot'},{client:'ai'},{client:'unknown'},{status:404},{status:302},{method:'POST'},{path:'/wp-login.php'},{path:'/%2eenv'},{path:'/robots.txt',group:'assets'},{path:'/arbitrary.html'}])]);
    ok(JSON.stringify(JSON.parse(outcomes.stdout))===JSON.stringify([null,'bot','ai','unknown','not_found','unsuccessful','unsuccessful','probe','probe','resource','unlisted']),'cached views count once; bot, scan, unsuccessful and resource requests excluded');
    ok(clean.total===3 && clean.contents.web===1 && clean.contents.world_jp===1 && clean.contents.cafe_overseas===1,'public page views exclude assets, admin, probes, unknown URLs, errors and HEAD');
    ok(clean.raw_total===11 && Object.values(clean.excluded).reduce((a,b)=>a+b,0)===8,'every excluded request has exactly one reason');
    ok(report({mode:'views',content:'world_jp',client:'human'}).total===1,'content filter applies to rows and chart totals');
    r=await admin('/admin/?view=access'+query);
    ok(r.text.includes('コンテンツ別アクセス') && r.text.includes('World-Original') && r.text.includes('手話カフェ 海外') && r.text.includes('計測品質'),'content overview and quality drilldown visible');
    ok(r.text.includes('日別の参考PV') && r.text.includes('未判定'),'today stays unassessed in full-site overview');
    ok(r.text.includes('検索経由の推定UU') && r.text.includes('推定UU（1日）'),'search visitor coverage available to the authenticated analytics overview');
    ok(!(await admin('/admin/?view=access&content=cafe'+query)).text.includes('日別の参考PV'),'global reference is not presented as content-filtered data');
    ok((await admin('/admin/?view=access&content=invalid')).status===400 && (await admin('/admin/?view=access&mode=invalid')).status===400,'invalid content and mode rejected');
    const compact=report({summary:true,client:'human'});
    ok(compact.total===report({client:'human'}).total && compact.errors===a.errors && compact.rows.length===5 && compact.rows.every(p=>p.group==='pages' && p.method==='GET'),'summary totals match human detail and recent list excludes assets and HEAD');
    r=await admin('/admin/?from=2000-01-01&to=2000-01-02&group=assets&q=no-match');
    const summary=r.text.match(/<section class="admin-panel admin-access-summary"[\s\S]*?<\/section>/)?.[0]??'';
    ok(summary.includes('今日のアクセス') && summary.includes('<strong>3<small>件') && summary.includes('client=human') && summary.includes('from='+day) && summary.includes('to='+day),'dashboard always summarizes today without admin traffic and links to matching detail period');
    ok(!summary.includes('&lt;img') && !summary.includes('<img') && !summary.includes('PRIVATE_MARKER'),'summary escapes log content and omits query data');
    ok(summary.includes('昨日の検索経由の推定UU') && summary.includes('tab=sources') && summary.includes('未判定'),'dashboard separately links the last finished day and distinguishes no measurement');
    r=await admin('/admin/?view=access'+query);
    ok(r.text.includes('value="views" selected') && r.text.includes('ページ閲覧数') && !r.text.includes('選択条件のリクエスト'),'normal detail defaults to eligible page views');
    // Count the labelled charts only. The page heading also has decorative SVG.
    ok((r.text.match(/<svg\b[^>]* role="group"[^>]* aria-label=/g)||[]).length===2 && r.text.includes('アクセスの推移') && r.text.includes('aa-unknown">未取得'),'current/prior charts and missing UU remain distinct');
    ok(r.text.includes('昨日まで') && r.text.includes('tab=requests') && r.text.includes('日別・件'),'completed-period shortcuts and day drilldown available');
    ok(r.text.includes('今日を含む期間は集計途中') && r.text.includes('比較不可'),'today never presents a completed-period percentage');
    const series=run(['-r',`require '${core}';require '${access}';echo json(access_chart_series(['from'=>'2026-09-06','to'=>'2026-09-08'],['2026-09-07'=>2],(float)strtotime('2026-09-07T00:00:00+09:00')));`]);
    ok(JSON.stringify(JSON.parse(series.stdout))===JSON.stringify({'2026-09-06':null,'2026-09-07':2,'2026-09-08':0}),'chart distinguishes not collected, positive counts and zero');
    for (const tab of ['paths','days','requests','unique','sources','actions','quality']) {
        r = await admin('/admin/?view=access'+query+'&tab='+tab);
        ok(r.status===200 && r.text.includes('アクセスログ'),'view '+tab);
        ok(!r.text.includes('PRIVATE_MARKER') && !r.text.includes('<img src=x onerror='),'secret and markup absent');
        ok(r.headers.get('cache-control').includes('no-store') && r.headers.get('x-robots-tag').includes('noindex'),'cache and index protection');
    }
    ok((await editor('/admin/?view=access&export=csv'+query)).status===403,'editor cannot export aggregate CSV');
    r=await anon('/admin/?view=access&export=csv'+query);
    ok(!r.headers.get('content-type').includes('text/csv'),'anonymous cannot export');
    r=await admin('/admin/?view=access&export=csv'+query);
    ok(r.status===200 && r.headers.get('content-type').includes('text/csv') && r.headers.get('content-disposition').includes('.csv') && r.headers.get('cache-control').includes('no-store'),'admin export is attachment and private');
    ok(r.text.includes('conditions,group,all') && r.text.includes('not_comparable') && r.text.includes('date_only_no_direction') && !r.text.includes('PRIVATE_MARKER') && !r.text.includes('remote_ip') && !r.text.includes('Mozilla'),'CSV includes scope and uncertainty but no raw identity');
    r=await admin('/admin/?view=access&tab=actions'+query+'&content=cafe&q=sample');
    ok(r.text.includes('サイト全体・日付条件のみ') && r.text.includes('移動の方向・順番') && r.text.includes('クリック率には換算しません'),'action and co-reading scope is explicit');
    r=await admin('/admin/?view=access&tab=quality'+query);
    ok(r.text.includes('集計から除外したアクセス') && r.text.includes('形式不明の記録') && r.text.includes('読みものの計測漏れ'),'quality evidence and known coverage gap visible');
    r = await admin('/admin/?view=access'+query+'&q=%3Cscript%3E');
    ok(r.text.includes('&lt;script&gt;') && !r.text.includes('<script>'),'filter escaped');
    for(const bad of ['&from=2026-02-30','&from=2025-01-01&to=2026-01-01','&from=2026-09-10&to=2026-09-01','&group=invalid','&status=BAD','&tab=invalid','&q[]=x'])
        ok((await admin('/admin/?view=access'+bad)).status===400,'reject invalid option '+bad);
    ok(readFileSync(join(logsDir,'access.log'),'utf8')===before,'viewer does not mutate logs');
    appendFileSync(join(logsDir,'access.log'),'{"ts":');
    ok(report({}).total===11 && report({}).invalid===0,'incomplete final write deferred');
    appendFileSync(join(logsDir,'access.log'),'broken}\n');
    ok(report({}).invalid===1,'malformed complete line reported');
    ok((await admin('/admin/?view=access'+query)).text.includes('一部のログを集計できていません'),'partial disclosure');
    ok((await admin('/admin/')).text.includes('読み取れた範囲の部分集計'),'dashboard discloses partial log reads');
    // Chunk boundary, oversized rows and data shape errors must remain bounded.
    writeFileSync(join(logsDir,'access.log'),Array.from({length:700},(_,i)=>JSON.stringify(entry('/long-'+i+'/'+'a'.repeat(150),start+100+i))).join('\n')+'\n');
    ok(report({}).total===703 && report({}).rows[0].path.startsWith('/long-699/'),'reverse reader spans 64 KiB boundary');
    writeFileSync(join(logsDir,'access.log'),'x'.repeat(140000)+'\n');
    ok(report({}).partial,'oversized record bounded');
    writeFileSync(join(logsDir,'access.log'),JSON.stringify({ts:now,request:'wrong'})+'\n');
    ok(report({}).invalid===1,'invalid shape handled');
    writeFileSync(join(logsDir,'access.log'),['deafnavi.com:443','WWW.DEAFNAVI.COM:80','deafnavi.com.evil.test:443','deafnavi.com:invalid'].map(host=>JSON.stringify(entry('/port-test/',start+100,{request:{host,method:'GET',uri:'/port-test/'}}))).join('\n')+'\n');
    const hostReport=report({q:'/port-test/'});
    ok(hostReport.total===2 && hostReport.rows.every(r=>['deafnavi.com','www.deafnavi.com'].includes(r.host)),'standard HTTP ports normalize to site host');
    ok(hostReport.invalid===2,'foreign hosts and malformed ports remain rejected');
    ok(run(['server/cli.php','check']).status===0,'application DB intact');
    writeFileSync(join(logsDir,'access.log'),['human','ai','bot','automation','unknown'].map((client_kind,i)=>JSON.stringify(entry(i===0?'/about.html':'/class-'+i+'/',start+100+i,{client_kind}))).join('\n')+'\n');
    ok(report({client:'ai'}).total===1 && report({client:'bot'}).total===1 && report({client:'human'}).total===4,'category filter');
    appendFileSync(join(logsDir,'access.log'),['/sw.js','/otomado/sw.js'].map(path=>JSON.stringify(entry(path,start+150))).join('\n')+'\n');
    ok(report({client:'human'}).total===4 && report({client:'automation'}).total===3,'browser service worker update checks excluded including earlier logs');
    r=await admin('/admin/');
    const cleanSummary=r.text.match(/<section class="admin-panel admin-access-summary"[\s\S]*?<\/section>/)?.[0]??'';
    ok(cleanSummary.includes('/about.html') && !cleanSummary.includes('/class-1/') && !cleanSummary.includes('/class-2/') && !cleanSummary.includes('/class-3/') && !cleanSummary.includes('/class-4/'),'past classified Codex, bots, automation and unknown are excluded from summary');
    const rotated=join(logsDir,'access-v2-2026-09-08T00-00-00-time.log');
    writeFileSync(rotated,JSON.stringify(entry('/v2/',start+200,{client_kind:'automation'}))+'\n');
    ok(report({q:'/v2/'}).total===1,'new rotated filenames supported');
    ok(report({summary:true}).rows[0].path==='/v2/','summary recent entries are sorted across rotated files');
    ok((await admin('/admin/?view=access&client=untrusted')).status===400,'invalid category rejected');
    const from180=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(new Date(Date.now()-179*86400000));
    ok((await admin('/admin/?view=access&from='+from180+'&to='+day)).status===200,'full 180-day range accepted');
    const [year,month,date]=day.split('-').map(Number);
    const monthStart=new Date(Date.UTC(year,month-7,1));
    const monthEnd=new Date(Date.UTC(monthStart.getUTCFullYear(),monthStart.getUTCMonth()+1,0)).getUTCDate();
    monthStart.setUTCDate(Math.min(date,monthEnd));
    const sixMonthStart=monthStart.toISOString().slice(0,10);
    ok((await admin('/admin/?view=access&from='+sixMonthStart+'&to='+day)).status===200,'full six-calendar-month range accepted');
    monthStart.setUTCDate(monthStart.getUTCDate()-1);
    ok((await admin('/admin/?view=access&from='+monthStart.toISOString().slice(0,10)+'&to='+day)).status===400,'before six-month boundary rejected');
    ok(run(['-r',`require '${core}';require '${access}';access_visitor_init();access_record_visit('/','192.0.2.1','Mozilla/5.0 LocalTest');access_record_visit('/guide.html','192.0.2.1','Mozilla/5.0 LocalTest');`]).status===0,'UU fixture initialized');
    r=await admin('/admin/?view=access&tab=unique'+query);
    ok(r.text.includes('日別の推定ユニーク数') && r.text.includes('期間全体の実人数ではありません') && !r.text.includes('推定ユニーク数を取得できません'),'unique viewer and estimation explanation');
    ok((r.text.match(/<svg\b[^>]* role="group"[^>]* aria-label=/g)||[]).length===1 && r.text.includes('日別・人'),'dedicated UU chart renders with its accessible value table');
    r=await admin('/admin/');
    ok(r.text.includes('推定ユニーク数</span><strong>1<small>人') && r.text.includes('tab=unique'),'dashboard unique metric opens detailed unique analysis');
    const baseline=report({}).total;
    const recent=join(logsDir,'access-v2-2099-01-01T00-00-00-time.log');
    writeFileSync(recent,(JSON.stringify(entry('/recent/',start+86401))+'\n').repeat(200001));
    ok(report({}).partial,'unindexed data remains subject to read budget');
    const stat=statSync(recent);
    writeFileSync(join(logsDir,'maintenance.json'),JSON.stringify({status:'ok',file_index:{'access-v2-2099-01-01T00-00-00-time.log':{bytes:stat.size,mtime:Math.floor(stat.mtimeMs/1000),first:start+86401,last:start+86401}}}));
    ok(!report({}).partial && report({}).total===baseline,'indexed unrelated files do not block historical lookup');
    appendFileSync(recent,JSON.stringify(entry('/changed/',start+86402))+'\n');
    ok(report({}).partial,'changed log invalidates saved index');
    renameSync(recent,recent+'.fixture');
    ok(!/Fatal error|Warning:|Uncaught/.test(errors),'no PHP warnings');
    const contentUnique=run(['-r',`require '${core}';require '${access}';foreach(['/connect/sign-cafe/fr/','/connect/sign-cafe/fr-two/'] as $path) access_record_visit($path,'192.0.2.41','Mozilla/5.0 LocalTest');echo json(access_unique_report(['from'=>'${day}','to'=>'${day}','q'=>'','content'=>'cafe_overseas']));`]);
    ok(JSON.parse(contentUnique.stdout).total===1 && JSON.parse(contentUnique.stdout).contents.cafe_overseas===1,'overseas content UU deduplicates visits to multiple overseas cafe details');
    console.log(JSON.stringify({result:'ACCESS_LOGS_TESTS_OK',checks,productionWrites:false}));
    await verifyCafeCheck({port,dir,run,admin,anon,editor,day,query});
    if(preview){
        // Clearly synthetic preview: no production logs or visitor identities.
        const demo=[];
        const paths=['/','/news/support/','/connect/sign-cafe/','/connect/sign-cafe/jp/','/deaf-navi-world-jp.html','/events.html','/guide.html','/stories/'];
        for(let d=0;d<=16;d++)for(let i=0;i<90+(16-d)*7;i++)demo.push(entry(paths[(i+d)%paths.length],start-d*86400+i*91,{referrer_host:['www.google.co.jp','deafnavi.com','none-or-invalid','t.co','example.org'][i%5],user_agent:i%3?'Mozilla/5.0 (Windows NT 10.0) Chrome Fixture':'Mozilla/5.0 (iPhone; Mobile) Fixture',client_kind:i%17===0?'bot':'human'}));
        writeFileSync(join(logsDir,'access.log'),demo.map(JSON.stringify).join('\n')+'\n');
        const seed=run(['-r',`require '${core}';require '${access}';for($d=1;$d<=16;$d++){ $at=new DateTimeImmutable('today -'.$d.' days',new DateTimeZone('Asia/Tokyo'));for($i=1;$i<=12;$i++){access_record_visit('/','192.0.2.'.$i,'Mozilla/5.0 Fixture',$at);if($i<7)access_record_visit('/connect/sign-cafe/','192.0.2.'.$i,'Mozilla/5.0 Fixture',$at);} engagement_db(true)->prepare('INSERT OR REPLACE INTO counts VALUES(?,?,?,?)')->execute([$at->format('Y-m-d'),'cafe','related_click',3+$d%4]);} $db=access_visitor_db(true);$db->prepare('UPDATE metadata SET value=? WHERE key=?')->execute([(new DateTimeImmutable('today -17 days',new DateTimeZone('Asia/Tokyo')))->format('c'),'started_at']);`]);
        assert.equal(seed.status,0,seed.stderr);
        const previewTotals=run(['server/access-lifetime.php']);
        assert.equal(previewTotals.status,0,previewTotals.stderr);
        console.log(`PREVIEW_READY http://127.0.0.1:${port}/admin/?view=access`);
        await new Promise(()=>{});
    }
} finally {server.kill();}
