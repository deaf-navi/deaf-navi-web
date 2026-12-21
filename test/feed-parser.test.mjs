import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractActualUrl, parseDateToIso, parseFeedEntries } from '../src/lib/feed-parser.mjs';

test('headline-only RDF feeds require a dated entry within the exact publisher section', () => {
  const feed = {sourceName:'協会',sourceUrl:'https://blog.example/group/',headlineOnly:true};
  const item = (link,date='2026-12-17T09:00:00+09:00') =>
    '<item rdf:about="post"><title>手話サロン</title><link>'+link+'</link><dc:date>'+date+
    '</dc:date><description>本文</description><enclosure url="https://blog.example/photo.png"/></item>';
  const good = feed.sourceUrl+'entry-2';
  const rows = parseFeedEntries(item(good)+item(good,'?')+item(feed.sourceUrl)+item('https://blog.example/group-fake/')+
    item('https://other.example/group/x')+item('http://blog.example/group/x')+item('https://me@blog.example/group/x'),feed);
  assert.deepEqual(rows.map(x=>x.id),[good]);
  assert.equal(rows[0].publishedAt,'2026-12-17T00:00:00.000Z');
  assert.equal(rows[0].summary,'');
  assert.equal(rows[0]._thumbnailCandidate,undefined);
});

const RSS_SAMPLE = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <item>
    <title><![CDATA[手話言語条例が成立]]></title>
    <link>https://news.google.com/rss/articles/abc?oc=5</link>
    <pubDate>Mon, 11 Aug 2026 09:00:00 GMT</pubDate>
    <description>&lt;a href="https://example.com/article1"&gt;記事&lt;/a&gt; 条例の概要説明がここに入ります。</description>
    <source url="https://example.com">サンプル新聞</source>
  </item>
  <item>
    <title>日付が壊れている記事</title>
    <link>https://example.com/broken-date</link>
    <pubDate>not-a-date</pubDate>
    <description>説明</description>
  </item>
  <item>
    <title></title>
    <link>https://example.com/no-title</link>
    <pubDate>Mon, 11 Aug 2026 09:00:00 GMT</pubDate>
  </item>
</channel></rss>`;

const ATOM_SAMPLE = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>新しい動画</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=xyz"/>
    <id>yt:video:xyz</id>
    <published>2026-08-10T00:00:00+00:00</published>
    <media:description>手話に関する動画の説明</media:description>
    <author><name>公式チャンネル</name><uri>https://www.youtube.com/@example</uri></author>
  </entry>
</feed>`;

test('RSS: Google News経由は元記事URLを抽出する', () => {
  const entries = parseFeedEntries(RSS_SAMPLE, null);
  const first = entries[0];
  assert.equal(first.id, 'https://example.com/article1');
  assert.equal(first.title, '手話言語条例が成立');
  assert.equal(first.sourceName, 'サンプル新聞');
  assert.ok(first.publishedAt.startsWith('2026-08-11T09:00:00'));
});

test('RSS: 直接フィードはlinkをそのまま使いsourceを上書きする', () => {
  const feedDef = { sourceName: '公式団体', sourceUrl: 'https://official.example/', sourceType: 'rss' };
  const entries = parseFeedEntries(RSS_SAMPLE, feedDef);
  assert.equal(entries[0].id, 'https://news.google.com/rss/articles/abc?oc=5');
  assert.equal(entries[0].sourceName, '公式団体');
});

test('RSS: 不正な日付は null になる（v1の「現在時刻すり替え」を廃止）', () => {
  const entries = parseFeedEntries(RSS_SAMPLE, null);
  const broken = entries.find((e) => e.id === 'https://example.com/broken-date');
  assert.equal(broken.publishedAt, null);
});

test('RSS: タイトルのない項目はスキップされる', () => {
  const entries = parseFeedEntries(RSS_SAMPLE, null);
  assert.equal(entries.length, 2);
});

test('RSS 1.0: 属性付き item と dc:date を解析する', () => {
  const xml = `<rdf:RDF><channel rdf:about="https://example.com/"><items><rdf:Seq/></items></channel>
    <item rdf:about="https://example.com/rdf"><title>手話講座のお知らせ</title><link>https://example.com/rdf</link>
    <dc:date>2026-12-20T10:00:00+09:00</dc:date></item></rdf:RDF>`;
  const entries = parseFeedEntries(xml, { sourceName: '公式団体', sourceUrl: 'https://example.com/' });
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'https://example.com/rdf');
  assert.equal(entries[0].publishedAt, '2026-12-20T01:00:00.000Z');
});

test('Atom: entry を解析し published を使う', () => {
  const entries = parseFeedEntries(ATOM_SAMPLE, null);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, 'https://www.youtube.com/watch?v=xyz');
  assert.equal(entries[0].sourceName, '公式チャンネル');
  assert.ok(entries[0].publishedAt.startsWith('2026-08-10'));
});

test('extractActualUrl: news.google.com 以外の最初のhrefを返す', () => {
  assert.equal(
    extractActualUrl('<a href="https://news.google.com/x">g</a> <a href="https://real.example/a">r</a>', 'fb'),
    'https://real.example/a',
  );
  assert.equal(extractActualUrl('リンクなし', 'https://fallback.example/'), 'https://fallback.example/');
});

test('parseDateToIso: 妥当な日付のみISOへ', () => {
  assert.equal(parseDateToIso('garbage'), null);
  assert.equal(parseDateToIso(''), null);
  assert.ok(parseDateToIso('Mon, 11 Aug 2026 09:00:00 GMT').endsWith('Z'));
});
