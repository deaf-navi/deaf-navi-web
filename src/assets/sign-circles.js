function e(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
export const pageSize = 30;
const contact = '/submit/?form=contact&amp;scope=site#contact';
const icon = key => `<svg class="sc-icon" aria-hidden="true" width="20" height="20"><use href="#sc-icon-${key}"/></svg>`;
const date = value => `<time datetime="${value}">${value.replace(/-(\d+)-(\d+)/,(_,m,d)=>`年${+m}月${+d}日`)}</time>`;
const contactLink = `<a href="${contact}">修正・追加・削除のご連絡</a>`;
export function renderSlot(s, saved=false, interactive=true) {
  const time = s.start ? s.start+'〜'+(s.end || '') : (s.end?'〜'+s.end:'');
  const older = /^20(?:0\d|1\d|2[0-4])(?:年|-|$)/.test(s.asOf||'');
  const kind = s.time;
  // A multi-venue meeting is not a single map destination.
  const venue = s.venue && !/(?:／|または|ほか|など|ほぼ|他|各所|未定|オンライン|要確認|異な|不定|市内$|・.*館)/.test(s.venue) ?
    `<a class="sc-route" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(s.pref+(s.city||'')+' '+s.venue.replace(/^主に/,'') )}" rel="noreferrer">${e(s.venue)}${icon('link')}</a>` : e(s.venue||'会場は要確認');
  const scene = parseInt(s.id.slice(0,4),16);
  const local = scene%3===0;
  // Alternate regional artwork with the directory's everyday scenes.
  const artwork = local ? s.motif : [0,1,2,3,5,6,7,8][scene%8];
  return `<li data-slot="${s.id}" data-prefecture="${s.pref}" data-region="${s.block}" data-days="${s.days.join(',')}" data-time="${kind}">
    <article>
      <span aria-hidden="true" class="sc-scene${local?' sc-motif':''}" data-scene="${artwork}"></span>
      <div class="sc-name"><p><b>${s.pref}</b>${e(s.city||'')}</p><h3>${e(s.name)}</h3>
        <p class="sc-venue">${icon('pin')}<span>${venue}</span></p>
      </div>
      <div class="sc-activity">${icon(kind||'clock')}<div>${time?`<strong>${time}</strong>`:''}<p>${e(s.when||'日程は要確認')}</p></div></div>
${interactive?`      <button class="sc-save" type="button" aria-label="${e(s.name)} ${e(s.when||'')} ${time}をお気に入りに登録" aria-pressed="${saved}">${icon('heart')}</button>`:''}
${older?`      <p class="sc-note sc-old">${e(s.asOf)}の資料です。現在の活動状況は主催者にご確認ください。</p>`:''}
${s.note?`      <p class="sc-note">${e(s.note)}</p>`:''}
      <details class="sc-ref"><summary>参照元・参照日${icon('down')}</summary>
        <p><a href="${e(s.url)}" rel="noreferrer">${e(s.source)}${icon('link')}</a></p>
        <p>参照日 ${date(s.checked)}${s.asOf?`　資料の時点　${e(s.asOf)}`:''}</p>
        ${contactLink}
      </details>
    </article>
  </li>`;
}

// Legacy bookmarks can specify several days. Keep the first valid choice.
export function selectedDay(value) {
  return value.split(',').find(d=>/^[1-7]$/.test(d)) || '';
}

// Index zero contains all eligible slots, including unpublished schedules.
export function weekdayGroups(items) {
  const groups = [items, ...Array.from({length:7},()=>[])];
  for (const item of items) {
    for (const day of new Set(item.days)) groups[day].push(item);
  }
  return groups;
}

// Round-robin order is the tie-breaker for meetings starting at the same time.
export function acrossPrefectures(items) {
  const known = [], partial = [], undated = [];
  for (const item of items) {
    const group = item.days.length && item.start && item.venue ? known :
      item.days.length || item.start || item.venue ? partial : undated;
    group.push(item);
  }
  return [known,partial,undated].flatMap(group=>{
    const byPref = new Map();
    const rounds = [];
    for (const item of group) {
      const index = byPref.get(item.pref) || 0;
      (rounds[index] ||= []).push(item);
      byPref.set(item.pref,index+1);
    }
    return rounds.flat();
  });
}

// Times are validated as HH:mm. Keep approximate times last within each period
// and unscheduled meetings last overall, even when showing evenings first.
const periods = {am:0,pm:1,night:2};
export function sortByStart(items, order='asc') {
  const direction = order==='desc' ? -1 : 1;
  return [...items].sort((a,b)=>{
    if (!a.time || !b.time) return Number(!!b.time)-Number(!!a.time);
    if (a.time!==b.time) return direction*(periods[a.time]-periods[b.time]);
    if (!a.start || !b.start) return Number(!!b.start)-Number(!!a.start);
    if (a.start===b.start) return 0;
    return a.start<b.start ? -direction : direction;
  });
}

// A shared URL may specify a different region without changing the visitor's home.
export function resolveArea(params, savedArea, owners, parents=new Map()) {
  const pref = params.get('pref');
  const block = params.get('region');
  const isBlock = id => [...owners.values()].includes(id);
  const district = params.get('area');
  const fromDistrict = id => {
    const parent = parents.get(id);
    return {block:owners.get(parent),pref:parent,district:id};
  };
  // A narrower selection must belong to the requested prefecture or block.
  if (parents.has(district)) {
    const parent = parents.get(district);
    if (owners.has(pref) ? pref===parent : !block || block===owners.get(parent)) return fromDistrict(district);
  }
  if (owners.has(pref)) return {pref,block:owners.get(pref)};
  if (block==='all' || isBlock(block)) return {pref:'',block:block==='all'?'':block};
  if (parents.has(savedArea)) return fromDistrict(savedArea);
  if (owners.has(savedArea)) return {pref:savedArea,block:owners.get(savedArea)};
  return {pref:'',block:isBlock(savedArea)?savedArea:'kanto'};
}

function startDirectory() {
  const get = id => document.getElementById('sc-'+id);
  const all = selector => [...document.querySelectorAll(selector)];
  const form = get('filters');
  const scope = document.getElementById('main').dataset;
  const localPref = scope.prefecture;
  const initialPage = Number(scope.page)||1;
  const localPages = get('area-pages');
  const paths = new Map(all('[data-directory]').map(a=>[a.dataset.directory,a.pathname]));
  const { q, time, sort } = form.elements;
  const order = get('order');
  const region = get('region');
  const areas = all('.sc-prefs button');
  const districts = all('#sc-districts button');
  const parents = new Map(districts.map(b=>[b.dataset.district,b.dataset.parent]));
  const names = new Map([...region.options].map(o=>[o.value,o.getAttribute('aria-label')||o.textContent]));
  const clearPref = document.querySelector('.sc-clear-pref');
  const blockButtons = all('.sc-atlas button');
  const dayOptions = all('.sc-days input');
  const favorites = get('saved');
  const storageKey = 'dn-circle-saved-v1';
  const areaKey = 'dn-circle-area-v1';
  const remember = get('remember');
  const home = get('home');
  const message = get('area-message');
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
  const pressed = (el,yes) => el.setAttribute('aria-pressed',String(yes));
  const list = get('list');
  const hero = get('landscape');
  const caption = get('caption');
  const nationalTitle = caption.textContent;
  const items = JSON.parse(get('directory').textContent).map(s=>({
    ...s, text:normalize([s.pref,s.city,s.name,s.venue,s.when,s.note].filter(Boolean).join(' ')),
  }));
  const saved = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    // Prefecture pages only carry their own rows. Keep favorites from other regions.
    if (Array.isArray(stored)) {
      const ids = new Set(items.map(s=>s.id));
      for (const id of stored) if (typeof id==='string' && (localPref ? /^[a-f0-9]{16}$/.test(id) : ids.has(id))) saved.add(id);
    }
  } catch { /* Private browsing can disable storage. */ }

  let pref = '', page = 1, onlySaved = false;
  let block = '', district = '';
  const owners = new Map(areas.map(b=>[b.dataset.pref,b.dataset.owner]));
  const owner = name => owners.get(name);
  const groupFor = id => blockButtons.find(b=>b.dataset.block===id);
  const labelFor = area => groupFor(area)?.textContent || names.get(area) || area;
  // The Hokkaido block and the whole prefecture are the same search.
  const currentArea = () => district || (block==='hokkaido' ? block : pref || block);
  function readHome() {
    try {
      const area=localStorage.getItem(areaKey);
      if (area==='北海道') return 'hokkaido';
      return owner(area)||groupFor(area)||parents.has(area) ? area : '';
    } catch { return ''; }
  }
  let savedArea = readHome();
  function useHome(params = new URLSearchParams()) {
    ({pref,block,district=''} = resolveArea(params, savedArea, owners, parents));
  }
  const plainList = () => !district && !form.elements.day.value && !time.value &&
    sort.value==='asc' && !q.value.trim() && !onlySaved;
  function restore() {
    const params = new URLSearchParams(location.search);
    savedArea=readHome();
    if (localPref) params.set('pref',localPref);
    useHome(params);
    q.value = (params.get('q')||'').slice(0,q.maxLength);
    time.value = params.get('time') || '';
    if (time.selectedIndex<0) time.value = '';
    const previous = params.get('day') || '';
    dayOptions[Number(selectedDay(previous))].checked = true;
    sort.value = params.get('sort')==='desc' ? 'desc' : 'asc';
    onlySaved = params.get('saved')==='1';
    page = Math.max(1,parseInt(params.get('page'),10)||(plainList()?initialPage:1));
    render(previous !== form.elements.day.value);
  }

  function updateUrl(navigate=false) {
    const url = new URL(location.href);
    const areaPath = localPref && paths.get(pref);
    if (navigate) {
      url.pathname=areaPath || '/connect/sign-circle/';
      url.hash='';
    }
    const values = {region:areaPath?'':block||'all',pref:areaPath?'':pref,area:district,day:form.elements.day.value,time:time.value,
      sort:sort.value==='desc'?'desc':'',q:q.value.trim(),saved:onlySaved?'1':'',page:page>1&&!(areaPath&&plainList()&&page===initialPage)?page:''};
    // Keep the region explicit so shared results work with different local preferences.
    for (const [k,v] of Object.entries(values)) {
      if (v) url.searchParams.set(k,v);
      else url.searchParams.delete(k);
    }
    if (navigate) location.assign(url);
    else if (location.href!==url.href) history.replaceState(history.state,'',url);
  }

  function render(write=true) {
    // A static region owns only its own listings. Never show an empty search
    // for a different prefecture under the original title and canonical URL.
    if (localPref && (pref!==localPref || (write && plainList() && page!==initialPage))) {
      updateUrl(true);
      return;
    }
    const selected = currentArea();
    region.value = selected;
    const group = groupFor(block);
    const name = selected ? labelFor(selected) : '全国';
    const isHome = !!savedArea && savedArea===selected;
    remember.hidden=!group;
    remember.classList.toggle('is-saved',isHome);
    remember.querySelector('span').textContent=isHome ? '保存を解除' : 'この地域を保存';
    remember.setAttribute('aria-label',isHome ? name+'の保存を解除' : name+'をこのブラウザーの初期地域に保存');
    home.hidden=!savedArea||isHome;
    home.textContent=savedArea ? '保存した'+labelFor(savedArea)+'へ' : '';
    message.textContent=isHome ? '次回は'+name+'から表示します。' : '';
    clearPref.textContent=group ? (district?pref:group.textContent)+'全域へ' : '';
    const artwork = group ? '/circle-'+block+'.webp' : '/sign-circle.webp';
    if (hero.getAttribute('src')!==artwork) hero.src=artwork;
    caption.textContent=group ? name : nationalTitle;
    get('blocks').hidden=!!block;
    get('prefs').hidden=!block;
    get('all').hidden=!block;
    get('area-title').querySelector('span').textContent=group?.textContent || '地域から探す';
    for (const btn of blockButtons) pressed(btn,btn.dataset.block===block);
    for (const path of all('[data-shape]')) path.classList.toggle('active',path.dataset.shape===block);
    for (const path of all('[data-area]')) path.classList.toggle('selected',path.dataset.area===pref);
    const parent = block==='hokkaido' ? '北海道' : pref;
    get('prefs').classList.toggle('sc-single',block==='hokkaido');
    for (const btn of areas) {
      btn.hidden = btn.dataset.owner!==block;
      pressed(btn,btn.dataset.pref===parent && !(block==='hokkaido' && district));
    }
    const panel = get('districts');
    panel.hidden = !districts.some(b=>b.dataset.parent===parent);
    panel.querySelector('p').hidden = block==='hokkaido';
    panel.setAttribute('aria-label',parent+'のエリアで絞り込む');
    for (const btn of districts) {
      btn.hidden = btn.dataset.parent!==parent;
      pressed(btn,btn.dataset.district===district);
    }
    clearPref.hidden = !pref || block==='hokkaido';
    pressed(favorites,onlySaved);
    get('saved-count').textContent = saved.size;
    const words = normalize(q.value.trim()).split(/\s+/).filter(Boolean);
    const local = items.filter(s=>(!pref || s.pref===pref) && (!block || s.block===block) &&
      (!district || s.district===district));
    const eligible = local.filter(s=>(!onlySaved || saved.has(s.id)) &&
      (!time.value || time.value===s.time) && words.every(w=>s.text.includes(w)));
    // Each count predicts the result of changing only the day.
    const groups = weekdayGroups(eligible);
    const filtered = groups[Number(form.elements.day.value)];
    const matches = sortByStart(pref ? filtered : acrossPrefectures(filtered),sort.value);
    for (const input of dayOptions) {
      const matching = groups[Number(input.value)];
      const label = input.closest('label');
      const text = label.querySelector('b').textContent + (input.value?'曜日':'');
      label.querySelector('small').textContent = matching.length;
      input.setAttribute('aria-label',text+' '+matching.length+'件');
    }
    const pages = Math.max(1,Math.ceil(matches.length/pageSize));
    page = Math.min(page,pages);
    // Build just one page, even with thousands of records nationwide.
    const visible = matches.slice((page-1)*pageSize,page*pageSize);
    list.innerHTML=visible.map(s=>renderSlot(s,saved.has(s.id))).join('');
    get('location').textContent = name;
    get('number').textContent = !local.length?'掲載準備中':matches.length+'件';
    const staticPaging=localPages && plainList() && page===initialPage;
    if (localPages) localPages.hidden=!staticPaging;
    get('pages').hidden = pages<2 || staticPaging;
    get('pages').querySelector('span').textContent=page+' / '+pages+' ページ';
    get('prev').disabled = page===1;
    get('next').disabled = page===pages;
    const empty = get('empty');
    empty.hidden = matches.length>0;
    if (!matches.length) {
      const noStars = onlySaved && !saved.size;
      const elsewhere = onlySaved && !noStars && !local.some(s=>saved.has(s.id));
      empty.querySelector('h3').textContent = !local.length ? name+'の情報を集めています' :
        noStars?'お気に入りはまだありません':'条件に合う掲載がありません';
      empty.querySelector('p').textContent = !local.length ? 'この地域の公開情報をご存じの方は、ぜひお知らせください。' :
        noStars?'一覧のハートを押すと、この端末で見返せます。' :
        elsewhere?'この地域にはお気に入りがありません。「全国へ」を選ぶと、ほかの地域も探せます。':'曜日や時間帯を外すと、日程の公表がないサークルも探せます。';
    }
    if (write) updateUrl();
  }
  function filter() { page=1; render(); }
  function jump() {
    get('results').focus({preventScroll:true});
    get('results').scrollIntoView({block:'start'});
  }
  function selectPref(name) {
    pref = name===pref && !district ? '' : name;
    district=''; block=owner(name); filter();
  }
  function selectDistrict(id) {
    pref=parents.get(id); block=owner(pref);
    district=id===district?'':id; filter();
  }
  function selectBlock(id) {
    district=''; pref=localPref && id==='hokkaido'?'北海道':''; block=id; filter();
  }
  const focusArea = ()=>get('area-title').focus({preventScroll:true});
  remember.addEventListener('click',()=>{
    const area=currentArea();
    if (!area) return;
    try {
      if (area===savedArea) {
        localStorage.removeItem(areaKey);
        savedArea='';
      } else {
        localStorage.setItem(areaKey,area);
        savedArea=area;
      }
    } catch {
      message.textContent='このブラウザーでは地域の保存設定を変更できません。';
      return;
    }
    render(false);
    if (!savedArea) message.textContent='保存を解除しました。次回は関東から表示します。';
  });
  home.addEventListener('click',()=>{useHome();filter();focusArea();});
  get('all').addEventListener('click',()=>{selectBlock('');focusArea();});
  for (const b of all('[data-choose]')) b.addEventListener('click',()=>{
    selectBlock(b.dataset.choose);focusArea();
  });
  for (const b of blockButtons) b.addEventListener('click',()=>selectBlock(b.dataset.block));
  for (const p of all('[data-area]')) p.addEventListener('click',()=>selectPref(p.dataset.area));
  for (const b of areas) b.addEventListener('click',()=>selectPref(b.dataset.pref));
  for (const b of districts) b.addEventListener('click',()=>selectDistrict(b.dataset.district));
  clearPref.addEventListener('click',()=>{
    if (district) selectPref(pref);
    else selectBlock(block);
    region.focus();
  });
  region.addEventListener('change',()=>{
    if (parents.has(region.value)) selectDistrict(region.value);
    else if (owner(region.value)) selectPref(region.value);
    else selectBlock(region.value);
  });
  for (const input of dayOptions) input.addEventListener('change',filter);
  time.addEventListener('change',filter);
  order.addEventListener('change',filter);
  q.addEventListener('input',event=>{ if (!event.isComposing) filter(); });
  q.addEventListener('compositionend',filter);
  form.addEventListener('submit',event=>{ event.preventDefault(); filter(); jump(); });
  favorites.addEventListener('click',()=>{onlySaved=!onlySaved;filter();});
  list.addEventListener('click',event=>{
    const button=event.target.closest('.sc-save');
    if (!button) return;
    const id=button.closest('li').dataset.slot;
    if (!saved.delete(id)) saved.add(id);
    pressed(button,saved.has(id));
    try {
      localStorage.setItem(storageKey,JSON.stringify([...saved]));
      get('message').textContent='';
    } catch { get('message').textContent='この環境ではお気に入りはページを閉じるまで有効です。'; }
    get('saved-count').textContent=saved.size;
    if (onlySaved) { render(); get('results').focus(); }
  });
  get('reset').addEventListener('click',()=>{
    form.reset(); onlySaved=false; savedArea=readHome(); page=1;
    if (localPref) { useHome(new URLSearchParams({pref:localPref})); render(); return; }
    useHome(); render(false);
    const url=new URL(location.href);
    for (const k of ['region','pref','area','day','time','sort','q','saved','page']) url.searchParams.delete(k);
    history.replaceState(history.state,'',url);
  });
  for (const [id,offset] of [['prev',-1],['next',1]]) get(id).addEventListener('click',()=>{
    page+=offset;render();jump();
  });
  window.addEventListener('popstate',restore);
  // Keep the real tab order in sync with the one- and two-column layouts.
  // Share the same controls, selected region and saved settings in both.
  const wide = matchMedia('(min-width: 940px)');
  const panel = get('areas');
  const columns = panel.parentElement;
  const map = get('map');
  const places = panel.querySelector('.sc-place');
  const actions = panel.querySelector('.sc-area-actions');
  const back = document.querySelector('.sc-back');
  let lastScroll = window.scrollY;
  function arrange() {
    back.classList.remove('sc-quick');
    back.textContent = wide.matches ? '検索条件に戻る ↑' : '曜日・時間帯に戻る ↑';
    back.href = '#sc-conditions';
    for (const option of time.options) {
      if (wide.matches) option.removeAttribute('label');
      else option.label=option.dataset.short;
    }
    lastScroll=window.scrollY;
    if (wide.matches) {
      window.removeEventListener('scroll',showReturn);
      columns.prepend(panel);
      panel.append(places);
      places.append(actions,message);
    } else {
      window.addEventListener('scroll',showReturn,{passive:true});
      form.prepend(panel);
      map.append(places);
      panel.append(actions,message);
    }
    map.open=wide.matches || location.hash==='#sc-areas';
  }
  // A short upward scroll brings the existing return link within reach.
  // Keep it at the end of the list during normal downward reading.
  function showReturn() {
    const y = window.scrollY;
    if (Math.abs(y-lastScroll)<12) return;
    back.classList.toggle('sc-quick',y<lastScroll && get('results').getBoundingClientRect().bottom<0);
    lastScroll=y;
  }
  arrange();
  wide.addEventListener('change',arrange);
  window.addEventListener('hashchange',()=>{
    if (location.hash==='#sc-areas' && !wide.matches) map.open=true;
  });
  restore();
  get('areas').hidden=form.hidden=order.hidden=favorites.hidden=false;
}

if (typeof document !== 'undefined') startDirectory();
