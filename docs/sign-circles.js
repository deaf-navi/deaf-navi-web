(() => {
  'use strict';
  const get = id => document.getElementById('sc-'+id);
  const all = selector => [...document.querySelectorAll(selector)];
  const form = get('filters');
  const { q, time } = form.elements;
  const region = get('region');
  const areas = all('.sc-prefs button');
  const clearPref = document.querySelector('.sc-clear-pref');
  const blockButtons = all('.sc-atlas button');
  const dayButtons = all('.sc-days button');
  const favorites = get('saved');
  const storageKey = 'dn-circle-saved-v1';
  const pageSize = 24;
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
  const pressed = (el,yes) => el.setAttribute('aria-pressed',String(yes));
  const items = all('#sc-list li').map(el=>({
    el,...el.dataset,button:el.querySelector('button'),
    text:normalize([...el.querySelectorAll('.sc-name,.sc-activity,.sc-note')].map(x=>x.textContent).join(' ')),
  }));
  const saved = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(stored)) for (const item of items) if (stored.includes(item.slot)) saved.add(item.slot);
  } catch { /* Private browsing can disable storage. */ }

  let pref = '', page = 1, onlySaved = false;
  const days = new Set();
  const defaultRegion = new Set(items.map(s=>s.region)).size===1 ? items[0].region : '';
  const owner = name => areas.find(b=>b.dataset.pref===name)?.dataset.owner;
  function restore() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('region');
    pref = owner(params.get('pref')) ? params.get('pref') : '';
    region.value = owner(pref) || (requested===null ? defaultRegion : requested==='all'?'':requested);
    if (region.selectedIndex<0) region.value = defaultRegion;
    q.value = (params.get('q')||'').slice(0,q.maxLength);
    time.value = params.get('time') || '';
    if (time.selectedIndex<0) time.value = '';
    days.clear();
    for (const d of (params.get('day')||'').split(',')) if (/^[1-7]$/.test(d)) days.add(d);
    onlySaved = params.get('saved')==='1';
    page = Math.max(1,parseInt(params.get('page'),10)||1);
    render(false);
  }

  function updateUrl() {
    const url = new URL(location.href);
    const values = {region:region.value||'all',pref,day:[...days].sort().join(','),time:time.value,
      q:q.value.trim(),saved:onlySaved?'1':'',page:page>1?page:''};
    if (!pref && region.value===defaultRegion) values.region='';
    for (const [k,v] of Object.entries(values)) {
      if (v) url.searchParams.set(k,v);
      else url.searchParams.delete(k);
    }
    if (location.href!==url.href) history.replaceState(history.state,'',url);
  }

  function render(write=true) {
    const block = region.value;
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
    for (const btn of dayButtons) pressed(btn,days.has(btn.dataset.day));
    const words = normalize(q.value.trim()).split(/\s+/).filter(Boolean);
    const local = items.filter(s=>(!pref || s.prefecture===pref) && (!block || s.region===block));
    const matches = local.filter(s=>(!onlySaved || saved.has(s.slot)) &&
      (!days.size || s.days.split(',').some(d=>days.has(d))) &&
      (!time.value || time.value===s.time) && words.every(w=>s.text.includes(w)));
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
    region.value=owner(name);
    filter();
  }
  function selectBlock(id) {
    pref=''; region.value=id; filter();
  }
  for (const b of blockButtons) b.addEventListener('click',()=>selectBlock(b.dataset.block));
  for (const p of all('[data-area]')) p.addEventListener('click',()=>selectPref(p.dataset.area));
  for (const b of areas) b.addEventListener('click',()=>selectPref(b.dataset.pref));
  clearPref.addEventListener('click',()=>{selectBlock(region.value);region.focus();});
  region.addEventListener('change',()=>selectBlock(region.value));
  for (const btn of dayButtons) btn.addEventListener('click',()=>{
    const d=btn.dataset.day;
    if (days.has(d)) days.delete(d); else days.add(d);
    filter();
  });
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
      if (onlySaved) { render(); get('results').focus(); }
    });
  }
  get('reset').addEventListener('click',()=>{
    days.clear(); q.value=''; time.value=''; onlySaved=false; selectBlock(defaultRegion);
  });
  for (const [id,offset] of [['prev',-1],['next',1]]) get(id).addEventListener('click',()=>{
    page+=offset;render();jump();
  });
  window.addEventListener('popstate',restore);
  get('map').open=matchMedia('(min-width: 940px)').matches;
  restore();
  get('areas').hidden=form.hidden=get('reset').hidden=false;
})();
