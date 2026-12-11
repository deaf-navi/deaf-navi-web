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

  const input = document.querySelector('#guide-search');
  const sections = [...document.querySelectorAll('[data-guide-section]')];
  const reading = document.querySelector('.guide-reading');
  const readingCount = document.querySelector('#guide-reading-count');
  const visibleCount = document.querySelector('#guide-visible-count');
  const empty = document.querySelector('#guide-empty');
  const clear = document.querySelector('#guide-clear');

  if (!input || !sections.length) return;

  const normalize = (value) => String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ja-JP')
    .replace(/\s+/g, ' ')
    .trim();

  // Build both indexes once. Keep editorial guides separate from directory totals.
  const index = selector => [...document.querySelectorAll(selector)].map(node => ({
    node, text: normalize(node.dataset.guideSearch),
  }));
  const guides = index('[data-guide-reading]');
  const resources = index('[data-guide-item]');
  function filter(entries, terms) {
    let count = 0;
    for (const {node, text} of entries) {
      const match = terms.every(term => text.includes(term));
      node.hidden = !match;
      if (match) count++;
    }
    return count;
  }

  const update = () => {
    const terms = normalize(input.value).split(' ').filter(Boolean);
    const articles = filter(guides, terms);
    const count = filter(resources, terms);
    if (readingCount) readingCount.textContent = String(articles);
    if (reading && guides.length) reading.hidden = !articles;
    for (const section of sections) {
      const sectionCount = section.querySelectorAll('[data-guide-item]:not([hidden])').length;
      section.hidden = sectionCount === 0;
      const countLabel = section.querySelector('[data-guide-section-count]');
      if (countLabel) countLabel.textContent = `${sectionCount}件`;
    }

    visibleCount.textContent = String(count);
    empty.hidden = articles + count > 0;
    if (clear) clear.hidden = !terms.length;
  };

  input.addEventListener('input', update);
  const reset = () => { input.value = ''; update(); };
  clear?.addEventListener('click', () => { reset(); input.focus(); });
  document.querySelectorAll('.guide-topics a').forEach(link => link.addEventListener('click', reset));
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !input.value) return;
    reset();
  });

  update();
})();
