// All searches, including the map, are ordinary GET links without JavaScript.
(() => {
  const search = document.getElementById('cafe-search');
  const atlas = document.getElementById('cafe-atlas');
  if (!search || !atlas) return;

  const q = search.elements.namedItem('q');
  const overseas = search.classList.contains('dn-world-search');
  const events = search.classList.contains('dn-event-filter');
  const en = document.documentElement.lang === 'en';
  q.placeholder = en ? (overseas ? 'Name, brand, country or city…' : 'Name, place or keyword…') : overseas ? '店名・ブランド・国・都市で検索…'
    : events ? 'イベント名・会場で検索…' : '店名・地域・キーワードで検索…';
  q.autocomplete = 'off';
  q.setAttribute('aria-keyshortcuts', '/');
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    q.focus();
  });

  // Match focus order to the layout. On phones the controls sit directly above the list.
  const narrow = matchMedia('(max-width: 940px)');
  const area = atlas.closest('aside');
  const placeholder = q.placeholder;
  const compact = matchMedia('(max-width: 460px)');
  const fitPlaceholder = () => {
    q.placeholder = !compact.matches ? placeholder :
      en ? 'Name or place…' : overseas ? '店名・国・都市…' : events ? 'イベント名・会場…' : '店名・地域で検索…';
  };
  fitPlaceholder();
  compact.addEventListener('change', fitPlaceholder);
  const tools = search.closest('.cf-tools');
  const layout = () => {
    if (narrow.matches) tools.before(area);
    else tools.after(area);
    atlas.open = !narrow.matches || location.hash === '#cafe-atlas';
  };
  layout();
  narrow.addEventListener('change', layout);
  const guide = document.querySelector('.dn-guide-menu');
  guide?.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      guide.open = false;
      guide.querySelector('summary').focus();
    }
  });
  document.addEventListener('click', event => {
    if (guide?.open && !event.target.closest('.dn-guide-menu summary')) guide.open = false;
  });
  document.querySelector('a[href="#cafe-atlas"]')?.addEventListener('click', () => {
    atlas.open = true;
  });
  addEventListener('hashchange', () => {
    if (location.hash === '#cafe-atlas') atlas.open = true;
  });

  // A map selection also applies any criteria typed since the last request.
  const initial = new URLSearchParams(new FormData(search)).toString();
  const geographic = new Set(['region','prefecture','country','tag']);
  const syncLink = event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    link.dataset.original ??= link.getAttribute('href');
    const current = new URLSearchParams(new FormData(search));
    if (current.toString() === initial) {
      link.setAttribute('href', link.dataset.original);
      return;
    }
    const url = new URL(link.dataset.original, location.href);
    for (const {name} of search.elements) {
      if (!name || geographic.has(name)) continue;
      const value = current.get(name);
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    link.setAttribute('href', (url.search || '?') + url.hash);
  };
  for (const type of ['click','auxclick','contextmenu']) atlas.addEventListener(type, syncLink, true);

  const results = document.querySelector('.dn-directory-results');
  if (results) {
    const back = document.createElement('a');
    back.href = '#cafe-search';
    back.className = 'cf-return';
    back.textContent = en ? 'Back to filters ↑' : '検索条件に戻る ↑';
    back.hidden = true;
    results.append(back);
    let previous = scrollY;
    const showReturn = () => {
      const top = scrollY;
      if (Math.abs(top - previous) < 6) return;
      back.hidden = !narrow.matches || top > previous || search.getBoundingClientRect().bottom > 0 ||
        results.getBoundingClientRect().bottom < 100;
      previous = top;
    };
    addEventListener('scroll', showReturn, {passive:true});
    addEventListener('resize', () => { back.hidden = true; });
    showReturn();
  }
})();
