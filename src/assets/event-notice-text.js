export const methods = ['手話通訳', '字幕', '要約筆記'];
export const scenes = ['受付', '開会・あいさつ', '本編・演目', '質疑応答', '交流会'];
export const conditions = {
  available: '利用できます',
  request: '事前連絡が必要です',
  pending: '調整中です',
  unavailable: '対応していません',
};

export function dateLabel(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) return '';
  return year + '年' + month + '月' + day + '日（' + '日月火水木金土'[date.getUTCDay()] + '）';
}

export function composeNotice(input) {
  const issues = [];
  const sections = [];
  const seen = new Map();
  const support = [];
  let requiresContact = false;
  if (input.title.trim()) sections.push(input.title.trim());
  const details = [];
  if (input.date) details.push('開催日　' + dateLabel(input.date) + (input.time ? ' ' + input.time + '開始' : ''));
  if (input.time && !input.date) issues.push('開催時刻を入れた場合は開催日も入力してください。');
  if (input.venue.trim()) details.push('会場　' + input.venue.trim());
  if (details.length) sections.push(details.join('\n'));

  for (const row of input.rows) {
    const places = [...new Set(row.scenes.map(scene => scene.trim()).filter(Boolean))];
    if (!places.length && !row.condition) continue;
    if (!places.length || !Object.hasOwn(conditions, row.condition)) {
      issues.push(row.method + 'の場面と対応状況を両方入力してください。');
      continue;
    }
    for (const scene of places) {
      const key = JSON.stringify([row.method, scene]);
      if (seen.has(key)) issues.push(row.method + 'の「' + scene + '」が重複しています。条件を一つにまとめてください。');
      seen.set(key, true);
    }
    requiresContact ||= row.condition === 'request';
    support.push('・' + row.method + '（' + places.join('、') + '）　' + conditions[row.condition] + '。');
  }
  if (support.length) sections.push(['【情報保障】', ...support].join('\n'));

  const deadlines = [];
  for (const [field, label] of [['general', '一般の参加申込'], ['accommodation', '配慮希望者の連絡']]) {
    const { mode, date, time, contact } = input[field];
    const cleanContact = contact.trim();
    if (mode === 'date') {
      if (!date) issues.push(label + '期限の日付を入力してください。');
      if (date) deadlines.push(label + (field === 'general' ? '締切　' : '期限　') + dateLabel(date) + (time ? ' ' + time : ''));
    } else if (mode === 'undecided') {
      deadlines.push(label + '期限　未定');
    } else if (mode === 'none') {
      deadlines.push(field === 'general' ? '一般の参加申込　事前申込は不要です。' : '配慮希望者の連絡　期限の指定はありません。');
    }
    if (cleanContact && !(field === 'general' && mode === 'none')) {
      deadlines.push((field === 'general' ? '一般の申込方法　' : '配慮の連絡先・連絡方法　') + cleanContact);
    }
  }
  if (requiresContact && (!input.accommodation.mode || !input.accommodation.contact.trim())) {
    issues.push('事前連絡が必要な対応があります。配慮の連絡期限（未定も可）と連絡方法を入力してください。');
  }
  if (deadlines.length) sections.push(deadlines.join('\n'));
  return { text: sections.join('\n\n'), issues: [...new Set(issues)] };
}
