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

function startDirectory() {
  const get = id => document.getElementById('sc-'+id);
  const all = selector => [...document.querySelectorAll(selector)];
  const form = get('filters');
  const { q, time } = form.elements;
  const region = get('region');
  const areas = all('.sc-prefs button');
  const clearPref = document.querySelector('.sc-clear-pref');
  const blockButtons = all('.sc-atlas button');
  const dayOptions = all('.sc-days input');
  const favorites = get('saved');
  const storageKey = 'dn-circle-saved-v1';
  const pageSize = 24;
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
  const pressed = (el,yes) => el.setAttribute('aria-pressed',String(yes));
  const items = all('#sc-list li').map(el=>({
    el,...el.dataset,days:el.dataset.days.split(',').filter(Boolean).map(Number),button:el.querySelector('button'),
    text:normalize([...el.querySelectorAll('.sc-name,.sc-activity,.sc-note')].map(x=>x.textContent).join(' ')),
  }));
  const saved = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(stored)) for (const item of items) if (stored.includes(item.slot)) saved.add(item.slot);
  } catch { /* Private browsing can disable storage. */ }

  let pref = '', page = 1, onlySaved = false;
  let block = '';
  const defaultRegion = new Set(items.map(s=>s.region)).size===1 ? items[0].region : '';
  const owner = name => areas.find(b=>b.dataset.pref===name)?.dataset.owner;
  function restore() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('region');
    pref = owner(params.get('pref')) ? params.get('pref') : '';
    block = owner(pref) || (requested==='all' ? '' :
      blockButtons.some(b=>b.dataset.block===requested) ? requested : defaultRegion);
    q.value = (params.get('q')||'').slice(0,q.maxLength);
    time.value = params.get('time') || '';
    if (time.selectedIndex<0) time.value = '';
    const previous = params.get('day') || '';
    dayOptions[Number(selectedDay(previous))].checked = true;
    onlySaved = params.get('saved')==='1';
    page = Math.max(1,parseInt(params.get('page'),10)||1);
    render(previous !== form.elements.day.value);
  }

  function updateUrl() {
    const url = new URL(location.href);
    const values = {region:block||'all',pref,day:form.elements.day.value,time:time.value,
      q:q.value.trim(),saved:onlySaved?'1':'',page:page>1?page:''};
    if (!pref && block===defaultRegion) values.region='';
    for (const [k,v] of Object.entries(values)) {
      if (v) url.searchParams.set(k,v);
      else url.searchParams.delete(k);
    }
    if (location.href!==url.href) history.replaceState(history.state,'',url);
  }

  function render(write=true) {
    region.value = pref && items.some(s=>s.prefecture===pref) ? pref : block;
    const name = pref || blockButtons.find(b=>b.dataset.block===block)?.textContent || '全国';
    for (const btn of blockButtons) pressed(btn,btn.dataset.block===block);
    for (const path of all('[data-shape]')) path.classList.toggle('active',path.dataset.shape===block);
    for (const path of all('[data-area]')) path.classList.toggle('selected',path.dataset.area===pref);
    for (const btn of areas) {
      btn.hidden = block ? btn.dataset.owner!==block : !items.some(x=>x.prefecture===btn.dataset.pref);
      pressed(btn,btn.dataset.pref===pref);
    }
    clearPref.hidden = !pref;
    pressed(favorites,onlySaved);
    get('saved-count').textContent = saved.size;
    const words = normalize(q.value.trim()).split(/\s+/).filter(Boolean);
    const local = items.filter(s=>(!pref || s.prefecture===pref) && (!block || s.region===block));
    const eligible = local.filter(s=>(!onlySaved || saved.has(s.slot)) &&
      (!time.value || time.value===s.time) && words.every(w=>s.text.includes(w)));
    // Each count predicts the result of changing only the day.
    const groups = weekdayGroups(eligible);
    const matches = groups[Number(form.elements.day.value)];
    for (const input of dayOptions) {
      const matching = groups[Number(input.value)];
      const label = input.closest('label');
      const text = label.querySelector('b').textContent + (input.value?'曜日':'');
      label.querySelector('small').textContent = matching.length;
      input.setAttribute('aria-label',text+' '+matching.length+'件');
    }
    const pages = Math.max(1,Math.ceil(matches.length/pageSize));
    page = Math.min(page,pages);
    const visible = new Set(matches.slice((page-1)*pageSize,page*pageSize));
    for (const s of items) s.el.hidden=!visible.has(s);
    get('location').textContent = name;
    get('number').textContent = !local.length?'掲載準備中':matches.length+'件';
    get('pages').hidden = pages<2;
    get('pages').querySelector('span').textContent=page+' / '+pages+' ページ';
    get('prev').disabled = page===1;
    get('next').disabled = page===pages;
    const empty = get('empty');
    empty.hidden = matches.length>0;
    if (!matches.length) {
      const noStars = onlySaved && !saved.size;
      empty.querySelector('h3').textContent = !local.length ? name+'の情報を集めています' :
        noStars?'お気に入りはまだありません':'条件に合う掲載がありません';
      empty.querySelector('p').textContent = !local.length ? 'この地域の公開情報をご存じの方は、ぜひお知らせください。' :
        noStars?'一覧のハートを押すと、この端末で見返せます。':'曜日や時間帯を外すと、日程の公表がないサークルも探せます。';
    }
    if (write) updateUrl();
  }
  function filter() { page=1; render(); }
  function jump() {
    get('results').focus({preventScroll:true});
    get('results').scrollIntoView({block:'start'});
  }
  function selectPref(name) {
    pref = name===pref?'':name;
    block=owner(name);
    filter();
  }
  function selectBlock(id) {
    pref=''; block=id; filter();
  }
  for (const b of blockButtons) b.addEventListener('click',()=>selectBlock(b.dataset.block));
  for (const p of all('[data-area]')) p.addEventListener('click',()=>selectPref(p.dataset.area));
  for (const b of areas) b.addEventListener('click',()=>selectPref(b.dataset.pref));
  clearPref.addEventListener('click',()=>{selectBlock(block);region.focus();});
  region.addEventListener('change',()=>{
    if (owner(region.value)) selectPref(region.value);
    else selectBlock(region.value);
  });
  for (const input of dayOptions) input.addEventListener('change',filter);
  time.addEventListener('change',filter);
  q.addEventListener('input',event=>{ if (!event.isComposing) filter(); });
  q.addEventListener('compositionend',filter);
  form.addEventListener('submit',event=>{ event.preventDefault(); filter(); jump(); });
  favorites.addEventListener('click',()=>{onlySaved=!onlySaved;filter();});
  for (const s of items) {
    s.button.hidden=false;
    pressed(s.button,saved.has(s.slot));
    s.button.addEventListener('click',()=>{
      if (!saved.delete(s.slot)) saved.add(s.slot);
      pressed(s.button,saved.has(s.slot));
      try {
        localStorage.setItem(storageKey,JSON.stringify([...saved]));
        get('message').textContent='';
      } catch { get('message').textContent='この環境ではお気に入りはページを閉じるまで有効です。'; }
      get('saved-count').textContent=saved.size;
      if (onlySaved) { render(); get('results').focus(); }
    });
  }
  get('reset').addEventListener('click',()=>{
    form.reset(); onlySaved=false; selectBlock(defaultRegion);
  });
  for (const [id,offset] of [['prev',-1],['next',1]]) get(id).addEventListener('click',()=>{
    page+=offset;render();jump();
  });
  window.addEventListener('popstate',restore);
  get('map').open=matchMedia('(min-width: 940px)').matches;
  restore();
  get('areas').hidden=form.hidden=favorites.hidden=false;
}

if (typeof document !== 'undefined') startDirectory();
