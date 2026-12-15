// The server remains authoritative; these controls only prevent conflicting selections.
(() => {
  const form = document.querySelector('form[data-pref-regions]');
  if (!form) return;
  const region = form.elements.namedItem('region');
  const prefecture = form.elements.namedItem('prefecture');
  if (!region || !prefecture) return;
  let regions;
  try { regions = JSON.parse(form.dataset.prefRegions); } catch { return; }
  const sync = () => {
    const belongs = pref => region.value === '中部'
      ? pref !== '三重県' && (pref === '山梨県' || ['北信越','東海'].includes(regions[pref]))
      : regions[pref] === region.value;
    if (region.value && prefecture.value && !belongs(prefecture.value)) prefecture.value = '';
    for (const option of prefecture.options) {
      option.disabled = Boolean(option.value && region.value && !belongs(option.value));
      option.hidden = option.disabled;
    }
  };
  // Do not silently rewrite a bookmarked, conflicting query on arrival.
  region.addEventListener('change', sync);
  prefecture.addEventListener('change', () => {
    if (prefecture.value && region.value) region.value = regions[prefecture.value] || '';
    sync();
  });
  // A results shortcut must never present the last count for a newly edited search.
  const jump = form.querySelector('.dn-cafe-actions a[href$="#cafes"]');
  if (jump) {
    const snapshot = () => new URLSearchParams(new FormData(form)).toString();
    const initial = snapshot();
    const refresh = () => { jump.hidden = snapshot() !== initial; };
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    window.addEventListener('pageshow', refresh);
  }
  if (region.value && (!prefecture.value || regions[prefecture.value] === region.value)) sync();
  const query = form.elements.namedItem('q');
  if (query) query.placeholder = '例：東京 手話';
})();
