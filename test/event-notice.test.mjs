import test from 'node:test';
import assert from 'node:assert/strict';
import { composeNotice } from '../src/assets/event-notice-text.js';
import { renderEventNoticePage } from '../src/templates/event-notice.mjs';

function sample() {
  const emptyDeadline = () => ({ mode: '', date: '', time: '', contact: '' });
  return { title: '', venue: '', date: '', time: '', rows: [], general: emptyDeadline(), accommodation: emptyDeadline() };
}

test('no default promises or inferred application status', () => {
  const notice = sample();
  assert.deepEqual(composeNotice(notice), { text: '', issues: [] });
  notice.accommodation = { mode: 'date', date: '2026-11-29', time: '', contact: '' };
  assert.deepEqual(composeNotice(notice), { text: '配慮希望者の連絡期限　2026年11月29日（日）', issues: [] });
});

test('conditions apply only to the named scene and the two deadlines remain independent', () => {
  const notice = sample();
  notice.rows = [
    { method: '手話通訳', scenes: ['開会・あいさつ'], condition: 'available' },
    { method: '手話通訳', scenes: ['交流会'], condition: 'request' },
    { method: '字幕', scenes: ['質疑応答'], condition: 'pending' },
    { method: '要約筆記', scenes: ['本編・演目'], condition: 'available' },
  ];
  notice.general = { mode: 'date', date: '2027-01-08', time: '17:00', contact: '' };
  notice.accommodation = { mode: 'date', date: '2026-12-25', time: '', contact: '申込フォームの配慮欄' };
  const { text, issues } = composeNotice(notice);
  assert.deepEqual(issues, []);
  assert.match(text, /手話通訳（開会・あいさつ）　利用できます。/);
  assert.match(text, /手話通訳（交流会）　事前連絡が必要です。/);
  assert.match(text, /字幕（質疑応答）　調整中です。/);
  assert.match(text, /要約筆記（本編・演目）　利用できます。/);
  assert.match(text, /一般の参加申込締切　2027年1月8日（金） 17:00\n配慮希望者の連絡期限　2026年12月25日（金）\n/);
  assert.doesNotMatch(text, /全編|受付終了|23:59/);
});

test('incomplete, overlapping or contradictory support rows are flagged before copying', () => {
  const notice = sample();
  notice.rows.push({ method: '字幕', scenes: [], condition: 'available' });
  assert.ok(composeNotice(notice).issues.length);
  notice.rows[0].scenes = ['本編・演目'];
  notice.rows.push({ ...notice.rows[0], condition: 'unavailable' });
  assert.match(composeNotice(notice).issues[0], /重複/);
  notice.rows = [{ method: '手話通訳', scenes: ['交流会'], condition: 'request' }];
  assert.match(composeNotice(notice).issues[0], /連絡方法/);
  notice.accommodation = { mode: 'undecided', contact: '文字チャット', date: '', time: '' };
  assert.deepEqual(composeNotice(notice).issues, []);
});

test('changing the deadline choice omits stale date and time', () => {
  const notice = sample();
  notice.general = { mode: 'none', date: '2026-11-29', time: '12:00', contact: '以前の申込フォーム' };
  assert.equal(composeNotice(notice).text, '一般の参加申込　事前申込は不要です。');
  assert.match(renderEventNoticePage(), /<textarea id="notice-output"[^>]*readonly/);
});
