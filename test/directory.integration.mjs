// Isolated SQLite + PHP HTTP test. No production access, real email, or fixed passwords.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
const root=resolve(import.meta.dirname,'..');
const urlCheck=spawnSync('php',['-n','test/contact-url-check.php'],{cwd:root,encoding:'utf8'});
assert.equal(urlCheck.status,0,urlCheck.stdout+urlCheck.stderr);
const dir=mkdtempSync(join(tmpdir(),'deafnavi-directory-test-'));
const env={...process.env,DEAFNAVI_DATA_DIR:dir,DEAFNAVI_LOCAL_TEST:'1'};
const initial=randomBytes(18).toString('hex'), next=randomBytes(4).toString('hex');
const hashed=spawnSync('php',['test/directory-hash.php'],{cwd:root,input:initial,encoding:'utf8'});
assert.equal(hashed.status,0);
const init=spawnSync('php',['server/cli.php','init'],{cwd:root,env,input:JSON.stringify({username:'testadmin',password_hash:hashed.stdout}),encoding:'utf8'});
assert.equal(init.status,0,init.stderr+init.stdout);assert.match(init.stdout,/DIRECTORY_INIT_OK/);
const server=spawn('php',['-S','127.0.0.1:5187','-t','docs','server/local-router.php'],{cwd:root,env,stdio:['ignore','ignore','pipe']});
let errors='';server.stderr.on('data',d=>{errors+=d.toString();});
const base='http://127.0.0.1:5187';
function client(){let cookie='';return async(path,data)=>{const r=await fetch(base+path,{method:data?'POST':'GET',redirect:'manual',headers:{...(cookie?{cookie}:{}),...(data?{'Content-Type':'application/x-www-form-urlencoded'}:{})},body:data?new URLSearchParams(data):undefined});for(const c of r.headers.getSetCookie())if(c.startsWith('deafnavi_directory='))cookie=c.split(';')[0];return {status:r.status,text:await r.text(),headers:r.headers};};}
const anon=client(), admin=client(), editor=client();
const token=t=>{const m=t.match(/name="csrf" value="([a-f0-9]+)"/);assert.ok(m,'CSRF token present');return m[1];};
let checks=0;function ok(condition,message){assert.ok(condition,message);checks++;}
try {
  for(let i=0;i<40;i++){try{await (await fetch(base+'/')).text();break;}catch{await new Promise(r=>setTimeout(r,100));}}
  let r=await anon('/connect/sign-cafe/');ok(r.status===200,'public directory');ok(r.text.includes('Knot'),'verified seed');ok(!r.text.includes('びわこ手話カフェ「わ」'),'pending never rendered');ok(r.headers.get('cache-control').includes('no-store'),'no cache');
  const imagePolicy=r.headers.get('content-security-policy').split(';').find(x=>x.trim().startsWith('img-src'));
  ok(!/[?#]/.test(imagePolicy)&&imagePolicy.includes('/cdn/shop/files/OD-Black.png'),'CSP image paths exclude ignored query and fragment without broadening hosts');
  ok(r.text.includes('class="dn-cafe-table"')&&!r.text.includes('dn-place-grid'),'table is the default listing');
  ok((await anon('/connect/sign-cafe/?view=cards')).text.includes('dn-place-grid'),'cards require explicit selection');
  ok((await anon('/connect/sign-cafe/?q=大阪')).text.includes('2U'),'search');
  for (const q of ['大阪 2U','2U　大阪','  大阪   ２Ｕ  ']) {
    const hit=await anon('/connect/sign-cafe/?q='+encodeURIComponent(q));
    ok(hit.text.includes('class="dn-cafe-row"')&&hit.text.includes('2U'),'multi-word search across location and name: '+q);
  }
  ok(!(await anon('/connect/sign-cafe/?q='+encodeURIComponent('大阪 unmatched-token-xyz'))).text.includes('class="dn-cafe-row"'),'all search words are required');
  ok(r.text.includes('data-pref-regions=')&&r.text.includes('cafe-search.js'),'region enhancement uses the canonical prefecture map');
  ok(r.text.includes('dn-cafe-theme')&&r.text.includes('営業時間・営業日'),'autumn sortable table');
  ok(!r.text.match(/<thead>[\s\S]*?<\/thead>/)[0].includes('確認日'),'verification date absent from table headers');
  const order=t=>[...t.matchAll(/class="dn-cafe-row" data-slug="([^"]+)"/g)].map(m=>m[1]);
  const asc=await anon('/connect/sign-cafe/?sort=name&dir=asc');
  const desc=await anon('/connect/sign-cafe/?sort=name&dir=desc');
  ok(JSON.stringify(order(asc.text))===JSON.stringify(order(desc.text).reverse()),'server sorting reverses rows');
  const area=await anon('/connect/sign-cafe/?sort=region');
  ok(order(area.text).at(-1)==='yubicchi','geographic region ordering');
  r=await anon('/connect/sign-cafe/?q=大阪&sort=type&dir=desc');
  ok(order(r.text).length===3&&r.text.includes('q=%E5%A4%A7%E9%98%AA'),'sorting preserves search');
  ok(order((await anon('/connect/sign-cafe/')).text).length===19,'19 listings include explicitly paused cafe');
  ok(order((await anon('/connect/sign-cafe/?history=1')).text).length===19,'19 including paused history');
  r=await anon('/connect/sign-cafe/hands-place/');
  ok(r.status===200&&r.text.includes('営業状況未確認')&&!r.text.includes('"@type":"Place"'),'unknown operation shown without confirmed Place schema');
  for(const path of ['/connect/sign-cafe/map','/connect/sign-cafe/map/','/connect/sign-cafe/map/index.html']){
    r=await anon(path+'?x=1&dn_client=codex');
    ok(r.status===301&&r.headers.get('location')==='/connect/sign-cafe/?dn_client=codex','retired map redirects directly and preserves verification label: '+path);
  }
  r=await anon('/connect/sign-cafe/map/?dn_client=visitor');
  ok(r.headers.get('location')==='/connect/sign-cafe/','unknown marker and old query are not forwarded');
  r=await anon('/connect/sign-cafe/map/data.json');
  ok(r.status===410&&r.headers.get('content-type').includes('application/json'),'retired map data is gone');
  ok(JSON.parse(r.text).error==='map-retired'&&!r.text.includes('spots'),'retired map data returns no coordinates');
  ok(!(await anon('/directory-sitemap.xml')).text.includes('/connect/sign-cafe/map/'),'retired map excluded from directory sitemap');
  r=await anon('/connect/sign-cafe/');
  ok(!r.text.includes('/connect/sign-cafe/map/')&&!r.text.includes('dn-result-map'),'domestic list has no retired map entry');
  r=await anon('/connect/sign-cafe/hands-place/');
  ok(r.status===200&&r.text.includes('地図・行き方を確認する')&&r.text.includes('google.com/maps'),'individual external directions remain available');
  ok(!(await anon('/connect/sign-cafe/?prefecture=奈良県')).text.includes('class="dn-cafe-row"'),'empty prefecture');
  ok((await anon('/connect/sign-cafe/biwako-wa/')).status===404,'pending details blocked');
  ok(!(await anon('/directory-sitemap.xml')).text.includes('biwako-wa'),'pending sitemap excluded');
  ok((await anon('/admin/',{action:'create_user'})).status===403,'CSRF rejected before mutation');
  r=await admin('/admin/');let csrf=token(r.text);
  r=await admin('/admin/',{csrf,action:'login',username:'testadmin',password:'wrong'});ok(r.status===401,'invalid login');
  r=await admin('/admin/',{csrf,action:'login',username:'testadmin',password:initial});ok(r.status===303,'valid login');
  r=await admin('/admin/');csrf=token(r.text);ok(r.text.includes('初期パスワードを変更'),'forced first change');
  ok((await admin('/admin/',{csrf,action:'settings',notification_email:'test@example.invalid'})).status===403,'bootstrap cannot configure');
  ok(r.text.includes('minlength="8"')&&r.text.includes('8文字以上'),'visible 8 character limit');
  for(const short of [next.slice(0,7),'あいうえおかき']){
    ok((await admin('/admin/',{csrf,action:'password',current_password:initial,new_password:short,confirm_password:short})).status===400,'password change rejects seven characters');
  }
  ok((await admin('/admin/',{csrf,action:'password',current_password:initial,new_password:'x'.repeat(129),confirm_password:'x'.repeat(129)})).status===400,'password byte maximum enforced');
  r=await admin('/admin/',{csrf,action:'password',current_password:initial,new_password:next,confirm_password:next});ok(r.status===303,'password changed');
  r=await admin('/admin/');csrf=token(r.text);
  const write=async(data)=>admin('/admin/',{csrf,...data});
  const fixture={action:'save_record',kind:'cafe',id:'',revision:'0',slug:'test-fixture',name:'検証専用<script>alert(1)</script>',country_code:'JP',country_name:'日本',prefecture:'東京都',city:'テスト市',address:'テスト住所',type:'recurring',publication:'pending',status:'unknown',verification_level:'pending',last_verified_at:'',verification_sources:'',timezone:'Asia/Tokyo'};
  ok((await write({...fixture,publication:'public'})).status===400,'cannot publish unverified');
  ok((await write({...fixture,slug:'map'})).status===400,'map route reserved');
  ok((await write({...fixture,coordinate_accuracy:'address_vicinity',latitude:'35',longitude:'139'})).status===400,'map coordinates require address source');
  ok((await write({...fixture,official_url:'javascript:alert(1)'})).status===400,'unsafe URL rejected');
  ok((await write({...fixture,verification_sources:'https://www.google.com/search?q=test'})).status===400,'search result URL rejected');
  ok((await write({...fixture,has_deaf_staff:'true'})).status===400,'v2 staff attribute requires published source');
  ok((await write({...fixture,shop_type:'invented'})).status===400,'v2 invalid shop type rejected');
  ok((await write({...fixture,last_researched_at:'2099-01-01'})).status===400,'v2 future verification rejected');
  ok((await write(fixture)).status===303,'draft created');
  r=await admin('/admin/?view=records&kind=cafe');const draft=r.text.match(/kind=cafe&id=([a-f0-9]{32})/)[1];
  ok((await anon('/connect/sign-cafe/test-fixture/')).status===404,'draft invisible');
  const publicFixture={...fixture,id:draft,revision:'1',publication:'public',status:'open',verification_level:'official',last_verified_at:new Date().toISOString().slice(0,10),verification_sources:'https://example.org/verified',shop_type:'recurring_popup',confirmation_status:'confirmed',recurrence:'毎月第3月曜日',has_deaf_staff:'true',attribute_sources:'https://example.org/verified'};
  ok((await write(publicFixture)).status===303,'verified record published');
  r=await anon('/connect/sign-cafe/test-fixture/');ok(r.status===200&&r.text.includes('&lt;script&gt;'),'stored XSS escaped');ok(!r.text.includes('"@type":"CafeOrCoffeeShop"'),'recurring not a fictitious restaurant');
  ok((await anon('/connect/sign-cafe/?has_deaf_staff=1')).text.includes('test-fixture'),'v2 confirmed staff filter');
  ok(!(await anon('/connect/sign-cafe/?has_deaf_staff=1')).text.includes('data-slug="knot"'),'v2 unknown staff excluded from filter');
  ok((await anon('/connect/sign-cafe/?shop_type=recurring_popup')).text.includes('毎月第3月曜日'),'v2 recurrence visible');
  ok(!(await anon('/connect/sign-cafe/?operator_type=municipality')).text.includes('data-slug="test-fixture"'),'v2 operator filter');
  const correction=await anon('/submit/?category=correction&record='+draft);
  ok(correction.status===200&&correction.text.includes('test-fixture')&&correction.text.includes('&lt;script&gt;'),'v2 correction context escaped');
  const v2edit=await admin('/admin/?view=edit&kind=cafe&id='+draft);
  ok(v2edit.text.includes('name="shop_type"')&&v2edit.text.includes('name="recurrence"')&&v2edit.text.includes('name="has_deaf_staff"'),'v2 management fields rendered');
  ok((await admin('/admin/?view=records&kind=cafe&freshness=12')).status===200,'v2 stale management filter');
  ok((await write(publicFixture)).status===409,'stale edit rejected');
  ok((await write({...publicFixture,revision:'2',publication:'deleted'})).status===303,'soft delete');
  ok((await anon('/connect/sign-cafe/test-fixture/')).status===404,'deleted hidden');
  ok((await write({...publicFixture,revision:'3',status:'closed'})).status===303,'restore as closed');
  ok(!(await anon('/connect/sign-cafe/?q=検証専用')).text.includes('class="dn-cafe-row"'),'closed hidden by default');
  ok((await anon('/connect/sign-cafe/?history=1&q=検証専用')).text.includes('class="dn-cafe-row"'),'closed retained');
  const editorPw=randomBytes(18).toString('hex');
  ok((await write({action:'create_user',current_password:next,username:'shortuser',new_password:next.slice(0,7),role:'editor'})).status===400,'ID creation rejects seven characters');
  ok((await write({action:'create_user',current_password:next,username:'eightuser',new_password:next,role:'editor'})).status===303,'ID creation accepts eight characters');
  ok((await write({action:'create_user',current_password:next,username:'testeditor',new_password:editorPw,role:'editor'})).status===303,'create editor ID');
  r=await editor('/admin/');let ec=token(r.text);await editor('/admin/',{csrf:ec,action:'login',username:'testeditor',password:editorPw});r=await editor('/admin/');ec=token(r.text);
  await editor('/admin/',{csrf:ec,action:'password',current_password:editorPw,new_password:next+'e',confirm_password:next+'e'});r=await editor('/admin/');ec=token(r.text);
  ok((await editor('/admin/?view=users')).status===403,'editor cannot inspect accounts');
  ok((await editor('/admin/',{csrf:ec,action:'create_user',username:'forbidden',new_password:next,role:'admin'})).status===403,'editor cannot create admin');
  r=await anon('/submit/');const sc=token(r.text);await new Promise(r=>setTimeout(r,3200));
  const submission={action:'submit',csrf:sc,category:'cafe',report_type:'move',name:'手話カフェ2U',country_code:'JP',prefecture:'大阪府',city:'大阪市',email:'private@example.invalid',submitter:'非公開投稿者',consent:'1'};
  ok((await anon('/submit/',{...submission,website_confirm:'bot'})).status===400,'honeypot');
  ok((await anon('/submit/',{...submission,email:'x\r\nBcc: target@example.com'})).status===400,'email header injection');
  ok((await anon('/submit/',submission)).status===303,'submission saved');
  r=await anon('/submit/?received=1');ok(r.text.includes('すでに掲載されている可能性'),'duplicate warning but correction accepted');
  r=await admin('/admin/');const sid=r.text.match(/view=submission&id=([a-f0-9]{32})/)[1];
  r=await admin('/admin/?view=submission&id='+sid);ok(r.text.includes('private@example.invalid'),'admin receives private contact');
  ok(!(await anon('/connect/sign-cafe/')).text.includes('private@example.invalid'),'contact never public');
  ok((await anon('/admin/?view=submission&id='+sid)).text.includes('管理画面にログイン'),'unauthenticated submission blocked');
  r=await admin('/admin/?view=edit&kind=cafe&submission='+sid);ok(r.status===200,'submission review form');
  ok((await write({...publicFixture,revision:'4',submission:sid,submission_revision:'1',submission_status:'approved'})).status===303,'approve into existing record');
  r=await admin('/admin/?view=submission&id='+sid);ok(r.text.includes('approved'),'submission approved');
  const store={...fixture,kind:'store',slug:'test-store',name:'検証用店舗',publication:'public',status:'open',verification_level:'official',last_verified_at:new Date().toISOString().slice(0,10),verification_sources:'https://example.org/store',type:'special'};
  ok((await write(store)).status===303,'store CRUD');r=await admin('/admin/?view=records&kind=store');const storeId=r.text.match(/kind=store&id=([a-f0-9]{32})/)[1];
  const event={action:'save_record',kind:'event',slug:'test-event',id:'',revision:'0',name:'検証用開催',store_id:storeId,publication:'public',status:'scheduled',verification_level:'official',confidence:'official',event_date:'2020-01-01',start_time:'10:00',end_time:'12:00',timezone:'Asia/Tokyo',last_verified_at:new Date().toISOString().slice(0,10),verification_sources:'https://example.org/event'};
  ok((await write(event)).status===303,'event CRUD');r=await anon('/connect/sign-cafe/starbucks/test-event/');ok(r.status===200&&r.text.includes('EventScheduled'),'confirmed Event structured data');
  for(const path of ['/connect/sign-cafe/starbucks/','/connect/sign-cafe/starbucks','/connect/sign-cafe/starbucks/index.html'])ok((await anon(path)).status===410,'retired hub '+path);
  ok(!(await anon('/directory-sitemap.xml')).text.includes('<loc>https://deafnavi.com/connect/sign-cafe/starbucks/</loc>'),'retired hub not in sitemap');
  // Contacts share submission safeguards but can never be converted into public records.
  const resetLimits=()=>spawnSync('php',['-r',`require 'server/core.php';query('DELETE FROM limits');`],{cwd:root,env,encoding:'utf8'});
  resetLimits();
  for(const path of ['/connect/sign-cafe/','/connect/sign-cafe/overseas/']){
    const page=await anon(path);ok(page.text.includes('運営者が個人で調べ')&&page.text.includes('name="form_kind" value="cafe_contact"'),'notice and real contact form '+path);
    ok(!page.text.includes('href="/connect/sign-cafe/starbucks/"'),'removed hub navigation '+path);
    const ids=[...page.text.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);ok(ids.length===new Set(ids).size,'contact controls have unique ids');
  }
  const contactPage=await anon('/submit/?form=contact&scope=overseas');const contactCsrf=token(contactPage.text);
  const siteContact=await anon('/submit/?form=contact&scope=site');
  ok(siteContact.text.includes('name="contact_scope" value="site"')&&siteContact.text.includes('https://deafnavi.com/about.html'),'site uses shared contact handler and its own context');
  ok(contactPage.text.includes('https://deafnavi.com/connect/sign-cafe/overseas/'),'contact page context');
  await new Promise(r=>setTimeout(r,3200));
  const contact={form_kind:'cafe_contact',contact_scope:'site',category:'removal',name:'お問い合わせ検証',private_message:'PRIVATE_CONTACT_SENTINEL<script>not public</script> https://127.0.0.1/private-link',email:'contact@example.invalid',source_url:'https://deafnavi.com/connect/sign-cafe/knot/',consent:'1',csrf:contactCsrf};
  ok((await anon('/submit/',{...contact,csrf:'invalid'})).status===403,'contact CSRF rejection');
  for(const bad of [{private_message:''},{source_url:'javascript:alert(1)'},{email:'bad address'},{category:'invented'},{website_confirm:'bot'},{consent:'0'}]){resetLimits();ok((await anon('/submit/',{...contact,...bad})).status===400,'invalid contact rejected');}
  resetLimits();ok((await anon('/submit/',contact)).status===303,'contact saved without country or city');
  ok((await anon('/submit/?received=1')).text.includes('お問い合わせを受け付けました'),'contact receipt');
  const contactState=JSON.parse(spawnSync('php',['-r',`require 'server/core.php';$r=query("SELECT * FROM submissions WHERE json_extract(payload,'$.form_kind')='cafe_contact'")->fetch();echo json(['id'=>$r['id'],'payload'=>json_decode($r['payload'],true),'outbox'=>(int)query('SELECT count(*) FROM outbox WHERE submission_id=?',[$r['id']])->fetchColumn()]);`],{cwd:root,env,encoding:'utf8'}).stdout);
  ok(contactState.outbox===1&&contactState.payload.private_message===contact.private_message,'contact and notification queued atomically');
  ok(contactState.payload.url_screening.counts.high===1,'URL screening saved before queuing notification');
  const queuedMail=JSON.parse(spawnSync('php',['-r',`require 'server/core.php';require 'server/mail.php';$r=query("SELECT * FROM submissions WHERE json_extract(payload,'$.form_kind')='cafe_contact'")->fetch();echo json(submission_notification($r['id'],json_decode($r['payload'],true)));`],{cwd:root,env,encoding:'utf8'}).stdout);
  ok(queuedMail.body.includes('PRIVATE_CONTACT_SENTINEL<script>not public</script>')&&queuedMail.body.includes('contact@example.invalid'),'queued contact can be understood in plaintext email');
  ok(!queuedMail.body.includes('https://127.0.0.1')&&queuedMail.body.includes('https[:]／／127[.]0[.]0[.]1／private-link')&&queuedMail.body.includes('内部・予約IPアドレスです'),'queued contact URL defanged with individual risk reason');
  ok((await admin('/admin/?view=settings')).text.includes('お問い合わせの通知メールには件名・本文・お名前・返信先とURL検査結果'),'notification settings describe contact forwarding');
  ok(!('description' in contactState.payload)&&!('notes' in contactState.payload),'contact body is not a publication field');
  const contactId=contactState.id;
  const contactReview=await admin('/admin/?view=submission&id='+contactId);ok(contactReview.text.includes('&lt;script&gt;')&&!contactReview.text.includes('正式データへ反映'),'private contact review escapes and has no publish path');
  ok((await admin('/admin/?view=edit&kind=cafe&submission='+contactId)).status===400,'contact GET conversion rejected');
  ok((await write({...publicFixture,revision:'5',submission:contactId,submission_revision:'1',submission_status:'approved'})).status===400,'contact POST conversion rejected');
  ok(!(await anon('/connect/sign-cafe/')).text.includes('PRIVATE_CONTACT_SENTINEL'),'contact never public');
  ok((await write({action:'review',id:contactId,revision:'1',status:'approved'})).status===303,'contact can be marked handled without publishing');
  ok((await write({action:'redact_submission',id:contactId,revision:'2',confirm:'1'})).status===303,'contact private fields can be erased');
  const redacted=await admin('/admin/?view=submission&id='+contactId);ok(!redacted.text.includes('PRIVATE_CONTACT_SENTINEL')&&!redacted.text.includes('contact@example.invalid'),'contact redaction includes body and email');
  ok(!redacted.text.includes('private-link'),'redaction also removes URL screening copies');
  const redactedMail=spawnSync('php',['-r',`require 'server/core.php';require 'server/mail.php';$r=query("SELECT * FROM submissions WHERE json_extract(payload,'$.form_kind')='cafe_contact'")->fetch();echo json(submission_notification($r['id'],json_decode($r['payload'],true)));`],{cwd:root,env,encoding:'utf8'}).stdout;
  ok(!redactedMail.includes('PRIVATE_CONTACT_SENTINEL')&&!redactedMail.includes('private-link')&&!redactedMail.includes('contact@example.invalid'),'pending notification cannot resurrect redacted fields');
  const mail=spawnSync('php',['server/cli.php','mail'],{cwd:root,env,encoding:'utf8'});ok(mail.stdout.includes('MAIL_NOT_CONFIGURED'),'unconfigured mail never reported sent');
  const bulk=spawnSync('php',['-r',`require 'server/core.php';$p=json_decode(record('knot')['payload'],true);for($i=1;$i<=30;$i++){$p['slug']='pagination-'.sprintf('%02d',$i);$p['name']='ページ分割検証'.sprintf('%02d',$i);save_record($p,'cafe','pagination-'.$i,0);}`],{cwd:root,env,encoding:'utf8'});
  ok(bulk.status===0,'pagination fixture inserted');
  const paged=await anon('/connect/sign-cafe/?q=ページ分割検証');
  ok(order(paged.text).length===24&&paged.text.includes('全30件中 1〜24件'),'pagination first page and total');
  ok(order((await anon('/connect/sign-cafe/?q=ページ分割検証&page=2')).text).length===6,'pagination second page');
  const sorted=await anon('/connect/sign-cafe/?q=ページ分割検証&sort=name&dir=desc&view=table');
  ok(order(sorted.text)[0]==='pagination-30'&&sorted.text.includes('data-server-sort="1"'),'server sorts full set before pagination');
  const check=spawnSync('php',['server/cli.php','check'],{cwd:root,env,encoding:'utf8'});ok(check.status===0&&JSON.parse(check.stdout).integrity==='ok','SQLite integrity');
  r=await admin('/admin/');csrf=token(r.text);await write({action:'logout'});ok((await admin('/admin/')).text.includes('管理画面にログイン'),'logout');
  // Clear POST token rotates; use repeated failed credentials to prove IP rate limiting.
  r=await anon('/admin/');const lc=token(r.text);let last;
  for(let i=0;i<12;i++)last=await anon('/admin/',{csrf:lc,action:'login',username:'none',password:'wrong'});
  ok(last.status===429,'login rate limit');
  ok(!/Fatal error|Warning:|Uncaught/.test(errors),'no PHP runtime warnings');
  console.log(JSON.stringify({result:'DIRECTORY_HTTP_TESTS_OK',checks,dataDirectory:dir}));
} finally {server.kill();}

// Exercise the app's public projection in the same CI/deployment regression gate.
await import('./app-directory.integration.mjs');
