/**
 * テキスト処理ユーティリティ（純関数のみ）。
 */

/** 範囲外の数値参照は空文字にする（例外で1フィード全件を失わないため） */
export function decodeCodePoint(code) {
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
}

export function decodeEntities(text) {
  return text
    .replace(/&#(\d+);/g, (_, n) => decodeCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => decodeCodePoint(parseInt(n, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ensp;/g, ' ')
    .replace(/&emsp;/g, ' ')
    .replace(/&thinsp;/g, ' ')
    .replace(/&hellip;/g, '...')
    .replace(/&mdash;/g, '-')
    .replace(/&ndash;/g, '-')
    .replace(/&laquo;/g, '"')
    .replace(/&raquo;/g, '"')
    .replace(/&lsquo;/g, "'")
    .replace(/&rsquo;/g, "'")
    .replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"')
    .replace(/&middot;/g, '・')
    .replace(/&amp;/g, '&'); // &amp; は最後（多重エンコード対応）
}

export function cleanHtml(text) {
  // 1) 多重エンコード対策: 変化しなくなるまで最大3回デコード（例: &amp;nbsp; -> &nbsp; -> 空白）
  let decoded = text;
  for (let i = 0; i < 3; i++) {
    const next = decodeEntities(decoded);
    if (next === decoded) break;
    decoded = next;
  }

  // 2) タグ除去・URL除去・残存する名前付きエンティティの除去・空白正規化
  return decoded
    .replace(/<[^>]*>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/&[a-zA-Z][a-zA-Z0-9]{1,20};/g, '') // デコード漏れのnamed entityを排除
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeForSearch(text) {
  return String(text).normalize('NFKC').toLowerCase();
}

/** Remove publisher labels only; preserve parentheses that are part of the story. */
export function cleanArticleTitle(title, sourceName = '') {
  let value = String(title ?? '').trim()
    .replace(/[０-９]/gu, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/^ニュース\s*::\s*/u, '');
  if (sourceName) {
    value = value.replace(new RegExp(`\\s+[-－―|｜]\\s*${escapeRegExp(sourceName)}$`, 'iu'), '').trim();
  }
  return value.replace(/\s*[（(](?:共同通信|時事通信)[）)]\s*$/u, '').replace(/\s+[–－―-]\s*$/u, '').trim();
}

export function normalizeTitleKey(title) {
  return cleanArticleTitle(title)
    .normalize('NFKC')
    .replace(/\s+[-－―]\s+[^-－―|｜]+$/u, '')
    .replace(/(20\d{2}|令和\d+)年\d{1,2}月\d{1,2}日(掲載)?/gu, '')
    .replace(/https?:\/\/\S+/gu, '')
    .replace(/[!！?？。、「」『』“”"'\s・…:：;；｜|【】［］\[\]（）()〈〉《》]/gu, '')
    .toLowerCase();
}

export function cleanSummaryText(summary, title, sourceName) {
  const cleaned = String(summary ?? '')
    .replace(/\s+The post[\s\S]*?first appeared on[\s\S]*$/i, '')
    .replace(/\s*(?:続きを読む|Read more)\s*[›»>→…]*\s*$/iu, '')
    .replace(/\s*\[(?:…|\.{3})\]\s*$/u, '…')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (normalizeTitleKey(cleaned) === normalizeTitleKey(title)) return '';

  const withoutSource = sourceName
    ? cleaned.replace(new RegExp(escapeRegExp(sourceName), 'giu'), '').trim()
    : cleaned;
  const summaryKey = normalizeTitleKey(withoutSource);
  const titleKey = normalizeTitleKey(title);

  if (!summaryKey || summaryKey === titleKey) return '';
  if (summaryKey.startsWith(titleKey) && summaryKey.length - titleKey.length <= 8) return '';
  return cleaned.substring(0, 220);
}

export function bigrams(text) {
  const s = normalizeTitleKey(text);
  const result = new Set();
  for (let i = 0; i < s.length - 1; i++) result.add(s.slice(i, i + 2));
  return result;
}

export function diceSimilarity(a, b) {
  const aa = bigrams(a);
  const bb = bigrams(b);
  if (!aa.size || !bb.size) return 0;
  let overlap = 0;
  for (const x of aa) {
    if (bb.has(x)) overlap += 1;
  }
  return (2 * overlap) / (aa.size + bb.size);
}

export function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function countBy(items, key) {
  return items.reduce((acc, item) => {
    const value = typeof key === 'function' ? key(item) : item[key];
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
}
