import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appEventSnapshot} from '../src/lib/app-events.mjs';
import {publicEventSnapshot,validEvent} from '../src/lib/events.mjs';
const raw=JSON.parse(readFileSync(new URL('../docs/events.json',import.meta.url)));

test('web feed omits internal review notes without changing conditions or freshness',()=>{
  const item={...raw.events[0],reviewNote:'internal review',thumbnailReviewNote:'internal image decision',thumbnailNote:'internal fetch',futurePrivateMemo:'private',informationNotes:{signup:'主催者の案内をご確認ください'}};
  const source={checkedAt:raw.checkedAt,events:[item]};
  const result=publicEventSnapshot(source),event=result.events[0];
  for(const key of ['reviewNote','thumbnailReviewNote','thumbnailNote','futurePrivateMemo'])assert.equal(event[key],undefined);
  for(const key of ['id','status','verifiedAt','verification','evidenceHash','time','fee','target','sourceUrl','informationNotes'])assert.deepEqual(event[key],item[key]);
  assert.equal(result.checkedAt,source.checkedAt);assert.equal(source.events[0].reviewNote,'internal review');
  assert.ok(validEvent(event));assert.equal(appEventSnapshot(result).events.length,1);
});

test('generated web event feed contains no internal review notes',()=>{
  for(const e of raw.events)for(const key of ['reviewNote','thumbnailReviewNote','thumbnailNote'])assert.equal(e[key],undefined,`${e.id}: ${key}`);
});
test('app events project confirmed public fields without internal evidence',()=>{
  const result=appEventSnapshot(raw);
  assert.equal(result.generatedAt,raw.checkedAt);
  assert.ok(result.events.length>0);
  for(const e of result.events){assert.ok(e.validUntil&&e.webUrl);assert.equal(e.reviewNote,undefined);assert.equal(e.evidenceHash,undefined);}
});
test('empty and invalid event snapshots do not resurrect listings',()=>{
  assert.deepEqual(appEventSnapshot({checkedAt:'2026-10-28T00:00:00Z',events:[]}).events,[]);
  assert.deepEqual(appEventSnapshot({checkedAt:'2026-10-28T00:00:00Z',events:[{...raw.events[0],venue:''}]}).events,[]);
});

test('retained calendar entry exposes the real review deadline and no private data',()=>{
 const e={...raw.events[0],status:'announced',startDate:'2099-12-30',endDate:'2099-12-30',verifiedAt:'2026-01-01T00:00:00Z',verification:'needs_review',listingRetained:true};
 const web=publicEventSnapshot({events:[e]});
 const [app]=appEventSnapshot(web).events;
 assert.equal(web.events[0].listingRetained,true);
 assert.equal(app.period,'upcoming');assert.equal(app.verification,'needs_review');
 assert.equal(app.verifiedAt,e.verifiedAt);assert.equal(app.validUntil,'2026-01-03T00:00:00.000Z');
 assert.equal(app.evidenceHash,undefined);
});
