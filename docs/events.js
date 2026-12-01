import {eventDeadline,deadlineLabel} from './event-deadline.js';
import {cafeFeedEvents, renderCafeEvent, eventRowPeriod} from './event-cafe-feed.js?v=20261202retention';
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
(()=>{
 if(typeof document==='undefined')return;
 const form=document.querySelector('#event-filters');if(!form)return;
 const rows=[...document.querySelectorAll('[data-event]')], buttons=[...document.querySelectorAll('[data-period]')];
 const controls={q:document.querySelector('#event-query'),region:document.querySelector('#event-region'),prefecture:document.querySelector('#event-prefecture'),kind:document.querySelector('#event-kind'),month:document.querySelector('#event-month'),communication:document.querySelector('#event-communication')};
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
 const normalize=s=>s.normalize('NFKC').toLowerCase().trim();
 function apply(sync=true){
  const now=Date.now(), stale=Number(document.querySelector('[data-recheck-ms]').dataset.recheckMs);let count=0;
  const tokens=normalize(controls.q.value).split(/\s+/).filter(Boolean);
  const window=eventDateWindow(range,now);
  for(const row of rows){
   const d=row.dataset, state=eventRowPeriod(d,now,stale);
   for (const node of row.querySelectorAll('[data-event-deadline]')) {
     node.textContent=deadlineLabel(eventDeadline({applicationDeadline:node.dataset.eventDeadline,deadlineScope:node.dataset.deadlineScope},now));
   }
   const retryNote=row.querySelector('[data-source-retry]');if(retryNote)retryNote.hidden=state==='past'||state==='cancelled';
   row.querySelector('[data-event-state]').textContent=d.status==='cancelled'?'中止の告知':state==='upcoming'&&d.status==='closed'?'受付終了の告知':state==='upcoming'&&d.scheduleConfirmed==='false'?'日程確認中':labels[state];
   row.hidden=(controls.communication.value&&!row.querySelector('[data-communication]').dataset.communication.split(' ').includes(controls.communication.value))||state!==period||!tokens.every(t=>normalize(d.search).includes(t))||!matchesRegion(d.prefecture,controls.region.value)||(controls.prefecture.value&&d.prefecture!==controls.prefecture.value)||(controls.kind.value&&d.kind!==controls.kind.value)||(controls.month.value&&!(d.start.slice(0,7)<=controls.month.value&&d.end.slice(0,7)>=controls.month.value))||(window&&(d.end<window[0]||d.start>window[1]));if(!row.hidden)count++;
  }
  // Past announcements read newest first; upcoming events read nearest first.
  // Moving a row while an input blurs can cancel its native summary click.
  if(sortedPeriod!==period){rows.sort((a,b)=>(period==='past'?-1:1)*a.dataset.start.localeCompare(b.dataset.start)).forEach(row=>row.parentElement.appendChild(row));sortedPeriod=period;}
  const countText=count===0&&cafeState!=='ready'?(cafeState==='loading'?'件数を読み込み中':'件数未取得'):`${count}件`;
  const locationLabel = controls.prefecture.value || (controls.region.value && controls.region.selectedOptions[0].text);
  document.querySelector('#event-count').textContent=`${range==='weekend'?'今週末':range==='month'?'今月':labels[period]}${locationLabel?' · '+locationLabel:''} ${countText}${cafeState==='loading'?'（手話カフェを読み込み中）':cafeState==='failed'?'（手話カフェは未取得）':''}`;document.querySelector('#event-empty').hidden=count>0||cafeState!=='ready';
  const selected=[controls.kind,controls.month,controls.communication].filter(input=>input.value).length;
  document.querySelector('#event-filter-summary').textContent='種類・開催月・情報の受け取り方で絞り込む'+(selected?'（'+selected+'件選択中）':'');
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.period===period));
  for(const button of quick)button.setAttribute('aria-pressed',String(period==='upcoming'&&range===button.dataset.range));
  if(sync){const url=new URL(location.href);for(const[key,input]of Object.entries(controls)){input.value?url.searchParams.set(key,input.value):url.searchParams.delete(key)}period==='upcoming'?url.searchParams.delete('period'):url.searchParams.set('period',period);range?url.searchParams.set('range',range):url.searchParams.delete('range');history.replaceState(null,'',url);}
 }
 function restore(useSaved=false){const params=new URLSearchParams(location.search);period=labels[params.get('period')]?params.get('period'):'upcoming';for(const[key,input]of Object.entries(controls))input.value=(params.get(key)||'').slice(0,200);range=period==='upcoming'&&!controls.month.value&&['weekend','month'].includes(params.get('range'))?params.get('range'):'';
  const savedRegion = savedLocation('region'), savedPrefecture = savedLocation('prefecture');
  remember.checked = Boolean(savedRegion || savedPrefecture);
  const useLocation = useSaved && ![...Object.keys(controls), 'period', 'range'].some(key => params.has(key));
  const prefecture = useLocation ? savedPrefecture : params.get('prefecture');
  const region = useLocation ? savedRegion : params.get('region');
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
  document.querySelector('.event-more-filters').open=Boolean(controls.kind.value||controls.month.value||controls.communication.value);
  document.querySelector('.event-history').open=period!=='upcoming';apply(useSaved&&Boolean(controls.region.value||controls.prefecture.value))}
 let cafeState='loading';
 form.hidden=false;document.querySelector('.event-browse').hidden=false;document.querySelector('.event-periods').hidden=false;document.querySelector('[data-event-empty-reset]').hidden=false;
 form.addEventListener('submit',e=>{e.preventDefault();apply()});
 form.addEventListener('input',e=>{
  if(e.target===controls.month)range='';
  if(e.target!==controls.region)apply();
 });
 form.addEventListener('change',e=>{
  if(e.target===controls.region)updatePrefectures();
  if([remember,controls.region,controls.prefecture].includes(e.target))saveRegion();
  apply();
 });
 form.addEventListener('reset',()=>{setTimeout(()=>{
  period='upcoming';range='';updatePrefectures('');remember.checked=false;saveRegion();
  document.querySelector('.event-history').open=false;apply();controls.q.focus();
 },0)});
 quick.forEach(button=>button.addEventListener('click',()=>{period='upcoming';range=button.dataset.range;controls.month.value='';document.querySelector('.event-history').open=false;apply()}));
 buttons.forEach(button=>button.addEventListener('click',()=>{period=button.dataset.period;range='';apply()}));window.addEventListener('popstate',()=>restore());document.addEventListener('visibilitychange',()=>{if(!document.hidden)apply(false)});setInterval(()=>{if(!document.hidden)apply(false)},60000);restore(true);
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
   rows.push(...fragment.content.querySelectorAll('[data-event]'));
   document.querySelector('.event-list').appendChild(fragment.content);
   cafeState='ready';notice.hidden=true;sortedPeriod=undefined;apply(false);
  })
  .catch(()=>{cafeState='failed';notice.textContent='手話カフェの開催情報を読み込めませんでした。手話カフェイベント一覧からご覧ください。';apply(false)})
  .finally(()=>clearTimeout(timeout));
})();
