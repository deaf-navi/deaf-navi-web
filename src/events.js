import {eventDeadline,deadlineLabel,scheduledDateLabel} from './event-deadline.js?v=20261222period';
import {cafeFeedEvents, renderCafeEvent, eventRowPeriod} from './event-cafe-feed.js?v=20261230listing';
// Calendar windows use Japan time, including Sunday and month/year boundaries.
export function eventDateWindow(range, now = Date.now()) {
 const day=new Date(now+9*3600000), today=day.toISOString().slice(0,10);
 if(range==='month')return [today, new Date(Date.UTC(day.getUTCFullYear(),day.getUTCMonth()+1,0)).toISOString().slice(0,10)];
 if(range==='weekend'){
  const weekday=day.getUTCDay(), offset=weekday===0?0:6-weekday;
  const start=new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10);
  const end=new Date(Date.parse(start)+(weekday===0?0:1)*86400000).toISOString().slice(0,10);
  return [start,end];
 }
 return null;
}

// Browsers without a month picker show a text field, so accept common spellings and ignore partial input.
export function eventMonth(value) {
 const [, year, month] = /^(\d{4})\s*[-/.年]\s*(\d{1,2})\s*月?$/.exec(value.normalize('NFKC').trim()) || [];
 return month >= 1 && month <= 12 ? year + '-' + month.padStart(2, '0') : '';
}

// Only the static row data is indexed. Deadlines and periods are evaluated at display time.
const normalize = value => value.normalize('NFKC').toLowerCase().trim();

function indexEvent(row) {
 const data = row.dataset;
 return {
  row, data, text: normalize(data.search),
  methods: row.querySelector('[data-communication]').dataset.communication.split(' '),
  stateLabel: row.querySelector('[data-event-state]'),
  retryNote: row.querySelector('[data-source-retry]'),
  deadlines: [...row.querySelectorAll('[data-event-deadline]')].map(node => ({
   node, fields: { applicationDeadline: node.dataset.eventDeadline, deadlineScope: node.dataset.deadlineScope },
  })),
 };
}

export function matchesEvent({ data, text, methods }, { terms, kind, month, communication, dates, prefecture }) {
 if (kind && data.kind !== kind) return false;
 if (prefecture && data.prefecture !== prefecture) return false;
 if (communication && !methods.includes(communication)) return false;
 if (month && (data.start.slice(0,7) > month || data.end.slice(0,7) < month)) return false;
 if (dates && (data.end < dates[0] || data.start > dates[1])) return false;
 return terms.every(term => text.includes(term));
}

export const EVENTS_PER_PAGE = 12;

export function eventPageBounds(count, requested, pageSize = EVENTS_PER_PAGE) {
 const pages = Math.max(1, Math.ceil(count / pageSize));
 const page = Number.isSafeInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
 const start = (page - 1) * pageSize;
 return { page, pages, start, end: Math.min(count, start + pageSize) };
}

function setText(node, text) {
 if (node.textContent !== text) node.textContent = text;
}

(()=>{
 if(typeof document==='undefined')return;
 const form=document.querySelector('#event-filters');if(!form)return;
 const rows = [...document.querySelectorAll('[data-event]')].map(indexEvent);
 const buttons = [...document.querySelectorAll('[data-period]')];
 const cafeToggle = document.querySelector('#event-cafe-toggle');
 const stale = Number(document.querySelector('[data-recheck-ms]').dataset.recheckMs);
 const countLabel = document.querySelector('#event-count');
 const empty = document.querySelector('#event-empty');
 const filterSummary = document.querySelector('#event-filter-summary');
 const results = document.querySelector('#event-results');
 const pageRange = results.querySelector('.event-range');
 const pager = document.querySelector('.event-pager');
 const pageNumber = pager.querySelector('#event-page-number');
 const previous = pager.querySelector('[data-step="-1"]');
 const next = pager.querySelector('[data-step="1"]');
 const returnLink = document.querySelector('[data-event-return]');
 const more = document.querySelector('.event-more-filters');
 let requestedPage = 1;
 let anchorId = '';
 function showResults() {
  results.focus({preventScroll: true});
  results.scrollIntoView({block: 'start'});
 }
 function filterChanged() {
  requestedPage = 1;
  anchorId = '';
  apply();
 }
 const historyPanel = document.querySelector('.event-history');
 const controls={q:document.querySelector('#event-query'),region:document.querySelector('#event-region'),prefecture:document.querySelector('#event-prefecture'),kind:document.querySelector('#event-kind'),month:document.querySelector('#event-month'),communication:document.querySelector('#event-communication')};
 if(controls.month.type!=='month')controls.month.placeholder='例：2026-12';
 const labels={upcoming:'開催予定',past:'過去の告知',review:'最新状況は公式案内へ',cancelled:'中止の告知'};let period='upcoming', range='', sortedPeriod;
 const quick=[...document.querySelectorAll('[data-range]')], remember=document.querySelector('#event-remember-region');
 const prefectureOptions = [...controls.prefecture.options];
 const optionByPrefecture = new Map(prefectureOptions.map(option => [option.value, option]));
 function matchesRegion(prefecture, region) {
  if (!region) return true;
  if (region === 'online') return prefecture === 'オンライン';
  const option = optionByPrefecture.get(prefecture);
  return option?.dataset.region === region || option?.dataset.formerRegion === region;
 }

 function updatePrefectures(value = controls.prefecture.value) {
  const region = controls.region.value;
  const options = prefectureOptions.filter(option => !option.value || matchesRegion(option.value, region));
  controls.prefecture.replaceChildren(...options);
  controls.prefecture.value = options.some(option => option.value === value) ? value : '';
  controls.prefecture.disabled = region === 'online';
 }
 function savedLocation(key) {
  try { return localStorage.getItem('deafnavi.event-' + key) || ''; } catch { return ''; }
 }
 function saveRegion() {
  try {
   for (const key of ['region', 'prefecture']) {
    const storageKey = 'deafnavi.event-' + key;
    if (remember.checked && controls[key].value) localStorage.setItem(storageKey, controls[key].value);
    else localStorage.removeItem(storageKey);
   }
  } catch { /* Search remains usable without storage. */ }
 }
 function updateStatus(entry, state, now) {
  const { data, stateLabel, retryNote, deadlines } = entry;
  for (const {node, fields} of deadlines) {
   setText(node, deadlineLabel(eventDeadline(fields, now), data.status));
  }
  if (retryNote) retryNote.hidden = state !== 'upcoming' ||
   (data.verification === 'verified' && data.retrying !== 'true' && now-Date.parse(data.verified) < stale);
  let label = labels[state];
  if (data.status === 'cancelled') label = '中止の告知';
  else if (state === 'upcoming' && data.status === 'closed') label = '受付終了の告知';
  else if (state === 'upcoming' && data.scheduleConfirmed === 'false') label = '日程確認中';
  else if (state === 'upcoming') label = scheduledDateLabel(data.start, data.end, now);
  entry.row.toggleAttribute('data-warning', state === 'review');
  setText(stateLabel, label);
 }

 function apply(sync = true) {
  const now = Date.now();
  const filters = {
   terms: normalize(controls.q.value).split(/\s+/).filter(Boolean),
   kind: controls.kind.value, month: eventMonth(controls.month.value), communication: controls.communication.value,
   dates: eventDateWindow(range, now), prefecture: controls.prefecture.value,
  };
  const region = controls.region.value;
  // Only reorder on period changes and when the public cafe feed arrives.
  if (sortedPeriod !== period) {
   const order = period === 'past' ? -1 : 1;
   rows.sort((a,b) => order * a.data.start.localeCompare(b.data.start));
   for (const {row} of rows) row.parentElement.appendChild(row);
   sortedPeriod = period;
  }
  const matches = [];
  let cafes = 0;
  for (const entry of rows) {
   const {data} = entry;
   if (eventRowPeriod(data, now) !== period || !matchesRegion(data.prefecture, region) || !matchesEvent(entry, filters)) continue;
   matches.push(entry);
   if (data.kind === 'cafe') cafes++;
  }
  const count = matches.length;
  const target = anchorId ? matches.findIndex(entry => entry.row.id === anchorId) : -1;
  if (target >= 0) requestedPage = Math.floor(target / EVENTS_PER_PAGE) + 1;
  const { page, pages, start, end } = eventPageBounds(count, requestedPage);
  // Only clamp the requested page once the independently loaded cafe events arrive.
  if (cafeState !== 'loading') requestedPage = page;
  const visible = new Set(matches.slice(start, end));
  for (const entry of rows) {
   const show = visible.has(entry);
   if (entry.row.hidden === show) entry.row.hidden = !show;
   if (show) updateStatus(entry, period, now);
  }
  if (target >= 0 && cafeState !== 'loading') {
   matches[target].row.scrollIntoView({block: 'start'});
   anchorId = '';
  }
  pager.hidden = pages < 2;
  previous.disabled = page === 1;
  next.disabled = page === pages;
  setText(pageNumber, page + ' / ' + pages);
  pageRange.hidden = pages < 2;
  if (pageRange.dataset.count !== String(count)) {
   pageRange.dataset.count = String(count);
   const options = Array.from({length: count ? pages : 0}, (_, index) => {
    const bounds = eventPageBounds(count, index + 1);
    return new Option((bounds.start + 1) + '〜' + bounds.end + '件', String(index + 1));
   });
   pageRange.replaceChildren(...options);
  }
  pageRange.value = String(page);
  const ready = cafeState === 'ready';
  const pending = cafeState === 'loading';
  const countText = count || ready ? count + '件' : pending ? '件数を読み込み中' : '件数未取得';
  const warning = ready ? '' : pending ? '（手話カフェを読み込み中）' : '（手話カフェは未取得）';
  const locationLabel = filters.prefecture || (region && controls.region.selectedOptions[0].text);
  const when = range === 'weekend' ? '今週末' : range === 'month' ? '今月' : labels[period];
  setText(countLabel, when + (locationLabel ? ' · ' + locationLabel : '') + ' ' + countText + warning);
  empty.hidden = count > 0 || !ready;

  // A shortcut to the same kind selector. Never overwrite a different selected kind.
  if (cafeToggle) {
   const active = filters.kind === 'cafe';
   cafeToggle.hidden = !ready || Boolean(filters.kind && !active);
   cafeToggle.setAttribute('aria-pressed', String(active));
   setText(cafeToggle, ready ? '手話カフェのみ（' + cafes + '件）' : '手話カフェのみ');
  }
  const selected = [
   filters.kind && (filters.kind !== 'cafe' || !ready) && controls.kind.selectedOptions[0]?.text,
   filters.month && filters.month.replace('-', '年') + '月',
   filters.communication && controls.communication.selectedOptions[0]?.text,
  ].filter(Boolean);
  setText(filterSummary, selected.join('・') || '種類・月・情報保障');
  for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.period === period));
  for (const button of quick) button.setAttribute('aria-pressed', String(period === 'upcoming' && range === button.dataset.range));
  if (sync) updateUrl();
 }

 function updateUrl() {
  const url = new URL(location.href);
  const set = (key, value) => {
   if (value) url.searchParams.set(key, value);
   else url.searchParams.delete(key);
  };
  for (const [key, input] of Object.entries(controls)) set(key, key === 'month' ? eventMonth(input.value) : input.value);
  set('period', period === 'upcoming' ? '' : period);
  set('range', range);
  set('page', requestedPage > 1 ? String(requestedPage) : '');
  if (!anchorId && rows.some(({row}) => '#' + row.id === url.hash)) url.hash = '';
  if (url.href !== location.href) history.replaceState(null, '', url);
 }

 function restore(useSaved = false) {
  const params = new URLSearchParams(location.search);
  const requested = params.get('period');
  requestedPage = Number(params.get('page')) || 1;
  anchorId = location.hash.slice(1);
  period = Object.hasOwn(labels, requested) ? requested : 'upcoming';
  for (const [key, input] of Object.entries(controls)) input.value = (params.get(key) || '').slice(0, 200);
  const quickRange = params.get('range');
  range = period === 'upcoming' && !eventMonth(controls.month.value) && ['weekend', 'month'].includes(quickRange) ? quickRange : '';
  const savedRegion = savedLocation('region'), savedPrefecture = savedLocation('prefecture');
  remember.checked = Boolean(savedRegion || savedPrefecture);
  const useLocation = useSaved && ![...Object.keys(controls), 'period', 'range'].some(key => params.has(key));
  const prefecture = useLocation ? savedPrefecture : params.get('prefecture');
  let region = useLocation ? savedRegion : params.get('region');
  if (region==='koshinetsu' || region==='hokuriku') region = prefecture==='山梨県' ? 'kanto' : 'hokushinetsu';
  if (region==='kinki' && prefecture==='三重県') region = 'tokai';
  // Older shared links and saved preferences used オンライン as a prefecture.
  const previous = optionByPrefecture.get(prefecture)?.dataset;
  if (region === 'chubu' && previous?.formerRegion !== region && !controls.region.querySelector('option[value="chubu"]')) {
   // Keep the original nine-prefecture scope for shared links and saved searches.
   const legacy = new Option('中部（旧区分）', 'chubu');
   legacy.hidden = true;
   controls.region.add(legacy);
  }
  controls.region.value = region && previous?.formerRegion === region ? previous.region : region || (prefecture === 'オンライン' ? 'online' : '');
  if (controls.region.selectedIndex < 0) controls.region.value = '';
  updatePrefectures(prefecture);
  more.open=Boolean((controls.kind.value && controls.kind.value !== 'cafe') || controls.month.value || controls.communication.value);
  historyPanel.open = period !== 'upcoming';
  apply(useSaved && Boolean(controls.region.value || controls.prefecture.value));
 }
 let cafeState='loading';
 form.hidden=false;document.querySelector('.event-browse').hidden=false;document.querySelector('.event-periods').hidden=false;document.querySelector('[data-event-empty-reset]').hidden=false;
 returnLink.hidden = false;
 returnLink.addEventListener('click', event => {
  event.preventDefault();
  form.tabIndex = -1;
  form.focus({preventScroll:true});
  form.scrollIntoView({block:'start'});
 });
 function changePage(value) {
  requestedPage = value;
  anchorId = '';
  apply();
  showResults();
 }
 pageRange.addEventListener('change', () => changePage(Number(pageRange.value)));
 for (const button of [previous, next]) button.addEventListener('click', () => {
  changePage(requestedPage + Number(button.dataset.step));
 });
 form.addEventListener('submit', event => {
  event.preventDefault();
  filterChanged();
  more.open = false;
  showResults();
 });
 controls.q.addEventListener('input', filterChanged);
 form.addEventListener('change', e => {
  if (e.target === controls.q) return;
  if (e.target === controls.month) range = '';
  if (e.target === controls.region) updatePrefectures();
  if ([remember, controls.region, controls.prefecture].includes(e.target)) saveRegion();
  filterChanged();
 });
 cafeToggle?.addEventListener('click', () => {
  controls.kind.value = controls.kind.value === 'cafe' ? '' : 'cafe';
  filterChanged();
 });
 let resetFromResults = false;
 empty.querySelector('button').addEventListener('click', () => { resetFromResults = true; });
 form.addEventListener('reset', () => {
  setTimeout(() => {
   period = 'upcoming';
   range = '';
   updatePrefectures('');
   remember.checked = false;
   saveRegion();
   historyPanel.open = false;
   more.open = false;
   filterChanged();
   if (resetFromResults) showResults();
   resetFromResults = false;
  }, 0);
 });
 quick.forEach(button => button.addEventListener('click', () => {
  period = 'upcoming';
  range = button.dataset.range;
  controls.month.value = '';
  historyPanel.open = false;
  filterChanged();
 }));
 buttons.forEach(button => button.addEventListener('click', () => {
  period = button.dataset.period;
  range = '';
  filterChanged();
 }));
 window.addEventListener('popstate', () => restore());
 window.addEventListener('hashchange', () => {
  anchorId = location.hash.slice(1);
  if (anchorId) apply(false);
 });
 const refresh = () => { if (!document.hidden) apply(false); };
 document.addEventListener('visibilitychange', refresh);
 setInterval(refresh, 60000);
 restore(true);
 const notice=document.querySelector('#event-cafe-status');notice.hidden=false;
 const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),12000);
 const endpoint=new URL('/connect/sign-cafe/events/data.json',location.href), marker=new URLSearchParams(location.search).get('dn_client');
 if(['codex','automation'].includes(marker))endpoint.searchParams.set('dn_client',marker);
 // One same-origin public request; no tracking, persistent cache or per-filter polling.
 fetch(endpoint,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal})
  .then(response=>{if(!response.ok)throw new Error('Cafe feed unavailable');return response.json()})
  .then(feed=>{
   const events=cafeFeedEvents(feed), fragment=document.createElement('template');
   fragment.innerHTML=events.map(renderCafeEvent).join('');
   rows.push(...Array.from(fragment.content.querySelectorAll('[data-event]'), indexEvent));
   document.querySelector('.event-list').appendChild(fragment.content);
   cafeState='ready';notice.hidden=true;sortedPeriod=undefined;apply(false);
  })
  .catch(()=>{cafeState='failed';notice.textContent='手話カフェの開催情報を読み込めませんでした。手話カフェイベント一覧からご覧ください。';apply(false)})
  .finally(()=>clearTimeout(timeout));
})();
