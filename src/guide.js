(() => {
  // On reading pages the message stays on this device, even if clipboard access fails.
  for (const button of document.querySelectorAll('[data-copy-example]')) {
    const example = document.getElementById(button.dataset.copyExample);
    const status = button.nextElementSibling;
    if (!example || !status) continue;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(example.textContent);
        status.textContent = 'コピーしました';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(example);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        status.textContent = '自動コピーできませんでした。文例を選んでコピーしてください。';
      }
    });
  }

  const main = document.querySelector('main.guide');
  if (!main) return;

  const input = main.querySelector('#guide-search');
  const clear = main.querySelector('#guide-clear');
  const results = main.querySelector('#guide-results');
  const readings = main.querySelector('.guide-reading');
  const directory = main.querySelector('#guide-directory');
  const picker = main.querySelector('.guide-picker');
  const topics = [...picker.querySelectorAll('[data-scene]')];
  const bar = main.querySelector('.guide-result-bar');
  const status = main.querySelector('#guide-status');
  const normalize = value => String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, kana => String.fromCharCode(kana.charCodeAt(0) - 96))
    .replace(/[\s、,]+/g, ' ')
    .trim();

  const index = node => ({
    node,
    text: normalize(node.dataset.guideSearch),
    scenes: node.dataset.scenes?.split(' '),
    details: node.querySelector('details'),
  });
  const guides = [...main.querySelectorAll('[data-guide-reading]')].map(index);
  const sections = [...directory.querySelectorAll('[data-guide-section]')].map(node => ({
    node,
    id: node.dataset.guideSection,
    items: [...node.querySelectorAll('[data-guide-item]')].map(index),
    count: node.querySelector('[data-guide-section-count]'),
    reset: node.querySelector('.guide-scene-reset'),
  }));

  // Text searches are page-local. Only public scene anchors go into the URL.
  const currentScene = () => topics.find(link => link.hash === location.hash)?.dataset.scene;
  function show(scene) {
    const query = normalize(input.value);
    const terms = query ? query.split(' ') : [];
    const matches = text => terms.every(term => text.includes(term));
    let articleCount = 0;
    let itemCount = 0;
    for (const {node, text, scenes} of guides) {
      node.hidden = (scene && !scenes.includes(scene)) || !matches(text);
      if (!node.hidden) articleCount++;
    }
    for (const section of sections) {
      let count = 0;
      for (const {node, text, details} of section.items) {
        node.hidden = (scene && section.id !== scene) || !matches(text);
        if (!node.hidden) count++;
        // Reveal the source of matches in descriptions and steps, too.
        if (details) details.open = !!query && !node.hidden;
      }
      section.count.textContent = count + '件';
      section.node.hidden = !count;
      section.reset.hidden = scene !== section.id;
      itemCount += count;
    }

    const active = topics.find(link => link.dataset.scene === scene);
    for (const link of topics) {
      if (link === active) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    main.toggleAttribute('data-filtered', !!scene);
    main.toggleAttribute('data-searching', !!query);
    clear.hidden = !input.value;
    readings.hidden = !articleCount;
    directory.hidden = !itemCount;
    main.querySelector('#guide-reading-count').textContent = String(articleCount);
    main.querySelector('#guide-visible-count').textContent = String(itemCount);
    main.querySelector('#guide-empty').hidden = !!(articleCount + itemCount);
    bar.hidden = !query || !(articleCount + itemCount);
    status.textContent = `解説・文例 ${articleCount}件、窓口・ツール ${itemCount}件`;

    // In a selected scene, take the reader straight to the services. Keep DOM
    // and keyboard order consistent, including searches for emergency services.
    const servicesFirst = scene || (query && !sections.find(s => s.id === 'emergency').node.hidden);
    if (servicesFirst && readings.nextElementSibling === directory) directory.after(readings);
    if (!servicesFirst && directory.nextElementSibling === readings) directory.before(readings);
  }

  function reveal(node) {
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: 'start' });
  }
  function choose(scene) {
    input.value = '';
    show(scene);
    reveal(results);
  }
  function reset(focusSearch) {
    if (currentScene() || location.hash === '#guide-all') history.replaceState(null, '', location.pathname + location.search);
    input.value = '';
    show();
    if (focusSearch) {
      input.focus({ preventScroll: true });
      input.scrollIntoView({ block: 'nearest' });
    }
    else reveal(main.querySelector('#guide-picker-heading'));
  }

  for (const link of topics) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, '', link.hash);
      choose(link.dataset.scene);
    });
  }
  for (const link of main.querySelectorAll('[data-guide-reset]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      reset(!!input.value);
    });
  }
  for (const link of main.querySelectorAll('.guide-back,.guide-section-back')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      const heading = main.querySelector('#guide-picker-heading');
      if (link.classList.contains('guide-section-back')) {
        reveal(heading);
      } else {
        main.scrollIntoView({ block: 'start' });
        (input.value ? input : heading).focus({ preventScroll: true });
      }
    });
  }
  input.addEventListener('input', () => {
    if (currentScene()) history.replaceState(null, '', location.pathname + location.search);
    show();
  });
  clear.addEventListener('click', () => reset(true));
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      reset(true);
    }
    if (event.key === 'Enter' && input.value.trim()) {
      event.preventDefault();
      reveal(results);
    }
  });

  window.addEventListener('hashchange', () => {
    const scene = currentScene();
    if (scene) choose(scene);
    else if (!location.hash || location.hash === '#guide-all') reset(false);
  });
  // Expand the visible results for print and restore the reader’s open rows.
  let closedRows = [];
  window.addEventListener('beforeprint', () => {
    closedRows = [...directory.querySelectorAll('details:not([open])')];
    for (const row of closedRows) row.open = true;
  });
  window.addEventListener('afterprint', () => {
    for (const row of closedRows) row.open = false;
  });
  main.querySelector('.guide-finder').hidden = false;
  const scene = currentScene();
  if (scene) choose(scene);
  else show();
})();
