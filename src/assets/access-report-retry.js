// Keep each report within its normal limits. Cold reads can make progress
// between requests through the filesystem cache. Never add partial totals.
(async () => {
  const results = document.querySelector('.aa-results[data-retry-oldest], .aa-results[data-monthly-progress]');
  if (!results || document.hidden) return;
  const filters = document.querySelector('.aa-filters');
  const url = new URL(location.href);
  url.hash = '';
  url.searchParams.set('from', filters.elements.from.value);
  url.searchParams.set('to', filters.elements.to.value);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const onVisibility = () => { if (document.hidden) cancel(); };
  window.addEventListener('pagehide', cancel);
  document.addEventListener('visibilitychange', onVisibility);
  filters.addEventListener('input', cancel);
  results.addEventListener('focusin', cancel);
  const progress = document.createElement('span');
  results.querySelector('.aa-notice').append(' ', progress);
  const monthly = results.hasAttribute('data-monthly-progress');
  const position = node => monthly ? -Number(node.dataset.monthlyProgress) : Number(node.dataset.retryOldest);
  const maximum = monthly ? 48 : 6;
  let oldest = position(results);
  let latest;
  try {
    for (let attempt = 1; attempt <= maximum; attempt++) {
      progress.textContent = monthly ? '集計を続けています。' : '保存ログを再読込中（' + attempt + '/6）';
      const response = await fetch(url, {
        credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal
      });
      if (!response.ok) break;
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const next = doc.querySelector('.access-analytics .aa-results');
      if (!next || controller.signal.aborted) break;
      const nextOldest = next.dataset.retryOldest;
      if (nextOldest === undefined && !next.hasAttribute('data-monthly-progress')) {
        results.replaceWith(next);
        return;
      }
      if (!(position(next) < oldest)) break;
      oldest = position(next);
      latest = next;
    }
  } catch {
    // Keep the last verified server-rendered data if navigation or a read fails.
  } finally {
    progress.textContent = '';
    if (results.isConnected && !controller.signal.aborted) {
      const shown = latest || results;
      if (latest) results.replaceWith(latest);
      shown.querySelector('.aa-notice')?.append(' 「表示を更新」で再読込できます。');
    }
    window.removeEventListener('pagehide', cancel);
    document.removeEventListener('visibilitychange', onVisibility);
    filters.removeEventListener('input', cancel);
    results.removeEventListener('focusin', cancel);
  }
})();
