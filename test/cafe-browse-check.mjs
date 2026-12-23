import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Exercise both real HTTP routes using only a local, isolated fixture.
// Age counters locally rather than sending hundreds of requests or adding a bypass.
export async function verifyCafeCheck({port,dir,run,admin,anon,editor,day,query}) {
    const origin='http://127.0.0.1:'+port;
    const ua='Mozilla/5.0 Cafe browsing fixture';
    const list='/connect/sign-cafe/', world=list+'overseas/?lang=en&per_page=50';
    const get=(path,agent=ua)=>fetch(origin+path,{headers:{'User-Agent':agent},redirect:'manual'});
    const submit=(token,source=origin)=>fetch(origin+world,{method:'POST',redirect:'manual',
        headers:{Origin:source,'User-Agent':ua},body:new URLSearchParams({cafe_continue:token})});
    const file=join(dir,'.cafe-check','counts.json');
    const load=()=>JSON.parse(readFileSync(file,'utf8'));
    const save=data=>writeFileSync(file,JSON.stringify(data));
    const daily=join(dir,'.cafe-check','daily.json');
    const totals=()=>JSON.parse(readFileSync(daily,'utf8'));
    const route='/admin/?view=access';
    const panel=async(url,who=admin)=>(await who(url)).text.match(/<h2>手話カフェの閲覧確認<\/h2>[\s\S]*?<\/section>/)?.[0]??'';
    assert.match(await panel(route+query),/未計測/);
    const first=await get(list+'?q=PRIVATE');
    assert.equal(first.status,200);
    assert.deepEqual(totals().days,{});
    assert.match(await panel(route+query),/今日（途中）.*0回.*0回.*0回/);
    // The list already has a directory session for its contact form.
    assert.ok(first.headers.getSetCookie().every(v=>v.startsWith('deafnavi_directory=')));
    const state=load();
    const key=Object.keys(state.entries)[0];
    assert.equal(Object.keys(state.entries).length,1);
    assert.doesNotMatch(JSON.stringify(state),/PRIVATE|127\.0\.0\.1|Mozilla|cafe\/|lang=/);
    assert.equal(run(['-r',"require_once 'server/core.php';require_once 'server/access-visitors.php';access_visitor_init();"]).status,0);
    const js=await fetch(origin+'/_access/visit',{method:'POST',headers:{Origin:origin,'User-Agent':ua,'Content-Type':'application/json'},body:JSON.stringify({path:list})});
    assert.equal(js.status,204);
    assert.equal(Object.values(load().entries[key].posts)[0],1);
    const minute=Math.floor(Date.now()/60000);
    state.entries[key].views=Object.fromEntries(Array.from({length:10},(_,i)=>[minute-10+i,50]));
    save(state);
    const gate=await get(world);
    assert.equal(gate.status,429);
    assert.match(gate.headers.get('cache-control'),/no-store/);
    assert.equal(gate.headers.get('retry-after'),'3');
    assert.ok(!gate.headers.has('set-cookie'));
    const page=await gate.text();
    assert.match(page,/Confirm your visit/);
    assert.doesNotMatch(page,/access-visit\.js|<script|<iframe/);
    const token=page.match(/name="cafe_continue" value="([0-9a-f]+)"/)[1];
    assert.deepEqual(totals().days[day],{cafe_overseas:{shown:1,pressed:0,confirmed:0}});
    assert.equal((await submit(token)).status,429);
    assert.deepEqual(totals().days[day].cafe_overseas,{shown:2,pressed:1,confirmed:0});
    assert.equal((await get(list+'?dn_client=codex')).status,429);
    assert.equal((await get(list,ua+' other')).status,200);
    assert.equal((await get(list+'events/')).status,200);
    assert.equal((await submit(token,'https://example.invalid')).status,403);
    assert.equal((await submit('bad')).status,303);
    assert.deepEqual(totals().days[day],{cafe_overseas:{shown:2,pressed:1,confirmed:0}});
    assert.equal((await get(list)).status,429);
    assert.equal((await get(world)).status,429);
    const active=load();
    active.entries[key].issued-=5;
    save(active);
    const response=await submit(token);
    assert.equal(response.status,303);
    assert.equal(response.headers.get('location'),world);
    assert.ok(!load().entries[key]);
    assert.equal((await get(world)).status,200);
    assert.equal((await get(list)).status,200);
    assert.equal((await submit(token)).status,303); // A replay cannot add a press.
    const snapshot=totals();
    assert.deepEqual(snapshot.days[day],{cafe:{shown:1,pressed:0,confirmed:0},cafe_overseas:{shown:3,pressed:2,confirmed:1}});
    assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|127\.0\.0\.1|Mozilla|cafe\/|lang=|[0-9a-f]{32}/);
    for(const suffix of ['',query,query+'&tab=days','&period=1m','&period=lifetime']){
        assert.match(await panel(route+suffix),/今日（途中）.*?4回.*?2回.*?1回/);
    }
    assert.match(await panel(route),/選択期間.*?未計測/);
    assert.match(await panel(route+query+'&content=cafe'),/今日（途中）.*1回.*0回.*0回/);
    assert.match(await panel(route+query+'&content=cafe_overseas'),/今日（途中）.*3回.*2回.*1回/);
    for(const suffix of ['&content=events','&q=sign-cafe','&mode=requests'])assert.equal(await panel(route+query+suffix),'');
    for(const who of [anon,editor])assert.equal(await panel(route+query,who),'');
    const then=new Date(Date.now()-86400000);
    const previous=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo'}).format(then);
    writeFileSync(daily,JSON.stringify({...snapshot,start:snapshot.start-86400,days:{...snapshot.days,[previous]:{cafe:{shown:10,pressed:9,confirmed:8}}}}));
    assert.match(await panel(route+'&from='+previous+'&to='+day),/選択期間.*14回.*11回.*9回/);
    assert.match(await panel(route+'&period=1m'),/期間内の計測分.*10回.*9回.*8回/);
    writeFileSync(daily,'{bad}');
    assert.match(await panel(route+query),/集計を読み取れません/);
    assert.equal((await get(list)).status,200);
    writeFileSync(daily,JSON.stringify(snapshot));
    console.log('CAFE_CHECK_HTTP_OK');
}
