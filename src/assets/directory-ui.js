// Progressive enhancement only: server-rendered links and individual pages work without JS.
(() => {
  document.querySelectorAll('.dn-cafe-media img').forEach(image => {
    const fallback = () => image.remove();
    image.addEventListener('error', fallback, {once: true});
    if (image.complete && image.naturalWidth === 0) fallback();
  });
  // Keep filters available without JS; on phones, start with the results in view.
  const filterPanel = document.querySelector('.dn-filter-panel');
  if (filterPanel) {
    const chosen = [...filterPanel.querySelectorAll('[name="q"], [name="region"], [name="prefecture"], [name="country"]')]
      .filter(control => control.value !== '')
      .map(control => control.tagName === 'SELECT' ? control.selectedOptions[0].textContent : control.value);
    filterPanel.querySelectorAll('.dn-primary-features input:checked').forEach(control => chosen.push(control.closest('label').textContent.trim()));
    if (filterPanel.querySelector('.dn-filter-more[open]')) chosen.push('詳しい条件あり');
    if (chosen.length) filterPanel.querySelector('.dn-filter-panel-note').textContent = chosen.join(' / ');
    if (window.matchMedia('(max-width: 900px)').matches && !filterPanel.querySelector('.dn-domestic-filter')) filterPanel.open = false;
  }
  if (document.body.classList.contains('dn-cafe-hub')) {
    const search = filterPanel?.querySelector('input[type="search"]');
    if (search) {
      search.placeholder = '例：東京、手話、店名';
      search.setAttribute('aria-keyshortcuts', '/');
      document.addEventListener('keydown', event => {
        if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        event.preventDefault(); filterPanel.open = true; search.focus();
      });
    }
  }
  document.querySelectorAll('.dn-cafe-table').forEach(table => {
    const en = document.documentElement.lang === 'en';
    const narrow = window.matchMedia('(max-width: 700px)');
    const headerLinks = table.querySelectorAll('thead a');
    const syncHeaderFocus = () => headerLinks.forEach(link => {
      if (narrow.matches) link.setAttribute('tabindex', '-1');
      else link.removeAttribute('tabindex');
    });
    syncHeaderFocus(); narrow.addEventListener('change', syncHeaderFocus);
    const body = table.tBodies[0];
    const pairs = [...body.querySelectorAll('.dn-cafe-row')].map(row => [row, row.nextElementSibling]);
    const collator = new Intl.Collator('ja');
    table.querySelectorAll('[data-cafe-expand]').forEach(button => {
      const detail = document.getElementById(button.dataset.cafeExpand);
      if (!detail) return;
      button.hidden = false;
      button.addEventListener('click', () => {
        detail.hidden = !detail.hidden;
        button.setAttribute('aria-expanded', String(!detail.hidden));
        button.textContent = en ? (detail.hidden ? 'Details ＋' : 'Close −') : detail.hidden ? '詳細 ＋' : '閉じる −';
        const name = button.closest('tr')?.querySelector('.dn-cafe-name')?.textContent || '';
        button.setAttribute('aria-label', en ? (detail.hidden ? 'Details for ' : 'Close details for ') + name : `${name}の詳細${detail.hidden ? 'を開く' : 'を閉じる'}`);
      });
    });
    const links = [...table.querySelectorAll('[data-cafe-sort]')];
    links.forEach(link => link.addEventListener('click', event => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        // Paginated results must be sorted across the whole result set.
        if (table.dataset.serverSort === '1') return;
        event.preventDefault();
      const key = link.dataset.cafeSort;
      const direction = table.dataset.sort === key && table.dataset.dir === 'asc' ? 'desc' : 'asc';
      const sign = direction === 'asc' ? 1 : -1;
      pairs.sort(([a], [b]) => sign * (collator.compare(a.getAttribute('data-sort-' + key), b.getAttribute('data-sort-' + key)) || a.dataset.slug.localeCompare(b.dataset.slug)));
      for (const [row, detail] of pairs) body.append(row, detail);
      table.dataset.sort = key; table.dataset.dir = direction;
      const url = new URL(location.href);
      url.searchParams.set('sort', key); url.searchParams.set('dir', direction);
      // Replace rather than add history entries; reloading keeps the selected order.
      history.replaceState(null, '', url);
      links.forEach(other => {
        const active = other.dataset.cafeSort === key;
        other.parentElement.setAttribute('aria-sort', active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none');
        other.querySelector('span').textContent = active ? (direction === 'asc' ? '↑' : '↓') : '↕';
        const fallback = new URL(location.href);
        fallback.searchParams.set('sort', other.dataset.cafeSort);
        fallback.searchParams.set('dir', active && direction === 'asc' ? 'desc' : 'asc');
        other.href = fallback.pathname + fallback.search;
      });
      const form = document.querySelector('.dn-filter');
      for (const [name, value] of [['sort', key], ['dir', direction]]) {
        let input = form?.querySelector('[name="' + name + '"]');
        if (form && !input) { input = document.createElement('input'); input.type = 'hidden'; input.name = name; form.append(input); }
        if (input) input.value = value;
      }
      document.querySelector('[data-cafe-announcement]').textContent = '一覧を' + link.textContent.replace(/[↑↓↕]/g, '').trim() + 'の' + (direction === 'asc' ? '昇順' : '降順') + 'で並べ替えました。';
    }));
  });
  document.querySelectorAll('[data-password-limit]').forEach(input => {
    const count = document.getElementById(input.getAttribute('aria-describedby'))?.querySelector('[data-password-count]');
    if (!count) return;
    const update = () => {
      const length = [...input.value].length;
      const bytes = new TextEncoder().encode(input.value).length;
      count.textContent = '（現在 ' + length + '文字・' + bytes + 'バイト）';
      input.setCustomValidity(length > 0 && (length < 8 || bytes > 128) ? '8文字以上・128バイト以内で入力してください。' : '');
    };
    input.addEventListener('input', update); update();
  });
  document.querySelectorAll('[data-starbucks-form]').forEach(form=>{
    const store=form.querySelector('[name="store_id"]'),other=form.querySelector('[data-new-starbucks]');
    const update=()=>{other.hidden=store.value!=='';other.querySelectorAll('input').forEach(input=>{input.disabled=store.value!=='';input.required=store.value==='';});};
    store.addEventListener('change',update);update();
    const area=form.querySelector('[data-short-count]'),counter=form.querySelector('[data-short-counter]');
    const count=()=>{const n=[...area.value].length;counter.textContent=n+' / 500文字';area.setCustomValidity(n>500?'500文字以内で入力してください。':'');};area.addEventListener('input',count);count();
  });
})();
