import { isWeakJapaneseTranslation, polishJapanese, LOCAL_TRANSLATION_PROVIDER } from './world-translation.mjs';
import { LANGUAGES } from './world-local-lexicon.mjs';
import { factHeadline } from './world-local-facts.mjs';

// Third translation route. It makes no request and grants no sharing permission.
// A headline is translated only when every word fits one sentence pattern and all
// possible readings give the same Japanese. An unknown word, a negation, a name or
// a second reading leaves the item for the regular retry.

// Each reader returns every [value, rest] reading of the start of a text.
const none = text => [[null, text]];
const any = (...readers) => text => readers.flatMap(read => read(text));
const opt = read => any(none, read);
const first = (...readers) => text => readers.reduce((found, read) => found.length ? found : read(text), []);
const seq = (readers, build) => text => {
  let states = [[[], text]];
  for (const read of readers) {
    states = states.flatMap(([values, rest]) => read(rest).map(([value, next]) => [[...values, value], next]));
  }
  return states.flatMap(([values, rest]) => {
    const value = build(...values);
    return value ? [[value, rest]] : [];
  });
};

function word(rows, { normalize, spaced }) {
  const index = new Map();
  for (const [phrase, value] of rows ?? []) {
    const surface = normalize(phrase);
    if (!index.has(surface[0])) index.set(surface[0], []);
    index.get(surface[0]).push([surface, value]);
  }
  return text => (index.get(text[0]) ?? []).flatMap(([surface, value]) => {
    if (!text.startsWith(surface)) return [];
    const rest = text.slice(surface.length);
    if (!spaced || !rest) return [[value, rest]];
    return rest[0] === ' ' ? [[value, rest.slice(1)]] : [];
  });
}

// The same verb needs another Japanese word for a class, a product or a person.
// A combination without an entry is not a sentence these rules understand.
const ACTIONS = {
  provide: { class: '提供', service: '提供', event: '提供', item: '提供', caption: '提供', person: '配置' },
  launch: { class: '開始', service: '開始', event: '開始', item: '公開', caption: '導入' },
  introduce: { class: '導入', service: '導入', event: '導入', item: '導入', caption: '導入', person: '配置' },
  add: { class: '追加', service: '追加', event: '追加', item: '追加', caption: '追加' },
  expand: { class: '拡充', service: '拡充', event: '拡充', caption: '拡充' },
  open: { class: '開設', service: '開設', place: '開設' },
  hold: { class: '開催', event: '開催' },
  conduct: { class: '実施', service: '実施', event: '実施' },
  operate: { class: '運営', service: '運営' },
  publish: { item: '公開' },
  distribute: { item: '配布' },
  develop: { item: '開発' },
  create: { class: '新設', service: '新設', item: '作成' },
  mandate: { class: '義務化', service: '義務化', caption: '義務化', person: ['の配置', '義務化'] },
  hire: { person: '採用' },
  staff: { person: '配置' },
  review: { person: ['の配置', '見直し'], service: ['の提供', '見直し'] },
  deploy: { service: '導入', item: '導入', person: '配置' },
  support: { class: '支援', service: '支援' },
  approve: { class: '承認', service: '承認', law: '承認' },
  pass: { law: '可決' },
  attend: { class: '受講' },
  complete: { class: '修了' },
  enrol: { class: ['の受講受け付け', '開始'], event: ['の参加受け付け', '開始'] },
};
const DEMANDS = { class: '', service: '', event: '', item: '', caption: '', cause: '',
  person: 'の配置', law: 'の制定', place: 'の設置' };
// Tense, plan, request and decision stay distinct in the Japanese headline.
const DIRECT = { now: '', past: 'した', plan: 'へ' };
const INDIRECT = { intend: '計画', seek: '目指す', urged: '求められる', vote: '可決', motion: '求める動議を可決' };
const WANTS = { now: '求める', past: '求めた' };
const LEARNS = { now: '学ぶ', past: '学んだ', plan: '学ぶ予定' };

const COMPACT = /^(?:政府|州政府|議会|国民議会|上院|下院|市議会|市当局|教育局|最高裁判所|選挙管理委員会|[^の（]*(?:省|警察))$/u;
function from(place, name) {
  if (!place) return name;
  if (!COMPACT.test(name)) return `${place}の${name}`;
  return place + (place.at(-1) === name[0] ? name.slice(1) : name);
}

function render({ who, status, purpose, where, recipient, audience, object, noun }) {
  const start = (who ? `${who}が` : '') + (purpose ? `${purpose}を目指し、` : '');
  const target = (audience ? `${audience}向けの` : '') + object;
  if (Object.hasOwn(DIRECT, status)) {
    return start + (where ? `${where}で` : '') + (recipient ? `${recipient}に` : '') + `${target}を${noun}${DIRECT[status]}`;
  }
  // The aim belongs to the action, not to a request or a decision about it.
  if (!INDIRECT[status] || (purpose && status !== 'intend')) return null;
  return start + (where ? `${where}での` : '') + (recipient ? `${recipient}への` : '') + `${target}の${noun}を${INDIRECT[status]}`;
}

function perform({ name, status, who }, { name: object, kind }, rest) {
  if (name === 'receive') {
    if (!who || kind !== 'person' || rest.purpose || rest.where || rest.audience) return null;
    return `${who}に${object}を配置`;
  }
  if (name === 'demand') {
    if (DEMANDS[kind] === undefined || !WANTS[status] || rest.purpose) return null;
    return (who ? `${who}が` : '') + (rest.where ? `${rest.where}での` : '')
      + (rest.audience ? `${rest.audience}向けの` : '') + `${object}${DEMANDS[kind]}を${WANTS[status]}`;
  }
  const action = ACTIONS[name]?.[kind];
  if (!action) return null;
  const [suffix, noun] = Array.isArray(action) ? action : ['', action];
  return render({ ...rest, who, status, object: object + suffix, noun });
}

function learn({ name, status, who }, language, { where, purpose } = {}) {
  if (name !== 'learn' || !LEARNS[status]) return null;
  return `${who}が` + (purpose ? `${purpose}を目指し、` : '') + (where ? `${where}で` : '') + `${language}を${LEARNS[status]}`;
}

const pick = value => {
  const [name, status] = value.split('/');
  return { name, status };
};

function objectReader(w) {
  const compose = (language, thing, mark) => {
    const [name, kind] = thing.split('/');
    return { name: language + name, kind, mark };
  };
  const named = any(
    seq([w('sign'), w('compounds')], (language, thing) => compose(language, thing)),
    seq([w('things'), opt(w('after')), opt(w('links')), w('sign')], (thing, mark, link, language) =>
      thing.split('/')[2].split('+').includes(link ?? '-') ? compose(language, thing, mark) : null),
    seq([w('objects')], thing => compose('', thing)));
  return seq([opt(any(w('det'), w('own'))), opt(w('before')), opt(w('before')), named, opt(w('after'))],
    (_, one, two, { mark, ...thing }, last) => {
      const marks = new Set([one, two, mark, last].filter(Boolean));
      const online = marks.delete('オンライン') ? 'オンライン' : '';
      return { ...thing, name: [...marks].join('') + online + thing.name };
    });
}

// Languages with the order subject, verb, object.
function statementReader(lex) {
  const w = name => word(lex[name], lex);
  const det = opt(w('det')), place = w('places'), group = w('groups'), sign = w('sign'), inside = w('in');
  // A Mexican museum, un museo mexicano, a museum in Mexico.
  const located = (noun, links) => seq([
    det, lex.nationFirst ? opt(any(w('nations'), place)) : none, noun,
    lex.nationFirst ? none : opt(w('nations')), opt(seq([links, place], (_, name) => name)),
  ], (_, before, name, after, spot) => {
    const origins = [before, after, spot].filter(Boolean);
    return origins.length > 1 ? null : from(origins[0], name);
  });
  const people = located(group, inside);
  const actor = first(seq([det, w('names')], (_, name) => name), any(
    located(w('bodies'), any(inside, w('of'))), located(w('sites'), inside), people,
    seq([det, w('university'), place], (_, __, name) => `${name}大学`), place));

  const verb = any(seq([w('verbs')], pick), seq([w('modals'), w('infinitives')], (status, name) => ({ name, status })));
  const subject = any(seq([actor, verb], (who, act) => ({ ...act, who })), seq([w('impersonal')], pick));
  const object = objectReader(w);

  const audience = any(w('audiences'), seq([w('for'), det, group], (_, __, name) => name));
  const where = any(w('where'), seq([inside, place], (_, name) => name));
  const purpose = any(w('purposes'), seq([w('contact'), det, group], (aim, _, name) => name + aim));
  // "for deaf people in Kenya": the place directly after the audience describes it.
  const tail = seq([opt(audience), opt(where), opt(purpose)], (forWhom, spot, aim) => ({
    audience: forWhom && from(spot, forWhom), where: forWhom ? null : spot, purpose: aim }));

  const statement = any(
    seq([subject, object, tail], perform),
    // Sign language classes [are] offered; an app developed by students.
    seq([object, opt(audience), seq([w('passives')], pick), opt(seq([w('by'), actor], (_, who) => who)), tail],
      (what, forWhom, act, who, rest) => forWhom && rest.audience ? null
        : perform({ ...act, who }, what, { ...rest, audience: forWhom ?? rest.audience })),
    seq([subject, opt(any(w('det'), w('own'))), group, w('trainIn'), det, sign, opt(purpose)],
      (act, _, recipient, __, ___, language, aim) => act.name === 'train'
        ? render({ ...act, purpose: aim, recipient, object: `${language}研修`, noun: '実施' }) : null),
    seq([subject, det, sign, opt(seq([w('to'), det, group], (_, __, name) => name)), opt(where), opt(purpose)],
      (act, _, language, recipient, spot, aim) => act.name === 'teach'
        ? render({ ...act, purpose: aim, where: spot, recipient, object: language, noun: '指導' }) : null),
    seq([subject, det, group, sign], (act, _, recipient, language) => act.name === 'teach'
      ? render({ ...act, recipient, object: language, noun: '指導' }) : null),
    seq([any(people, seq([det, w('learners')], (_, name) => name)), verb, det, sign, opt(where), opt(purpose)],
      (who, act, _, language, spot, aim) => learn({ ...act, who }, language, { where: spot, purpose: aim })),
    seq([subject, det, sign, opt(w('as'))], (act, _, language, official) =>
      act.name === 'recognise' && Object.hasOwn(DIRECT, act.status)
        ? `${act.who}が${language}を${official ? '公用語として' : ''}承認${DIRECT[act.status]}` : null),
    seq([det, sign, seq([w('passives')], pick), opt(w('as')), opt(where)], (_, language, act, official, spot) =>
      act.name === 'recognise'
        ? `${spot ? `${spot}で` : ''}${language}を${official ? '公用語として' : ''}承認${DIRECT[act.status]}` : null),
    // Museum promotes inclusion [of deaf people] [with sign language tours].
    seq([subject, w('values'), opt(seq([any(w('for'), w('of')), det, group], (_, __, name) => name)),
      opt(seq([w('with'), object], (_, what) => what.name))],
    (act, value, whom, means) => act.name === 'commit'
      ? render({ ...act, object: (means ? `${means}による` : '') + from(whom, value), noun: '推進' }) : null),
    seq([subject, det, sign, opt(where)], (act, _, language, spot) => act.name === 'commit'
      ? render({ ...act, where: spot, object: `${language}の普及`, noun: '推進' }) : null));

  const heading = any(
    seq([det, w('topics'), w('inSign'), det, sign], (_, topic, __, ___, language) => `${language}で伝える${topic}`),
    w('labels'));
  return seq([opt(seq([heading, word([[':', true]], lex)], name => name)), statement],
    (name, text) => (name ? `${name}：` : '') + text);
}

function koreanReader(lex) {
  const w = name => word(lex[name], lex);
  const particle = opt(w('particles')), marker = opt(w('objectMarks'));
  const audience = seq([w('groups'), w('for')], name => name);
  const verb = seq([w('verbs')], pick);
  return any(
    seq([w('names'), particle, w('channels'), w('groups'), w('activities'), marker, verb],
      (who, _, how, group, what, __, act) => act.name === 'support'
        ? render({ ...act, who, object: how + group + 'の' + what, noun: '支援' }) : null),
    seq([w('names'), particle, opt(w('where')), opt(audience), objectReader(w), marker, verb],
      (who, _, where, forWhom, what, __, act) => perform({ ...act, who }, what, { where, audience: forWhom })),
    seq([w('groups'), particle, w('sign'), marker, verb], (who, _, language, __, act) => learn({ ...act, who }, language)));
}

function chineseReader(lex) {
  const w = name => word(lex[name], lex);
  const actor = any(seq([opt(w('places')), w('bodies')], from), w('places'));
  const audience = seq([w('for'), w('groups')], (_, name) => name);
  return any(
    seq([actor, opt(w('modals')), opt(w('where')), opt(audience), w('infinitives'), objectReader(w)],
      (who, status, where, forWhom, name, what) =>
        perform({ who, name, status: status ?? 'now' }, what, { where, audience: forWhom })),
    seq([w('groups'), opt(w('modals')), w('learning'), w('sign')],
      (who, status, _, language) => learn({ who, name: 'learn', status: status ?? 'now' }, language)));
}

const BUILD = { latin: statementReader, ar: statementReader, ko: koreanReader, zh: chineseReader };
const READERS = Object.fromEntries(Object.entries(LANGUAGES).map(([script, languages]) =>
  [script, languages.map(lex => {
    const read = BUILD[script](lex);
    return text => read(lex.normalize(text)).filter(([, rest]) => !rest).map(([value]) => value);
  })]));

function scriptOf(text) {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return null;
  if (/\p{Script=Arabic}/u.test(text)) return 'ar';
  if (/\p{Script=Hangul}/u.test(text)) return 'ko';
  return /\p{Script=Han}/u.test(text) ? 'zh' : 'latin';
}

export function readHeadline(text) {
  const readings = new Set((READERS[scriptOf(text)] ?? []).flatMap(read => read(text)));
  return readings.size === 1 ? [...readings][0] : null;
}

const MAX_LENGTH = 200;
const DEAF_CONTEXT = /手話|ろう|難聴|聴覚障害|字幕|クローズドキャプション|Auslan|デフリンピック/u;

/** Fill an untranslated article in place. Never replace or complete another translation. */
export function applyLocalWorldTranslation(article, now = Date.now()) {
  const text = article.originalTitle;
  // A longer synopsis can change the scope of the headline, so both must be equal.
  if (typeof text !== 'string' || !text || text.length > MAX_LENGTH || text !== article.originalSummary) return false;
  if (!isWeakJapaneseTranslation(text, article.title) || !isWeakJapaneseTranslation(text, article.summary)) return false;
  // Clinical headlines need the source. They keep waiting for the regular routes.
  if (article.topic === 'health' || article.topicLabel === '医療・補聴') return false;
  const japanese = polishJapanese(readHeadline(text) ?? factHeadline(article, now) ?? '');
  if (!DEAF_CONTEXT.test(japanese) || isWeakJapaneseTranslation(text, japanese)) return false;
  article.title = article.summary = japanese;
  article.translationProvider = LOCAL_TRANSLATION_PROVIDER;
  return true;
}
