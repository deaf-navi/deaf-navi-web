document.querySelectorAll('[data-story-sharing]').forEach(section=>{
  const status=section.querySelector('[data-share-status]');
  const instagram=section.querySelector('[data-instagram-help]');
  const link=section.querySelector('[data-share-link]');
  const showManualCopy=(message='自動コピーができませんでした。選択されたリンクを手動でコピーしてください。')=>{
    instagram.open=true;
    link.focus();
    link.select();
    status.textContent=message;
  };
  const copy=async()=>{
    status.textContent='';
    try{
      await navigator.clipboard.writeText(link.value);
      status.textContent='リンクをコピーしました。';
    }catch{showManualCopy();}
  };
  section.querySelector('[data-story-copy]')?.addEventListener('click',copy);
  section.querySelector('[data-story-share]')?.addEventListener('click',async()=>{
    status.textContent='';
    if(!navigator.share){await copy();return;}
    try{await navigator.share({title:section.dataset.title,url:link.value});}
    catch(err){if(err.name!=='AbortError')showManualCopy('共有画面を開けませんでした。選択されたリンクを手動でコピーしてください。');}
  });
});

// Long articles keep a compact section picker alongside the text while reading.
(() => {
  const article = document.querySelector?.('.story-body');
  if (!article) return;
  const tables = [...article.querySelectorAll('.story-table-wrap')];
  if (tables.length) {
    const hints = tables.map(table => {
      const hint = document.createElement('p');
      hint.className = 'story-table-tip';
      hint.textContent = '表は左右にスクロールできます';
      table.before(hint);
      return {table, hint};
    });
    const resize = () => {
      for (const {table, hint} of hints) hint.hidden = table.scrollWidth <= table.clientWidth + 1;
    };
    resize();
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(resize);
      for (const table of tables) {
        observer.observe(table);
        observer.observe(table.querySelector('table'));
      }
    } else window.addEventListener('resize', resize);
  }
  const menu = article.querySelector('#story-toc');
  if (!menu) return;
  const toggle = menu.querySelector('summary');
  const label = menu.querySelector('.story-chapter-label');
  const initial = label.textContent;
  const links = [...menu.querySelectorAll('nav a')];
  const headings = links.map(link => document.getElementById(link.hash.slice(1)));
  let active = -1;
  menu.dataset.ready = '';
  function updateChapter() {
    // Match the actual anchor offset, including enlarged type and subpixel scroll positions.
    const margin = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) || 0;
    const edge = Math.max(toggle.offsetHeight, margin) + 2;
    let next = headings.length - 1;
    while (next >= 0 && headings[next].getBoundingClientRect().top > edge) next--;
    if (next === active) return;
    links[active]?.removeAttribute('aria-current');
    active = next;
    links[active]?.setAttribute('aria-current', 'location');
    label.textContent = links[active]?.textContent || initial;
  }
  for (const [i, link] of links.entries()) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !headings[i]) return;
      menu.open = false;
      headings[i].tabIndex = -1;
      headings[i].focus({preventScroll: true});
    });
  }
  menu.addEventListener('toggle', () => {
    if (menu.open && menu.getBoundingClientRect().bottom > window.innerHeight) {
      menu.scrollIntoView({block: 'start'});
    }
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      toggle.focus({preventScroll: true});
    }
  });
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
  document.addEventListener('click', event => {
    if (menu.open && !menu.contains(event.target) && !event.target.closest('.story-back')) menu.open = false;
  });
  article.querySelector('.story-back')?.addEventListener('click', event => {
    event.preventDefault();
    menu.open = true;
    toggle.focus({preventScroll: true});
    menu.scrollIntoView({block: 'start'});
  });
  updateChapter();
  window.addEventListener('scroll', updateChapter, {passive: true});
  window.addEventListener('resize', updateChapter);
  window.addEventListener('hashchange', updateChapter);
  if ('ResizeObserver' in window) new ResizeObserver(updateChapter).observe(toggle);
})();
