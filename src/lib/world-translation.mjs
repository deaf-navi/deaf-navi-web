const SEPARATOR = '<<<DEAF_NAVI_WORLD_SPLIT>>>';
// Raise the version when a rule changes its wording. Older results are then read
// again, and still never enter the shared cache.
export const LOCAL_TRANSLATION_PROVIDER = 'Deaf Navi local rules v1';
const LOCAL_PROVIDERS = /^Deaf Navi local rules v\d+$/;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function hasLibrasSignContext(text) {
  return /\blibras\b/iu.test(text)
    && /surd|sina[il]|ensina|curso|int[eé]rprete|interpreta|inclus|acessib|tradu|l[ií]ngua|comunica|oficina|educa|aprendiz|em Libras/iu.test(text)
    && !/\bLibras\s+(?:esterlinas|brit[aâ]nicas|de peso)\b/iu.test(text);
}

export function hasMistranslatedLibras(original, translated) {
  return hasLibrasSignContext(String(original ?? ''))
    && /天秤座|てんびん座|ポンド|パウンド/u.test(String(translated ?? ''));
}

// These are review signals, never authority to rewrite a clinical/policy claim.
export function translationReviewReason(original, translated) {
  if (hasMistranslatedLibras(original, translated)) return 'libras-meaning';
  if (/CAN de football des sourds/u.test(original) && /デフサッカーができる/u.test(translated)) return 'tournament-name';
  if (/BDA, Signature, NDCS/u.test(original) && /BDA、署名、NDCS/u.test(translated)) return 'organization-name';
  if (/نشرة الثامنة/u.test(original) && /第8報/u.test(translated)) return 'broadcast-time';
  if (/수어 통역/u.test(original) && /김장체험/u.test(original) && /手語通訳で虚門|キムギョン味付け/u.test(translated)) return 'event-name';
  if (/청신경/u.test(String(original ?? '')) && /青神経/u.test(String(translated ?? ''))) return 'clinical-term';
  if (/المعرفة الشرعية/u.test(String(original ?? '')) && /手話の法的知識/u.test(String(translated ?? ''))) return 'religious-context';
  if (/(?:aud[ií]fonos|niños sordos).*falla la comunicación/iu.test(String(original ?? '')) && /通信障害/u.test(String(translated ?? ''))) return 'communication-context';
  if (/Montalbanais/iu.test(String(original ?? '')) && /モンタルバニア/u.test(String(translated ?? ''))) return 'place-name';
  if (/São Paulo São Libras/iu.test(String(original ?? '')) && /リングア.*ブラジレイラ/u.test(String(translated ?? ''))) return 'program-name';
  return null;
}

// A Japanese prefix must never turn an untranslated source into a cache hit.
export function isWeakJapaneseTranslation(original, translated) {
  const source = String(original ?? '').trim();
  const value = String(translated ?? '').trim();
  if (!value || /海外メディアの記事\s*[:：]|<<<|DEAF_NAVI_WORLD_SPLIT/.test(value)) return true;
  if (translationReviewReason(source, value)) return true;
  if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(value)) return true;
  // Kana may legitimately be unchanged when the source is already Japanese.
  if (value === source && !/[\u3041-\u3096\u30a1-\u30fa]/.test(source)) return true;
  return false;
}

export function articleCacheKey(article) {
  return `${article.originalTitle ?? ''}\n${article.originalSummary ?? ''}`;
}

export function localTranslationKey(article) {
  return JSON.stringify([article.id, article.sourceUrl, article.originalTitle, article.originalSummary]);
}

export function createTranslationCache(articles, postEditProvider) {
  const text = new Map();
  const cachedArticles = new Map();
  const local = new Map();
  for (const article of articles) {
    const titleOk = !isWeakJapaneseTranslation(article.originalTitle, article.title);
    const summaryOk = !isWeakJapaneseTranslation(article.originalSummary, article.summary);
    // The other maps are keyed by text only and would hand a rule result to
    // another publisher. Bind it to the article it was read from.
    if (LOCAL_PROVIDERS.test(article.translationProvider ?? '')) {
      if (article.translationProvider === LOCAL_TRANSLATION_PROVIDER && titleOk && summaryOk) {
        local.set(localTranslationKey(article), { title: article.title, summary: article.summary });
      }
      continue;
    }
    if (titleOk && article.originalTitle) text.set(article.originalTitle, article.title);
    if (summaryOk && article.originalSummary) text.set(article.originalSummary, article.summary);
    if (titleOk && summaryOk && article.originalTitle && article.originalSummary) {
      cachedArticles.set(articleCacheKey(article), {
        title: article.title, summary: article.summary,
        postEdited: article.japanesePostEditProvider === postEditProvider,
        engine: article.japanesePostEditEngine??'unknown',
        model: article.japanesePostEditModel??null,
      });
    }
  }
  return { text, articles: cachedArticles, local };
}

export function assertJapaneseTranslations(articles) {
  const invalid = articles.filter((article) =>
    isWeakJapaneseTranslation(article.originalTitle, article.title)
    || isWeakJapaneseTranslation(article.originalSummary, article.summary));
  if (invalid.length) {
    throw new Error(`World-JP has ${invalid.length}/${articles.length} untranslated articles; keep the previous published snapshot.`);
  }
}

export function makeTranslationBatches(texts, maxChars = 1600) {
  const batches = [];
  let current = [], chars = 0;
  for (const text of texts) {
    const size = text.length + SEPARATOR.length + 2;
    if (current.length && chars + size > maxChars) {
      batches.push(current);
      current = [];
      chars = 0;
    }
    current.push(text);
    chars += size;
  }
  if (current.length) batches.push(current);
  return batches;
}

function translationError(message, retryable = false, retryAfterMs = 0, status = null) {
  return Object.assign(new Error(message), { retryable, retryAfterMs, status });
}

function retryAfterMs(value) {
  if (!value) return 0;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? Math.max(0, seconds * 1000) : Math.max(0, Date.parse(value) - Date.now()) || 0;
}

/** 429 is deferred across runs. Retry transient server/network errors only. */
export async function translateBatch(texts, { fetchImpl = fetch, sleep = wait, retries = 2, split = true } = {}) {
  if (!texts.length) return [];
  // Expand the Brazilian sign-language acronym before machine translation.
  const prepared = texts.map((text) => hasLibrasSignContext(text) && !/São Paulo São Libras/iu.test(text)
    ? text.replace(/\blibras\b/giu, 'Língua Brasileira de Sinais') : text);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ja&dt=t&q=${encodeURIComponent(prepared.join(`\n${SEPARATOR}\n`))}`;
  let result;
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(20_000),
        headers: { 'User-Agent': 'DeafNaviWorld/1.0 (+https://github.com/deaf-navi/deaf-navi-web)' },
      });
      if (!response.ok) {
        throw translationError(`translate HTTP ${response.status}`, response.status === 429 || response.status >= 500, retryAfterMs(response.headers?.get('retry-after')), response.status);
      }
      const json = await response.json();
      const value = Array.isArray(json?.[0]) ? json[0].map((part) => part?.[0] ?? '').join('') : '';
      result = value.replace(/\n?\s*<<<\s*DEAF_NAVI_WORLD_SPLIT\s*>>>\s*\n?/g, SEPARATOR).split(SEPARATOR).map(polishJapanese);
      break;
    } catch (error) {
      const retryable = error.retryable ?? (error instanceof TypeError || ['AbortError', 'TimeoutError'].includes(error.name));
      if (error.status === 429 || !retryable || attempt >= retries) throw error;
      // Do not retry earlier than Retry-After; a long cooldown is deferred to the next scheduled run.
      if (error.retryAfterMs > 30_000) throw error;
      await sleep(Math.max(error.retryAfterMs || 0, 1500 * 2 ** attempt));
    }
  }
  if (result.length === texts.length && result.every((value, i) => !isWeakJapaneseTranslation(texts[i], value))) return result;
  if (texts.length === 1) throw translationError('translate returned untranslated or malformed content');
  if (!split) throw Object.assign(new Error('Invalid translation batch'), { malformed: true });
  const middle = Math.ceil(texts.length / 2);
  await sleep(220);
  const left = await translateBatch(texts.slice(0, middle), { fetchImpl, sleep, retries });
  await sleep(220);
  const right = await translateBatch(texts.slice(middle), { fetchImpl, sleep, retries });
  return [...left, ...right];
}

export function polishJapanese(text) {
  return String(text)
    .replace(/\s+/g, ' ')
    .replace(/\s+([、。！？])/g, '$1')
    .replace(/（ /g, '（')
    .replace(/ ）/g, '）')
    .replace(/オーストラリア手話/g, 'Auslan（オーストラリア手話）')
    .replace(/オースラン語/g, 'Auslan')
    .replace(/人工ワウ/g, '人工内耳')
    .replace(/オースラン/g, 'Auslan')
    .replace(/デフコミュニティ/g, 'ろう者コミュニティ')
    .replace(/聴覚障害者コミュニティ/g, 'ろう者コミュニティ')
    .replace(/聴覚障害者および難聴の/g, 'ろう・難聴の')
    .replace(/聴覚障害者および難聴者/g, 'ろう・難聴者')
    .replace(/どれほど耳が遠いのか知りませんでした/g, 'どれほど聞こえていなかったのか気づいていませんでした')
    .replace(/ニュースを「見逃す」のではないかと懸念/g, 'ニュースから取り残される懸念')
    .replace(/6月に最終回を放送する/g, '6月に最終回を迎える')
    .replace(/この物語は(.+?)で解釈されています。?/g, 'この記事は$1で通訳されています。')
    .replace(/キウイの 6 人に 1 人/g, 'ニュージーランド人の6人に1人')
    .replace(/SA の学校/g, '南アフリカの学校')
    .replace(/AI WhatsApp ボット/g, 'WhatsApp対応AIボット')
    .replace(/手話のロックで/g, '手話通訳で')
    .replace(/リオの手話のロック/g, 'ロック・イン・リオの手話通訳')
    .replace(/聞く手: 手話を使ってギャップを埋める/g, '聞こえる手: 手話で隔たりを埋める')
    .replace(/聴覚障害者のための/g, 'ろう者のための')
    .replace(/聴覚障害者向け/g, 'ろう者向け')
    .replace(/Auslan（Auslan（オーストラリア手話））/g, 'Auslan（オーストラリア手話）')
    .replace(/Auslan（オーストラリア手話）のAuslan/g, 'Auslan（オーストラリア手話）')
    .replace(/(?:Auslan（)+オーストラリア手話(?:）)+/g, 'Auslan（オーストラリア手話）')
    .trim();
}

/** Narrow source-specific wording corrections. No network request. */
export function polishJapaneseWithSource(original, translated) {
  let text = String(translated ?? '');
  const source = String(original ?? '');
  if (/哽咽落淚/u.test(source)) text = text.replace(/涙で窒息/gu, '涙で言葉を詰まらせる');
  if (/수어\s*영상/u.test(source)) text = text.replace(/(?:スア|受語|手語)映像/gu, '手話動画');
  if (/전주시정|시정[·・]\s*생활/u.test(source)) {
    text = text.replace(/全州是正/gu, '全州市政').replace(/是正・生活情報/gu, '市政・生活情報');
  }
  return text;
}
