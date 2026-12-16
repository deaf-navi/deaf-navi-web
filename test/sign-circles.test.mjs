import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SITE_URL } from '../config/site.mjs';
import { selectedDay, weekdayGroups, sortByStart, acrossPrefectures, resolveArea, renderSlot } from '../src/assets/sign-circles.js';
import assert from 'node:assert/strict';
import { districts, districtOf } from '../src/sign-circle-districts.mjs';
import { blocks, mapPaths, blockOf, checkedSlots, circleAreas, circleRoot, loadSlots } from '../src/sign-circles.mjs';
import { renderSignCircles } from '../src/templates/sign-circles.mjs';
import { renderSiteNav } from '../src/templates/partials.mjs';
import { renderEventsPage } from '../src/templates/events.mjs';
import { WEB_PREFECTURES } from '../config/regions.mjs';

test('prefecture pages expose every source slot once, with crawlable paging and canonical, unique metadata',()=>{
  const read=path=>readFileSync(new URL('../docs'+path,import.meta.url),'utf8');
  const rows=loadSlots(),areas=circleAreas(rows);
  const root=read(circleRoot+'index.html'),xml=read('/sitemap.xml'),map=read('/sitemap.html');
  const all=JSON.parse(root.match(/<script id="sc-directory" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  const titles=new Set(),descriptions=new Set(),found=[],published=[circleRoot];
  const paths=[...xml.matchAll(/<loc>https:\/\/deafnavi\.com(\/connect\/sign-circle\/[^<]*)<\/loc>/g)].map(m=>m[1]);
  function check(html,path,count) {
    const url=new URL(path,SITE_URL).href;
    const title=html.match(/<title>([^<]+)<\/title>/)[1];
    assert.match(html.match(/<h1>[\s\S]*?<\/h1>/)[0],/手話サークル/);
    const desc=html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(!titles.has(title)&&!descriptions.has(desc),path);
    titles.add(title);descriptions.add(desc);
    assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
    assert.ok(html.includes('rel="canonical" href="'+url+'"'));
    assert.ok(html.includes('property="og:url" content="'+url+'"'));
    assert.match(html,/<meta name="robots" content="index,follow/);
    const data=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(data['@type'],'CollectionPage');
    assert.equal(data.url,url);
    assert.equal(data.breadcrumb['@type'],'BreadcrumbList');
    assert.equal(data.breadcrumb.itemListElement.at(-1).item,url);
    assert.equal(data.mainEntity.numberOfItems,count);
    assert.equal(data.mainEntity.itemListElement.length,count);
    assert.ok(html.includes('property="og:image" content="'+data.image+'"'));
  }
  check(root,circleRoot,areas.length);
  for (const area of areas) {
    const {href,pages,pref,block}=area;
    assert.ok(root.includes('href="'+href+'"') && map.includes('href="'+href+'"'),pref);
    const ids=[];
    for (const [i,path] of pages.entries()) {
      const html=read(path+'index.html');
      const results=html.match(/<ul id="sc-list">([\s\S]*?)<\/ul>/)[1];
      const slots=[...results.matchAll(/<li data-slot="([a-f0-9]+)" data-prefecture="([^"]+)"/g)];
      assert.ok(slots.length>0 && slots.length<=30 && slots.every(m=>m[2]===pref),path);
      assert.equal((results.match(/参照日 <time datetime=/g)||[]).length,slots.length);
      if(i) assert.ok(html.includes('href="'+pages[i-1]+'#sc-results" rel="prev"'));
      if(i+1<pages.length) assert.ok(html.includes('href="'+pages[i+1]+'#sc-results" rel="next"'));
      assert.ok(html.includes('<title>'+pref+'の手話サークル一覧'));
      assert.ok(html.includes('property="og:image" content="'+SITE_URL+'circle-'+block+'.webp"'));
      check(html,path,slots.length);
      published.push(path);
      ids.push(...slots.map(m=>m[1]));
    }
    assert.deepEqual(ids,sortByStart(all.filter(s=>s.pref===pref)).map(s=>s.id));
    found.push(...ids);
  }
  assert.deepEqual(paths,published);
  assert.equal(new Set(paths).size,paths.length);
  assert.deepEqual(found.sort(),rows.map(s=>s.id).sort());
});

test('do not publish empty prefectures or claim a schedule when only a listing is known',()=>{
  const rows=loadSlots().slice(0,1).map(s=>({...s,days:[],when:null,start:null,end:null,venue:null}));
  const areas=circleAreas(rows);
  assert.equal(areas.length,1);
  assert.equal(areas[0].pages.length,1);
  assert.match(renderSignCircles(rows,areas,areas[0]),/<meta name="description" content="[^"]*日程や会場は主催者にご確認ください。"/);
  assert.deepEqual(circleAreas([]),[]);
});

test('weekday filters choose one radio and count each eligible slot once per day',()=>{
  assert.equal(selectedDay('3,4,5,6'),'3');
  assert.equal(selectedDay('invalid,7,1'),'7');
  assert.equal(selectedDay('8,0'),'');
  const records = [{days:[6,7]},{days:[6,6]},{days:[]}];
  const grouped = weekdayGroups(records);
  assert.deepEqual(grouped.map(g=>g.length),[3,0,0,0,0,0,2,1]);
  assert.deepEqual(grouped[7],[records[0]]);
  assert.deepEqual(grouped[0],records);
  const html = renderSignCircles();
  assert.equal((html.match(/type="radio" name="day"/g)||[]).length,8);
  assert.match(html,/name="day" value="" checked/);
  assert.equal((html.match(/name="day" value="[^"]*" checked/g)||[]).length,1);
});

test('mobile and desktop share a single set of map and schedule controls',()=>{
  const html = renderSignCircles([]);
  for (const id of ['sc-areas','sc-map','sc-conditions','sc-filters','sc-remember','sc-results']) {
    assert.equal(html.split('id="'+id+'"').length,2,id);
  }
  assert.match(html,/id="sc-conditions" tabindex="-1"/);
  const [time] = html.match(/<select name="time"[\s\S]*?<\/select>/g);
  const options = [...time.matchAll(/<option value="([^"]*)" data-short="([^"]+)">([^<]+)<\/option>/g)];
  assert.deepEqual(options.map(m=>m[1]),['','am','pm','night']);
  for (const [,key,short,full] of options) {
    assert.ok(short.length<full.length);
    if (key) assert.ok(full.startsWith(short.split(' ')[0]));
  }
});

test('the map covers all prefectures exactly once and matches regional search',()=>{
  assert.equal(blocks.length,9);
  const prefectures=blocks.flatMap(b=>b.prefs);
  assert.equal(prefectures.length,47);
  assert.equal(blockOf.size,47);
  assert.deepEqual(new Set(prefectures),new Set(Object.keys(mapPaths)));
  for (const d of Object.values(mapPaths)) assert.match(d,/^[MLZ0-9. \-]+$/);
  assert.deepEqual(blocks.find(b=>b.id==='kinki').prefs,['滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県']);
  assert.deepEqual(blocks.find(b=>b.id==='tokai').prefs,['岐阜県','静岡県','愛知県','三重県']);
  assert.deepEqual(blocks.find(b=>b.id==='hokushinetsu').prefs,['新潟県','富山県','石川県','福井県','長野県']);
  assert.equal(blockOf.get('山梨県'),'kanto');
  const events=renderEventsPage({events:[]});
  for(const p of WEB_PREFECTURES) if(['kanto','hokushinetsu','tokai','kinki'].includes(p.region)) {
    assert.equal(p.region,blockOf.get(p.name));
    assert.match(events,new RegExp(`data-region="${p.region}"[^>]*>${p.name}</option>`));
  }
});

test('menu order, regional sources, corrections and accessible no-script fallback',()=>{
  for (const newsHref of ['/','./','../index.html','../../index-dev.html']) {
    const nav=renderSiteNav({newsHref});
    assert.ok(nav.includes('href="'+newsHref.replace(/index(?:-dev)?\.html$/,'')+'connect/sign-circle/"'));
    assert.match(nav,/手話カフェ[\s\S]+手話サークル[\s\S]+読みもの/);
  }
  const rows=loadSlots();
  for (const pref of blockOf.keys()) assert.ok(rows.some(s=>s.pref===pref));
  const html=renderSignCircles(rows);
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal((html.match(/data-slot=/g)||[]).length,rows.length);
  assert.equal((html.match(/参照日 <time datetime=/g)||[]).length,rows.length);
  assert.equal((html.match(/data-area=/g)||[]).length,47);
  assert.match(html,/個人で作成した非公式/);
  assert.match(html,/\/submit\/\?form=contact&amp;scope=site#contact/);
  assert.match(html,/aria-current="page"><span>手話サークル/);
  assert.doesNotMatch(html,/href="(?:tel:|mailto:|javascript:|undefined)/);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
});

test('a saved prefecture selects its block unless a valid URL overrides it',()=>{
  const open = (home='',query='') => resolveArea(new URLSearchParams(query),home,blockOf);
  assert.deepEqual(open(),{block:'kanto',pref:''});
  assert.deepEqual(open('removed','region=unknown&pref=unknown'),open());
  for (const b of blocks) {
    assert.deepEqual(open(b.id),{block:b.id,pref:''});
    for (const pref of b.prefs) {
      assert.deepEqual(open(pref),{block:b.id,pref});
      assert.deepEqual(open('kanto','pref='+pref+'&region=all'),open(pref));
      assert.deepEqual(open(pref,'region=all'),{block:'',pref:''});
      assert.deepEqual(open(pref,'region=kanto'),open());
    }
  }
});

test('districts cover the Hokkaido and Tokyo listings and never cross prefectures',()=>{
  const rows = loadSlots();
  const local = rows.filter(s=>s.pref==='北海道'||s.pref==='東京都');
  const html = renderSignCircles(rows);
  const entries = JSON.parse(html.match(/<script id="sc-directory" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(entries.filter(s=>s.district).map(s=>s.id),local.map(s=>s.id));
  assert.equal(new Set(districts.map(d=>d.id)).size,6);
  for (const {id,pref} of districts) {
    const matching=entries.filter(s=>s.district===id);
    assert.ok(matching.length && matching.every(s=>s.pref===pref));
    assert.ok(html.includes('data-district="'+id+'" data-parent="'+pref+'"'));
    assert.ok(html.includes('<option value="'+id+'" aria-label='));
    assert.equal(weekdayGroups(matching)[0].length,matching.length);
  }
  const examples={
    doou:['札幌市北区','小樽市','岩見沢市','苫小牧市','登別市','室蘭市','日高町'],
    donan:['函館市','北斗市','江差町'],
    dohoku:['旭川市','士別市','留萌市','稚内市'],
    doto:['釧路市','釧路町','北見市','帯広市','中標津町','根室市'],
    'tokyo-23':['新宿区','北区','江戸川区'],
    'tokyo-other':['八王子市','西東京市','奥多摩町','小笠原村']
  };
  for(const {id,pref} of districts) for(const city of examples[id]) assert.equal(districtOf(pref,city),id);
  for(const [pref,city] of [['東京都',null],['東京都','不明'],['東京都','札幌市北区'],['北海道','北区'],['大阪府','北区']]) {
    assert.equal(districtOf(pref,city),undefined);
  }
});

test('district links and saved areas agree with their parent and preserve broader links',()=>{
  const parents=new Map(districts.map(d=>[d.id,d.pref]));
  const open=(query,home='')=>resolveArea(new URLSearchParams(query),home,blockOf,parents);
  for(const {id,pref} of districts) {
    const block=blockOf.get(pref);
    const choice={block,pref,district:id};
    assert.deepEqual(open('',id),choice);
    assert.deepEqual(open('area='+id,'kinki'),choice);
    assert.deepEqual(open('region='+block+'&pref='+pref+'&area='+id,'奈良県'),choice);
    assert.deepEqual(open('pref='+pref,id),{block,pref});
    assert.deepEqual(open('region='+block,id),{block,pref:''});
    assert.deepEqual(open('region=all',id),{block:'',pref:''});
    assert.deepEqual(open('pref=奈良県&area='+id,id),{block:'kinki',pref:'奈良県'});
  }
  assert.deepEqual(open('region=hokkaido&area=tokyo-23'),{block:'hokkaido',pref:''});
  assert.deepEqual(open('pref=東京都&area=invalid'),{block:'kanto',pref:'東京都'});
  assert.deepEqual(open('area=__proto__','missing'),{block:'kanto',pref:''});
});

test('order by start time, with imprecise times last in their period and unknowns last overall',()=>{
  const items=[
    {id:'unknown',time:''}, {id:'pm',time:'pm'}, {id:'am',time:'am'},
    {id:'noon',time:'pm',start:'12:00'}, {id:'early',time:'am',start:'09:00'},
    {id:'night',time:'night'}, {id:'evening',time:'night',start:'17:00'},
    {id:'later',time:'am',start:'09:30'}, {id:'late',time:'night',start:'20:00'},
    {id:'same',time:'am',start:'09:30'}, {id:'beforeFive',time:'pm',start:'16:59'},
  ];
  const ids=order=>sortByStart(items,order).map(s=>s.id);
  assert.deepEqual(ids(),['early','later','same','am','noon','beforeFive','pm','evening','late','night','unknown']);
  assert.deepEqual(ids('desc'),['late','evening','night','beforeFive','noon','pm','later','same','early','am','unknown']);
  assert.deepEqual(ids('invalid'),ids());
  assert.equal(items[0].id,'unknown');
  assert.deepEqual(sortByStart([]),[]);
});

test('apply time order to the full result set before paging and to the no-script list',()=>{
  const html=renderSignCircles();
  const rows=JSON.parse(html.match(/<script id="sc-directory" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal((html.match(/name="sort" form="sc-filters"/g)||[]).length,2);
  assert.match(html,/name="sort" form="sc-filters" value="asc" checked/);
  const fallbackIds=[...html.matchAll(/data-slot="([0-9a-f]+)"/g)].map(m=>m[1]);
  const expected=[...blockOf.keys()].flatMap(p=>sortByStart(rows.filter(s=>s.pref===p)));
  assert.deepEqual(fallbackIds,expected.map(s=>s.id));
  for (const order of ['asc','desc']) {
    const sorted=sortByStart(acrossPrefectures(rows),order);
    const times=sorted.map(s=>s.start).filter(Boolean);
    const chronological=[...times].sort();
    assert.deepEqual(times,order==='asc'?chronological:chronological.reverse());
    assert.equal(new Set(sorted.map(s=>s.id)).size,rows.length);
    assert.ok(sorted.slice(sorted.filter(s=>s.time).length).every(s=>!s.time));
  }
});

test('show different prefectures on page one and include every matching slot once',()=>{
  const rows = JSON.parse(renderSignCircles().match(/<script id="sc-directory" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  for (const b of blocks) {
    const group = rows.filter(s=>s.block===b.id);
    const sorted = sortByStart(acrossPrefectures(group));
    assert.equal(sorted.length,group.length);
    assert.deepEqual(new Set(sorted),new Set(group));
    assert.ok(sorted[0].start);
    if (b.id==='kanto') assert.deepEqual(new Set(sorted.slice(0,30).map(s=>s.pref)),new Set(b.prefs));
  }
});

test('directory data cannot close the script tag and old listings display a notice',()=>{
  const [entry] = checkedSlots([{pref:'山梨県',name:'</script><input>',days:[],source:'<公開元>',asOf:'2024-02',url:'https://example.org/',checked:'2026-12-15'}]);
  const page = renderSignCircles([entry]);
  const [row] = JSON.parse(page.match(/<script id="sc-directory" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(row.name,entry.name);
  const html = renderSlot(row,true);
  assert.match(html,/&lt;\/script&gt;&lt;input&gt;/);
  assert.match(html,/class="sc-note sc-old"/);
  assert.match(html,/aria-pressed="true"/);
  assert.doesNotMatch(html,/<input>|<公開元>|undefined|class="sc-route"/);
});

test('exclude unverified fields, duplicate slots, invalid dates, times, contacts and unsafe sources',()=>{
  const sample={name:'例',city:'奈良市',pref:'奈良県',venue:null,days:[],when:'不定期',source:'市の公表資料',checked:'2026-12-15',url:'https://example.org/'};
  assert.equal(checkedSlots([sample]).length,1);
  for (const patch of [{pref:'不明'},{checked:'2026-02-31'},{days:[0]},{start:'25:00'},{start:'13:00',end:'10:00'},{source:''},{url:'javascript:void(0)'},{contact:'非公開'},{note:'090-1234-5678'},{note:'name@example.org'}]) {
    assert.throws(()=>checkedSlots([{...sample,...patch}]));
  }
  assert.throws(()=>checkedSlots([sample,sample]));
  assert.match(renderSignCircles(checkedSlots([{...sample,when:'金曜の夜'}])),/data-time="night"/);
});
