import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTranslations } from '../src/world-curate.mjs';
import { applyLocalWorldTranslation, readHeadline } from '../src/lib/world-local-translation.mjs';
import { LANGUAGES } from '../src/lib/world-local-lexicon.mjs';
import { createTranslationCache, isWeakJapaneseTranslation, polishJapanese, LOCAL_TRANSLATION_PROVIDER } from '../src/lib/world-translation.mjs';
import { retryCandidates, settleTranslations } from '../src/lib/world-pending.mjs';
import { planWorldQueue, storyKey } from '../src/lib/world-queue.mjs';
import { prepareWorldPublication } from '../src/lib/publication-quality.mjs';
import reportTranslations from '../scripts/report-world-translation.cjs';

const hour = 3600000;
const now = Date.parse('2026-12-29T12:10:00+09:00');
const GOOGLE = 'Google Translate + Deaf Navi glossary v2';
// Publishers and IDs are synthetic unless a test needs a registered publisher.
const story = (slug, text, extra) => ({
  id: `https://news.google.com/rss/articles/CBMi-test-${slug}?oc=5`,
  title: '', summary: '', originalTitle: text, originalSummary: text,
  sourceName: slug, sourceUrl: `https://${slug}.example`, sourceMode: 'regional-fresh',
  publishedAt: new Date(now - 24 * hour).toISOString(), region: 'unknown', topic: 'culture', topicLabel: '文化・社会',
  translationProvider: GOOGLE, ...extra,
});
const MUSEUM = 'El arte en lengua de señas: un museo mexicano apuesta por la inclusión';
const AWQAF = 'الأوقاف تدرب الواعظات على لغة الإشارة لتعزيز التواصل مع الصم وضعاف السمع';
const UNREADABLE = 'María García aprende lengua de señas';
const museum = extra => story('museum', MUSEUM, extra);
const awqaf = extra => story('awqaf', AWQAF, extra);
const cooling = { retryAt: new Date(now + hour).toISOString(), consecutiveLimits: 5, lastSuccessAt: null };
const translated = text => {
  const article = story('reader', text);
  return applyLocalWorldTranslation(article, now) ? article.title : null;
};
const run = (articles, options) => applyTranslations(articles, { cache: createTranslationCache([], 'test'),
  fallbackOnly: true, allowPartial: true, pause: async () => {}, now: () => now,
  postEdit: async () => ({ enabled: false, updated: 0 }), ...options });

test('unseen public notices in nine languages become complete Japanese headlines', () => {
  for (const [text, expected] of [
    [MUSEUM, '手話で伝えるアート：メキシコのミュージアムがインクルージョンを推進'],
    [AWQAF, 'ワクフ（イスラム宗教財産）当局がろう者・難聴者との意思疎通の強化を目指し、女性説教師に手話研修を実施'],
    ['City library offers free sign language classes for deaf children', '市立図書館がろう児向けの無料の手話教室を提供'],
    ['Kenyan government to train teachers in sign language', 'ケニア政府が教員に手話研修を実施へ'],
    ['Airport trains staff in sign language to improve communication with deaf passengers',
      '空港がろう者の乗客との意思疎通の改善を目指し、職員に手話研修を実施'],
    ['Activists call for sign language interpreters in courts', '活動家が裁判所での手話通訳者の配置を求める'],
    ['Sign language app developed by university students', '大学生が手話アプリを開発'],
    ['Sign language classes offered to deaf children in Kenya', 'ケニアのろう児向けの手話教室を提供'],
    ['Parliament passes British Sign Language bill', '議会が英国手話法案を可決'],
    ['South African Sign Language recognised as an official language', '南アフリカ手話を公用語として承認'],
    ['Museum launches Auslan tours', 'ミュージアムがAuslan（オーストラリア手話）ツアーを開始'],
    ['El teatro en lengua de señas: una biblioteca colombiana apuesta por la accesibilidad',
      '手話で伝える演劇：コロンビアの図書館がアクセシビリティを推進'],
    ['Museo de arte ofrece visitas guiadas gratuitas en lengua de señas para niños sordos',
      '美術館がろう児向けの無料の手話ガイドツアーを提供'],
    ['Policía capacitará a docentes en lengua de señas', '警察が教員に手話研修を実施へ'],
    ['Ofrecen curso gratuito de lengua de señas', '無料の手話講座を提供'],
    ['Prefeitura abre inscrições para curso gratuito de Libras', '市当局が無料のブラジル手話講座の受講受け付けを開始'],
    ['Un musée lance des visites guidées en langue des signes pour les enfants sourds',
      'ミュージアムがろう児向けの手話ガイドツアーを開始'],
    ['Il Comune di Milano organizza corsi di lingua dei segni per insegnanti', 'ミラノ市当局が教員向けの手話講座を開催'],
    ['Museum bietet Führungen in Gebärdensprache an', 'ミュージアムが手話ガイドツアーを提供'],
    ['وزارة التعليم تدرب المعلمين على لغة الإشارة', '教育省が教員に手話研修を実施'],
    ['الشرطة ستدرب الموظفين على لغة الإشارة لتسهيل التواصل مع الصم',
      '警察がろう者との意思疎通の円滑化を目指し、職員に手話研修を実施へ'],
    ['서울시, 청각장애인 위한 수어 교육 실시', 'ソウル市が聴覚障害のある人向けの手話教育を実施'],
    ['국립중앙박물관, 무료 수어 해설 제공', '国立中央博物館が無料の手話解説を提供'],
    ['市政府將為聽障人士提供手語翻譯服務', '市当局が聴覚障害のある人向けの手話通訳サービスを提供へ'],
    ['图书馆推出免费手语课程', '図書館が無料の手話講座を開始'],
  ]) {
    assert.equal(translated(text), expected, text);
    assert.equal(polishJapanese(expected), expected, 'the page must show the same words');
    assert.equal(isWeakJapaneseTranslation(text, expected), false);
  }
});

test('the two former fixed headlines are now patterns for other subjects, topics, trainees and aims', () => {
  const spanish = [], arabic = [];
  for (const topic of ['El arte', 'La música', 'El teatro']) {
    for (const actor of ['un museo mexicano', 'la biblioteca pública', 'una universidad chilena', 'el Gobierno de Colombia']) {
      for (const value of ['la inclusión', 'la accesibilidad']) spanish.push(`${topic} en lengua de señas: ${actor} apuesta por ${value}`);
    }
  }
  for (const actor of ['الأوقاف', 'وزارة التعليم', 'الشرطة']) {
    for (const trainee of ['الواعظات', 'المعلمين', 'الموظفين']) {
      for (const aim of ['', ' لتعزيز التواصل مع الصم', ' لتسهيل التواصل مع ضعاف السمع']) {
        arabic.push(`${actor} تدرب ${trainee} على لغة الإشارة${aim}`);
      }
    }
  }
  for (const texts of [spanish, arabic]) {
    const results = texts.map(text => translated(text) ?? assert.fail(text));
    assert.equal(new Set(results).size, texts.length, 'a different fact must read differently');
  }
  assert.equal(translated(spanish.at(-1)), '手話で伝える演劇：コロンビア政府がアクセシビリティを推進');
});

test('tense, plan, request, decision and the direction of an action are kept', () => {
  for (const [text, expected] of [
    ['Museum launches sign language app', 'ミュージアムが手話アプリを公開'],
    ['Museum launched sign language app', 'ミュージアムが手話アプリを公開した'],
    ['Museum to launch sign language app', 'ミュージアムが手話アプリを公開へ'],
    ['Museum plans to launch sign language app', 'ミュージアムが手話アプリの公開を計画'],
    ['City council urged to provide sign language interpreters at polling stations', '市議会が投票所での手話通訳者の配置を求められる'],
    ['City council passes motion to hire sign language interpreters', '市議会が手話通訳者の採用を求める動議を可決'],
    ['El museo ofreció visitas guiadas en lengua de señas', 'ミュージアムが手話ガイドツアーを提供した'],
    ['El museo ofrecerá visitas guiadas en lengua de señas', 'ミュージアムが手話ガイドツアーを提供へ'],
    ['서울시, 수어 통역 서비스 도입 예정', 'ソウル市が手話通訳サービスを導入へ'],
    ['Deaf students teach police officers sign language', 'ろうの生徒・学生が警察官に手話を指導'],
    ['Police officers teach deaf students sign language', '警察官がろうの生徒・学生に手話を指導'],
  ]) assert.equal(translated(text), expected, text);
});

test('anything not fully understood stays untranslated and unchanged', () => {
  for (const text of [
    // Negation, cancellation, doubt.
    'Museum does not offer sign language tours', 'Museum cancels sign language tours', 'Museum offers sign language tours?',
    'Museo no ofrece visitas guiadas en lengua de señas', MUSEUM + ' | cancelado',
    'الأوقاف لا تدرب الواعظات على لغة الإشارة', '서울시, 수어 교육 중단', '서울시, 수어 교육 실시 취소',
    '圖書館取消手語課程', '圖書館未推出手語課程',
    // People, families, clinical news and unknown details.
    'Museum offers Jane free sign language tours', 'School offers sign language classes for my son', UNREADABLE,
    'Hospital offers sign language interpretation for patients', 'Museum offers 5 sign language tours',
    'Museum offers sign language tours without captions', AWQAF + ' لأول مرة',
    // Active or passive, language taught or used, place of the subject or of the action.
    'Schools offered sign language interpreters', 'Police officers taught sign language', 'Police train in sign language',
    'School offers classes in sign language', 'Escuela ofrece clases en lengua de señas',
    'Sign language app developed by students in Kenya',
    // A topic is not a statement, and a statement needs its Deaf context.
    'Sign language', 'Deaf students', 'Sign language in schools', '수어 통역 교실', 'Un museo mexicano apuesta por la inclusión',
    '手話教室を開催',
  ]) {
    const article = story('held', text);
    const before = { ...article };
    assert.equal(applyLocalWorldTranslation(article, now), false, text);
    assert.deepEqual(article, before);
  }
  assert.equal(readHeadline(''), null);
});

test('a synopsis, a clinical topic or an existing translation is never overwritten', () => {
  assert.equal(applyLocalWorldTranslation(museum(), now), true);
  for (const extra of [
    { originalSummary: MUSEUM + '. El plan fue suspendido' }, { originalSummary: undefined },
    { topic: 'health' }, { topicLabel: '医療・補聴' },
    { title: '既に公開した手話の記事' }, { summary: '既に公開した手話の記事' },
  ]) {
    const article = museum(extra);
    const before = { ...article };
    assert.equal(applyLocalWorldTranslation(article, now), false, JSON.stringify(extra));
    assert.deepEqual(article, before);
  }
});

test('facts of the sharing review are read for registered publishers only', () => {
  const registered = { sourceUrl: 'https://www.bbc.com', sourceMode: 'major-media-fresh', topic: 'education', topicLabel: '教育' };
  for (const [text, expected] of [
    ["Deaflympics: Kenya thump Japan in women's football", 'デフリンピック女子サッカー、ケニアが日本に大勝'],
    ['Japan fall to Senegal in Deaflympics qualifier', 'デフリンピック予選で日本がセネガルに敗れる'],
    ['Canada names 25-strong squad for Deaflympics', 'カナダがデフリンピック代表25人を発表'],
    ['Schools for blind and deaf students closed after pipe burst causing flooding',
      '配管の破裂による浸水で、盲・ろうの児童生徒が通う学校が休校'],
    ['NI to be first part of UK to offer free sign language classes for deaf children',
      '北アイルランド、ろう児向けの無料の手話教室を英国内で初めて提供へ'],
    ['Activists want sign language to be taught in schools', '活動家が学校での手話教育を求める'],
    ['Parents, interpreters call for ongoing support of deaf, hard of hearing students in Ontario',
      '保護者と通訳者がオンタリオ州のろう・難聴の生徒・学生への継続支援を求める'],
    ['서울교통공사, 수어 포함 안전영상 5편 제작', 'ソウル交通公社が手話付きの安全動画5本を制作'],
    ['劇場情境字幕 專為聾人.聽障者設計輔助觀賞', '劇場の状況説明字幕、ろう者・聴覚障害のある人のために設計'],
    ['농아인복지관, 27일 청각장애인 대상 금융특강', '福祉館が27日に聴覚障害のある人向けの金融講演を開催'],
  ]) {
    const article = story('facts', text, registered);
    assert.equal(applyLocalWorldTranslation(article, now), true, text);
    assert.equal(article.title, expected);
    assert.equal(article.summary, expected);
    assert.equal(translated(text), null, 'the facts route keeps its publisher check');
  }
  for (const [text, extra] of [
    ['농아인복지관, 27일 청각장애인 대상 ‘강사의 비공개학교’ 금융특강', {}],
    ['Japan fall to Alex in Deaflympics qualifier', {}],
    ['Japan fall to Senegal in Deaflympics qualifier', { publishedAt: '2021-01-01T00:00:00.000Z' }],
    ['Japan fall to Senegal in Deaflympics qualifier', { topicLabel: '医療・補聴' }],
  ]) assert.equal(applyLocalWorldTranslation(story('facts', text, { ...registered, ...extra }), now), false, text);
  const city = story('city', 'Inspectores municipales utilizan remeras con braille y lengua de señas',
    { ...registered, sourceUrl: 'https://www.sanrafael.gov.ar', sourceMode: 'regional-fresh' });
  assert.equal(applyLocalWorldTranslation(city, now), true);
  assert.match(city.title, /サンラファエル市.*点字と手話/);
});

test('public notices can change the issuer, action and participants without matching a registered headline', () => {
  for (const [source, expected] of [
    ['Museum launches new sign language accessibility features', 'ミュージアムが新しい手話対応機能を公開'],
    ['Council gets sign language interpreters', '自治体に手話通訳者を配置'],
    ['University to host three-day British sign language workshop', '大学が3日間の英国手話ワークショップを開催へ'],
    ['소방청, 수어와 자막으로 청각장애인 긴급 대피 지원', '消防庁が手話と字幕で聴覚障害のある人の緊急避難を支援'],
    ['وزارة الثقافة تتيح دليلا مرئيا بلغة الإشارة للطلاب', '文化省が生徒・学生向けの手話による映像ガイドを提供'],
  ]) {
    const entry = story('new-source', source);
    assert.equal(applyLocalWorldTranslation(entry, now), true, source);
    assert.equal(entry.title, expected);
    for (const tail of ['?', ' cancelled', ' 중단', ' لم يتم', ' 未定']) {
      assert.equal(applyLocalWorldTranslation(story('new-source', source + tail), now), false);
    }
  }
});

test('no phrase has two meanings in the same position of a sentence', () => {
  const verbs = new Set(['verbs', 'infinitives', 'impersonal', 'passives']);
  for (const lex of Object.values(LANGUAGES).flat()) {
    for (const [name, rows] of Object.entries(lex)) {
      if (!Array.isArray(rows) || verbs.has(name)) continue;
      const seen = new Map();
      for (const [phrase, value] of rows) {
        const key = lex.normalize(phrase);
        assert.ok(key && value, `${name}: ${phrase}`);
        assert.equal(seen.get(key) ?? value, value, `${name}: ${phrase}`);
        seen.set(key, value);
      }
    }
  }
});

test('new headlines keep appearing through repeated refusals, and a recovery changes no published wording', async t => {
  let refused = true;
  const sent = [];
  t.mock.method(globalThis, 'fetch', async url => {
    sent.push(new URL(url).searchParams.get('q'));
    return refused ? new Response('', { status: 429 }) : Response.json([[['手話に関する別の訳']]]);
  });
  const library = '图书馆推出免费手语课程', seoul = '서울시, 청각장애인 위한 수어 교육 실시';
  let state = { pending: [] }, previous = [], google;
  // The same steps as a scheduled run, including the stored retries.
  async function scheduled(selected, after) {
    const time = now + after * hour;
    const plan = planWorldQueue({ state, previous, selected, ledger: { entries: [] }, now: time });
    const { candidates, active } = retryCandidates(plan.fresh, plan.pending, time);
    const cache = createTranslationCache([...active.map(entry => entry.article), ...previous], 'test');
    const report = await run(candidates, { cache, google, now: () => time });
    const settled = settleTranslations(candidates, previous, active, { now: time });
    state = { pending: settled.pending, published: plan.published };
    previous = prepareWorldPublication({ articles: settled.articles }).articles;
    google = report.fallback;
    return report.local;
  }
  const byText = text => previous.find(article => article.originalTitle === text);

  assert.deepEqual(await scheduled([museum(), story('person', UNREADABLE)], 0), { generated: 1, kept: 0, held: 1 });
  assert.deepEqual(sent, [MUSEUM]);
  const first = byText(MUSEUM);
  assert.equal(first.translationProvider, LOCAL_TRANSLATION_PROVIDER);
  assert.equal(first.summary, first.title);
  assert.equal(first.japanesePostEditEngine, undefined, 'must not claim a review');

  // Cooldown: no request at all, and the new item is still published.
  assert.deepEqual(await scheduled([museum(), awqaf()], 0.5), { generated: 1, kept: 1, held: 1 });
  assert.equal(sent.length, 1);

  // A second refusal in a row. The rules must not look like a Google success.
  assert.deepEqual(await scheduled([story('library', library)], 2), { generated: 1, kept: 0, held: 1 });
  assert.deepEqual(sent, [MUSEUM, library]);
  assert.equal(google.consecutiveLimits, 2);
  assert.equal(google.lastSuccessAt, null);
  assert.equal(previous.length, 3);
  assert.deepEqual(state.pending.map(entry => [entry.article.originalTitle, entry.attempts]), [[UNREADABLE, 3]]);

  // Recovery: Google takes the new and the held item. Published ones are not sent again.
  refused = false;
  assert.deepEqual(await scheduled([museum(), awqaf(), story('seoul', seoul)], 6), { generated: 0, kept: 2, held: 0 });
  assert.deepEqual(sent.slice(2), [seoul, UNREADABLE]);
  assert.equal(google.consecutiveLimits, 0);
  assert.equal(state.pending.length, 0);
  assert.equal(byText(MUSEUM).title, first.title);
  for (const text of [seoul, UNREADABLE]) {
    assert.equal(byText(text).title, '手話に関する別の訳');
    assert.equal(byText(text).translationProvider, GOOGLE);
  }
});

test('a rule result never reaches another publisher through the cache', async t => {
  const sent = [];
  t.mock.method(globalThis, 'fetch', async url => {
    sent.push(new URL(url).searchParams.get('q'));
    return Response.json([[['メキシコの手話アートの記事']]]);
  });
  const saved = museum();
  assert.equal(applyLocalWorldTranslation(saved, now), true);
  const cache = createTranslationCache([saved], 'test');
  assert.deepEqual([cache.text.size, cache.articles.size, cache.local.size], [0, 0, 1]);

  const copy = () => museum({ id: story('copy', '').id, sourceUrl: 'https://copy.example' });
  const [own, other] = [museum(), copy()];
  const report = await run([own, other], { cache });
  assert.deepEqual(sent, [MUSEUM]);
  assert.deepEqual(report.local, { generated: 0, kept: 1, held: 0 });
  assert.equal(own.title, saved.title);
  assert.equal(own.translationProvider, LOCAL_TRANSLATION_PROVIDER);
  assert.equal(other.title, 'メキシコの手話アートの記事');
  assert.equal(other.translationProvider, GOOGLE);

  // The other direction: the publisher's own result does not replace the kept wording.
  const [again, otherAgain] = [museum(), copy()];
  await run([again, otherAgain], { cache: createTranslationCache([own, other], 'test') });
  assert.equal(sent.length, 1);
  assert.deepEqual([again.title, otherAgain.title], [saved.title, other.title]);

  for (const difference of [{ id: copy().id }, { sourceUrl: 'https://copy.example' }]) {
    const changed = museum(difference);
    await run([changed], { cache });
    assert.equal(changed.title, 'メキシコの手話アートの記事');
  }
  const older = createTranslationCache([{ ...saved, translationProvider: 'Deaf Navi local rules v0' }], 'test');
  assert.deepEqual([older.text.size, older.articles.size, older.local.size], [0, 0, 0]);
});

test('Google and the text service come first, and the rules only fill what they left', async () => {
  const google = museum();
  let report = await run([google], { translate: async () => ['通常経路の手話の訳'] });
  assert.equal(google.title, '通常経路の手話の訳');
  assert.equal(report.local.generated, 0);

  const [supplemented, left] = [museum(), awqaf()];
  report = await run([supplemented, left], { google: cooling, postEdit: async items => {
    items[0].title = items[0].summary = '補完経路の手話の訳';
    return { enabled: true, checked: 1, updated: 1 };
  } });
  assert.equal(supplemented.title, '補完経路の手話の訳');
  assert.equal(supplemented.translationProvider, GOOGLE);
  assert.equal(left.translationProvider, LOCAL_TRANSLATION_PROVIDER);
  assert.equal(report.updated, 1, 'a rule result is not a supplement');
  assert.deepEqual(report.local, { generated: 1, kept: 0, held: 0 });
  assert.equal(report.fallback.lastSuccessAt, null);
});

test('an unresolved request keeps its item held on every route', async () => {
  // Already waiting for reconciliation, also when it was published by the rules before.
  const saved = museum();
  applyLocalWorldTranslation(saved, now);
  for (const cache of [createTranslationCache([], 'test'), createTranslationCache([saved], 'test')]) {
    for (const fallbackOnly of [true, false]) {
      const [waiting, open] = [museum(), awqaf()];
      const reviewRequired = new Set([storyKey(waiting)]);
      const offered = [];
      const report = await run([waiting, open], { google: cooling, cache, reviewRequired, fallbackOnly,
        postEdit: async items => { offered.push(...items); return { enabled: false, updated: 0 }; } });
      assert.equal(waiting.title, '');
      assert.deepEqual(offered, [open]);
      assert.deepEqual([...reviewRequired], [storyKey(waiting)]);
      assert.deepEqual(report.local, { generated: 1, kept: 0, held: 1 });
    }
  }
  // Added during this run, or the service failed in an unexpected way.
  const lost = museum();
  await run([lost], { google: cooling, postEdit: async (items, _, reviewRequired) => {
    reviewRequired.add(storyKey(items[0]));
    return { enabled: true, failed: 1, updated: 0 };
  } });
  assert.equal(lost.title, '');
  const broken = museum();
  await run([broken], { google: cooling, postEdit: async () => { throw new Error('unexpected'); } });
  assert.equal(broken.title, '');
});

test('a kept rule result is not sent to the manual full edit', async () => {
  const saved = museum();
  applyLocalWorldTranslation(saved, now);
  const article = museum();
  let offered = 0;
  await run([article], { google: cooling, fallbackOnly: false, cache: createTranslationCache([saved], 'test'),
    postEdit: async items => { offered += items.length; return { enabled: false, updated: 0 }; } });
  assert.equal(offered, 0);
  assert.equal(article.title, saved.title);
});

test('with the real service client: unavailable, unapproved and ineligible items use the rules, a lost response does not', async t => {
  const env = { WORLD_JP_CODEX_POST_EDIT: '1', WORLD_JP_CODEX_FALLBACK_ONLY: '1', CODEX_APP_SERVER_URL: 'https://private.invalid' };
  for (const [key, value] of Object.entries(env)) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  const { applyTranslations: apply } = await import('../src/world-curate.mjs?local-rules');
  const review = (checked, counts) => ({ checked, manual: 0, automatic: 0, sensitive: 0, source: 0, review: 0, account: 0, ...counts });
  for (const [mode, paths, stopReason] of [
    ['unavailable', ['/translate_a/single', '/health'], 'complimentary-preflight-unavailable'],
    ['unapproved', ['/translate_a/single', '/health', '/filter-approved'], 'account-check-required'],
    ['ineligible', ['/translate_a/single', '/health', '/filter-approved'], 'exact-text-review-required'],
    ['lost', ['/translate_a/single', '/health', '/filter-approved', '/generate'], 'request-reconciliation-required'],
  ]) {
    const calls = [];
    const mock = t.mock.method(globalThis, 'fetch', async url => {
      const { pathname } = new URL(url);
      calls.push(pathname);
      if (pathname === '/translate_a/single') return new Response('', { status: 429 });
      if (pathname === '/health') return mode === 'unavailable' ? new Response('', { status: 503 })
        : Response.json({ ok: true, provider: 'codex_app_server', engine: 'openai_complimentary', capabilities: ['filter-approved-v1'] });
      if (pathname === '/generate') throw new TypeError('connection lost');
      return Response.json(mode === 'unapproved'
        ? { success: true, accountReady: false, approvedIds: [], tickets: [], counts: review(2, { account: 2 }) }
        : mode === 'ineligible' ? { success: true, accountReady: true, approvedIds: [], tickets: [], counts: review(2, { review: 2 }) }
          : { success: true, accountReady: true, approvedIds: ['0'], tickets: [{ id: '0', ticket: 'test' }], counts: review(2, { automatic: 1, review: 1 }) });
    });
    const articles = [story('one', 'Museum offers free sign language tours'), story('two', 'Kenyan government to train teachers in sign language')];
    const reviewRequired = new Set();
    const report = await apply(articles, { cache: createTranslationCache([], 'test'), reviewRequired, allowPartial: true,
      now: () => now, pause: async () => {} });
    assert.deepEqual(calls, paths, mode);
    assert.equal(report.stopReason, stopReason);
    assert.equal(report.updated, 0);
    assert.equal(articles[1].title, 'ケニア政府が教員に手話研修を実施へ');
    assert.equal(articles[0].title, mode === 'lost' ? '' : 'ミュージアムが無料の手話ツアーを提供');
    assert.deepEqual([...reviewRequired], mode === 'lost' ? [storyKey(articles[0])] : []);
    assert.deepEqual(report.local, mode === 'lost' ? { generated: 1, kept: 0, held: 1 } : { generated: 2, kept: 0, held: 0 });
    mock.mock.restore();
  }
});

test('a publication hold still wins over a rule result', () => {
  const article = awqaf();
  const ledger = { entries: [{ id: article.id, status: 'held', reason: 'source-date-review' }] };
  const stamp = new Date(now - 6 * hour).toISOString();
  const plan = planWorldQueue({ state: { pending: [{ article, firstSeenAt: stamp, lastAttemptAt: stamp, attempts: 1 }] },
    previous: [], selected: [article], ledger, now });
  assert.deepEqual([plan.pending, plan.fresh], [[], []]);
  assert.deepEqual(plan.counts, { 'publication-hold': 1 });
  assert.equal(applyLocalWorldTranslation(article, now), true);
  const result = prepareWorldPublication({ articles: [article] }, { ledger });
  assert.equal(result.articles.length, 0);
  assert.equal(result.publicationReview.removed[0].reason, 'source-date-review');
});

test('the monitor counts rule results apart from Google and the supplement, without article text', async () => {
  const report = async (google, extra) => {
    let body;
    const warnings = [];
    const core = { info() {}, warning: text => warnings.push(text),
      summary: { addHeading() { return this; }, addRaw() { return this; }, async write() {} } };
    const github = { paginate: async () => [], rest: { issues: { async create(input) { body = input.body; } } } };
    const checkedAt = new Date(now).toISOString();
    await reportTranslations({ core, github, context: { repo: { owner: 'test', repo: 'site' }, serverUrl: 'https://github.com', runId: 1 } },
      { checkedAt, pending: [{ article: story('person', UNREADABLE) }], supplement: { updated: 0, stopReason: null },
        google: { requests: 1, rateLimited: 1, requested: 1, failures: 1, deferred: 0, ...google }, ...extra }, { checkedAt });
    return { body, warning: warnings.join() };
  };
  const stalled = await report({ consecutiveLimits: 5, lastSuccessAt: '2026-12-27T21:10:00.000Z' },
    { local: { generated: 2, kept: 3, held: 1 }, reviewRequired: ['key'] });
  for (const text of [stalled.body, stalled.warning]) {
    assert.match(text, /429 が連続 5 回、最終の翻訳成功 2026-12-27T21:10/);
    assert.match(text, /今回生成 2 件、公開済みの規則訳を維持 3 件（外部送信なし/);
    assert.match(text, /全経路の処理後も保留 1 件/);
    assert.match(text, /照合待ち 1 件/);
    assert.match(text, /承認済み補完 0 件/);
    assert.ok(!text.includes(UNREADABLE));
  }
  const older = await report({ consecutiveLimits: 1 });
  assert.doesNotMatch(older.body, /連続|ローカル規則|照合待ち/);
});
