import test from 'node:test';
import assert from 'node:assert/strict';

import { isHardNoiseWorldText } from '../src/lib/world-relevance.mjs';
import { prepareWorldPublication } from '../src/lib/publication-quality.mjs';

test('Portuguese pound amounts do not qualify salary stories as Libras news', () => {
  const title = 'Como trabalhar no Reino Unido em 2027: visto Skilled Worker exige salário mínimo de 41.700 libras por ano, cerca de R$ 303 mil, mas o piso cai para 25.000 libras em parte das vagas de saúde e educação';
  assert.equal(isHardNoiseWorldText(title), true);
  assert.equal(isHardNoiseWorldText('Reino Unido oferece salário de 40 mil libras esterlinas'), true);
  for (const relevant of [
    'Curso de Libras no Reino Unido custa 100 libras',
    'Intérprete de BSL recebe salário de 41.700 libras no Reino Unido',
    'Trabalhadores surdos pedem salário de 25.000 libras',
    'Estudantes aprendem Libras e a cultura surda',
  ]) assert.equal(isHardNoiseWorldText(relevant), false, relevant);
  const result = prepareWorldPublication({articles:[{
    id:'currency-only', originalTitle:title, originalSummary:title,
    title:'英国の最低賃金は41,700ブラジル手話', summary:'英国の最低賃金について',
  }]});
  assert.equal(result.articles.length, 0);
  assert.equal(result.publicationReview.removed[0].reason, 'unrelated');
});

test('World relevance: Spanish deaf-ear idioms are rejected', () => {
  assert.equal(
    isHardNoiseWorldText('Koundé, oídos sordos a las ofertas: está a un paso de hacer historia'),
    true,
  );
  assert.equal(isHardNoiseWorldText('El gobierno hizo oído sordo a las advertencias'), true);
});

test('World relevance: French deaf-dialogue idiom is rejected', () => {
  assert.equal(isHardNoiseWorldText('Le sommet tourne au dialogue de sourds'), true);
});

test('World relevance: genuine Spanish Deaf news remains eligible', () => {
  assert.equal(
    isHardNoiseWorldText('Estudiantes sordos reciben interpretación en lengua de señas'),
    false,
  );
});

test('World relevance distinguishes dialogue idioms and surnames from Deaf reporting', () => {
  assert.equal(isHardNoiseWorldText('Los candidatos protagonizan un diálogo de sordos: inflación y política'), true);
  assert.equal(isHardNoiseWorldText('Unai Sordo: la huelga y los salarios'), true);
  assert.equal(isHardNoiseWorldText('Unai Sordo pide intérpretes de lengua de signos para trabajadores sordos'), false);
  assert.equal(isHardNoiseWorldText('Sordos ganan el campeonato de fútbol'), false);
});
test('Spanish consumer headsets do not become hearing-aid news',()=>{
 assert.equal(isHardNoiseWorldText('Audífonos Razer x Pokémon: así son los headsets de Charizard, Lucario y Sylveon con audio inalámbrico y luces'),true);
 assert.equal(isHardNoiseWorldText('Audífonos y auriculares inalámbricos para escuchar música'),true);
 assert.equal(isHardNoiseWorldText('Audífonos Bluetooth para personas con pérdida de audición'),false);
 assert.equal(isHardNoiseWorldText('Razer desarrolla headsets accesibles para jugadores sordos'),false);
});

test('consumer audio and subtitle keyword collisions are excluded without losing access reporting', () => {
  for (const title of [
    'HONOR lanza en Perú nueva tablet, smartwatch y audífonos: características',
    'Lo último de Soundcore en Chile son unos audífonos con récord Guinness que prometen la llamada “más clara del mundo”',
    'Soundcore: qué ofrecen sus nuevos audífonos premium',
    'Soundcore Sport X20: ¿Valen la pena estos audífonos deportivos?',
    'Tiendas D1 suma a su catálogo unos audífonos que traducen idiomas en tiempo real por $49.900',
    'Amazon está rematando la versión mejorada de los audífonos Soundcore ideales para el transporte público: Anker P31i',
    'AP minister calls for mention of shooting locations in movie subtitles',
    'Plagiarised videos reposted with false subtitles to stoke anti-Japan sentiment in China',
    'Viral clip with fake subtitles falsely claims China’s Xi pledged 2.3 million jobs to SA amid US row',
  ]) assert.equal(isHardNoiseWorldText(title), true, title);
  for (const title of [
    'Soundcore desarrolla audífonos para personas con pérdida auditiva',
    'Audífonos con subtítulos en directo para personas sordas',
    'Audífonos Bluetooth',
    'False subtitles affect deaf viewers: accessibility groups seek improvements',
    'Filming locations introduce closed captions and sign language tours',
    'ASL and Libras interpretation makes theatre accessible',
    'New subtitle technology helps everyone follow dialogue',
  ]) assert.equal(isHardNoiseWorldText(title), false, title);
});


import { buildQueryJobs, collectWorldFeeds, parseItems, prioritizeRecentTranslations, WORLD_DIRECT_FEEDS } from '../src/world-curate.mjs';

test('direct World feeds use publisher headlines, explicit relevance and recent same-site permalinks only', () => {
  const feed = WORLD_DIRECT_FEEDS[0];
  const now = Date.parse('2026-12-17');
  const item = (title, link, date = '2026-12-16') =>
    '<item><title>' + title + '</title><link>' + link + '</link><pubDate>' + date +
    '</pubDate><description>sign language class at an unrelated URL</description></item>';
  const title = 'Podcast transcripts for Deaf and Hard-of-Hearing consumers';
  const url = new URL('/news/example/', feed.url).href;
  const xml = [
    item(title, url + '?utm_source=rss'), item('Annual report', url), item(title, 'https://other.example/article'),
    item(title, url, 'invalid'), item(title, url, '2025-01-01'), item(title, url, '2027-01-01'),
    item(title, url.replace('https:', 'http:')), item(title, url.replace('://', '://user@')),
    item('Tone deaf decisions', url),
  ].join('');
  const rows = parseItems(xml, feed, now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, url);
  assert.equal(parseItems(item('NZSL interpreted debate', url), feed, now)[0].originalTitle, 'NZSL interpreted debate');
  assert.equal(rows[0].originalSummary, title);
  assert.equal(rows[0].region, 'unknown');
  assert.equal(rows[0].sourceName, feed.name);
  assert.deepEqual(parseItems(xml, { ...feed, url: 'https://other.example/rss' }, now), []);
  for (const src of WORLD_DIRECT_FEEDS) {
    const link = new URL('/articles/report/',src.url).href;
    const stamp='2026-12-16T09:00:00Z';
    assert.equal(parseItems(item('Hearing aids for deaf students',link,stamp),src,now).length,1,src.name);
    assert.deepEqual(parseItems(item('Hearing aids for deaf students','https://other.example/articles/',stamp),src,now),[]);
  }
});

test('each scheduled World slot rotates the first region without dropping jobs', () => {
  const slot = h => buildQueryJobs(Date.parse('2026-12-22T'+h+':10:00+09:00')).filter(x=>x.sourceMode!=='official-feed');
  const jobs = ['06','12','18'].map(slot);
  assert.equal(new Set(jobs.map(xs=>xs[0].region)).size,3);
  for (const group of jobs) {
    assert.equal(new Set(group.slice(0,4).map(x=>x.region)).size,4);
    assert.equal(new Set(group.slice(0,8).map(x=>x.sourceMode)).size,2);
    assert.deepEqual(group.map(x=>x.url).sort(),jobs[0].map(x=>x.url).sort());
  }
  assert.deepEqual(slot('09'),jobs[0]);
});

test('fresh queries precede historical jobs and a 429 stops new search requests only', async () => {
  const jobs = buildQueryJobs();
  const search = jobs.filter(j => j.sourceMode !== 'official-feed');
  assert.ok(search.length > 0);
  const lastFresh = search.findLastIndex(j => j.sourceMode.endsWith('-fresh'));
  assert.ok(lastFresh > 0 && search.slice(0,lastFresh).every(j => j.sourceMode.endsWith('-fresh')));
  const { sourceHealth: { search: stats, direct } } = await collectWorldFeeds(
    [...search.slice(0,12), WORLD_DIRECT_FEEDS[0]],
    async url => url === WORLD_DIRECT_FEEDS[0].url ? new Response('<rss><channel></channel></rss>') : new Response('', {status:429}),
  );
  assert.ok(stats.skipped > 0);
  assert.equal(stats.requested + stats.skipped, 12);
  assert.equal(stats.rateLimited, stats.failed);
  assert.equal(direct[0].accepted, 0);
});

test('World enforces the requested search window even when Google ignores it', () => {
  const now = Date.parse('2026-12-17T10:00:00Z');
  const jobs = buildQueryJobs();
  const xml = time => '<item><title>Deaf children learn sign language in school</title>' +
    '<source url="https://www.bbc.com/">BBC</source><link>https://www.bbc.com/story</link>' +
    '<pubDate>' + time + '</pubDate></item>';
  for (const horizon of [14, 120, 365]) {
    const job = jobs.find(j => j.lookback === horizon + 'd');
    const edge = now - horizon * 86400000;
    assert.equal(parseItems(xml(new Date(edge).toISOString()), job, now).length, 1);
    for (const bad of ['', 'malformed', new Date(now + 1).toISOString(), new Date(edge - 1).toISOString()]) {
      assert.deepEqual(parseItems(xml(bad), job, now), []);
    }
  }
});

test('unrelated Arabic headlines keep separate dedupe keys and a broken character reference loses no feed', () => {
  const now = Date.parse('2026-12-17T10:00:00Z');
  const job = buildQueryJobs().find(j => j.sourceMode !== 'official-feed');
  const item = (title, path) => '<item><title>' + title + '</title>' +
    '<source url="https://www.bbc.com/">BBC</source><link>https://www.bbc.com/' + path + '</link>' +
    '<pubDate>2026-12-16T10:00:00Z</pubDate></item>';
  const rows = parseItems([
    item('الصم يتعلمون لغة الإشارة في المدرسة 2026', 'one'),
    item('ضعاف السمع يطالبون بترجمة لغة الإشارة 2026', 'two'),
    item('Deaf children learn sign language &#99999999; at school', 'three'),
  ].join(''), job, now);
  assert.equal(rows.length, 3);
  assert.notEqual(rows[0]._dedupeKey, rows[1]._dedupeKey);
  assert.equal(rows[2].originalTitle, 'Deaf children learn sign language at school');
});

test('recent pending articles take precedence without mutating the publication order', () => {
  const data = ['2025-12-01','2026-12-12','2026-09-01','2026-12-10'].map(publishedAt => ({publishedAt}));
  const original = data.slice();
  const order = prioritizeRecentTranslations(data, Date.parse('2026-12-17'));
  assert.deepEqual(order, [data[1],data[3],data[0],data[2]]);
  assert.deepEqual(data,original);
  assert.equal(order[0], data[1]);
});
