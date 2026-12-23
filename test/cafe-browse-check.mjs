import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Exercise both real HTTP routes using only a local, isolated fixture.
// Age counters locally rather than sending hundreds of requests or adding a bypass.
export async function verifyCafeCheck({port,dir,run}) {
    const origin='http://127.0.0.1:'+port;
    const ua='Mozilla/5.0 Cafe browsing fixture';
    const list='/connect/sign-cafe/', world=list+'overseas/?lang=en&per_page=50';
    const get=(path,agent=ua)=>fetch(origin+path,{headers:{'User-Agent':agent},redirect:'manual'});
    const submit=(token,source=origin)=>fetch(origin+world,{method:'POST',redirect:'manual',
        headers:{Origin:source,'User-Agent':ua},body:new URLSearchParams({cafe_continue:token})});
    const file=join(dir,'.cafe-check','counts.json');
    const load=()=>JSON.parse(readFileSync(file,'utf8'));
    const save=data=>writeFileSync(file,JSON.stringify(data));
    const first=await get(list+'?q=PRIVATE');
    assert.equal(first.status,200);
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
    assert.equal((await get(list+'?dn_client=codex')).status,429);
    assert.equal((await get(list,ua+' other')).status,200);
    assert.equal((await get(list+'events/')).status,200);
    assert.equal((await submit(token,'https://example.invalid')).status,403);
    assert.equal((await submit('bad')).status,303);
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
    console.log('CAFE_CHECK_HTTP_OK');
}
