import test from 'node:test';
import { selectedDay, weekdayGroups } from '../src/assets/sign-circles.js';
import assert from 'node:assert/strict';
import { blocks, mapPaths, blockOf, checkedSlots, loadSlots } from '../src/sign-circles.mjs';
import { renderSignCircles } from '../src/templates/sign-circles.mjs';
import { renderSiteNav } from '../src/templates/partials.mjs';
import { renderEventsPage } from '../src/templates/events.mjs';
import { WEB_PREFECTURES } from '../config/regions.mjs';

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
  for (const pref of blocks.find(b=>b.id==='kinki').prefs) assert.ok(rows.some(s=>s.pref===pref));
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

test('exclude unverified fields, duplicate slots, invalid dates, times, contacts and unsafe sources',()=>{
  const sample={name:'例',city:'奈良市',pref:'奈良県',venue:null,days:[],when:'不定期',source:'市の公表資料',checked:'2026-12-15',url:'https://example.org/'};
  assert.equal(checkedSlots([sample]).length,1);
  for (const patch of [{pref:'不明'},{checked:'2026-02-31'},{days:[0]},{start:'25:00'},{start:'13:00',end:'10:00'},{source:''},{url:'javascript:void(0)'},{contact:'非公開'},{note:'090-1234-5678'},{note:'name@example.org'}]) {
    assert.throws(()=>checkedSlots([{...sample,...patch}]));
  }
  assert.throws(()=>checkedSlots([sample,sample]));
  assert.match(renderSignCircles(checkedSlots([{...sample,when:'金曜の夜'}])),/data-time="night"/);
});
