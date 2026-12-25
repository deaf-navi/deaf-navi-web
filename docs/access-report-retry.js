// Keep each report within its normal limits. Cold reads can make progress
// between requests through the filesystem cache. Never add partial totals.
(async () => {
  const results = document.querySelector('.aa-results[data-retry-oldest], .aa-results[data-monthly-progress]');
  if (!results) return;
  const filters = document.querySelector('.aa-filters');
  const url = new URL(location.href);
  url.hash = '';
  // An early CSV request returns this page while the snapshot is incomplete.
  // Background steps must always fetch HTML, even on that URL.
  url.searchParams.delete('export');
  // Freeze the range now; without both dates, only a manual reload is safe.
  const dates = ['from', 'to'].map(name => {
    const value = filters?.elements?.[name]?.value || url.searchParams.get(name);
    if (value) url.searchParams.set(name, value);
    return value;
  });
  const controller = new AbortController();
  const { signal } = controller;
  const cancel = () => controller.abort();
  let interrupted = false;
  const onVisibility = () => { if (document.hidden) interrupted = true; };
  const untilVisible = () => new Promise(resolve => {
    const check = () => {
      if (document.hidden && !signal.aborted) return;
      document.removeEventListener('visibilitychange', check);
      signal.removeEventListener('abort', check);
      resolve();
    };
    document.addEventListener('visibilitychange', check);
    signal.addEventListener('abort', check);
    check();
  });
  const noticeIn = node => {
    let notice = node.querySelector('.aa-notice');
    if (!notice) {
      notice = document.createElement('p');
      notice.className = 'aa-notice';
      node.prepend(notice);
    }
    return notice;
  };
  window.addEventListener('pagehide', cancel);
  document.addEventListener('visibilitychange', onVisibility);
  filters?.addEventListener('input', cancel);
  filters?.addEventListener('submit', cancel);
  results.addEventListener('focusin', cancel);
  if (results.contains(document.activeElement)) cancel();
  const progress = document.createElement('span');
  noticeIn(results).append(' ', progress);
  const monthly = results.hasAttribute('data-monthly-progress');
  const position = node => monthly ? -Number(node.dataset.monthlyProgress) : Number(node.dataset.retryOldest);
  const maximum = !dates.every(Boolean) ? 0 : monthly ? 48 : 6;
  let oldest = position(results);
  let batch = results.dataset.reportBatch;
  let restarts = 0;
  let latest;
  let message = '自動更新を終了しました。「表示を更新」で再読込できます。';
  try {
    for (let attempt = 1; attempt <= maximum; attempt++) {
      if (document.hidden) progress.textContent = '自動更新を一時停止中です。この画面に戻ると再開します。「表示を更新」でも再読込できます。';
      await untilVisible();
      if (signal.aborted || !results.isConnected) break;
      progress.textContent = monthly ? '集計を続けています。' : '保存ログを再読込中（' + attempt + '/6）';
      interrupted = false;
      let response;
      let html;
      try {
        // Let a request finish in the background: aborting and resending could
        // leave two reports running on the server.
        response = await fetch(url, {
          credentials: 'same-origin', cache: 'no-store', redirect: 'manual', signal
        });
        html = response.ok ? await response.text() : '';
      } catch (error) {
        // Browsers may drop a background tab's connection; retry when visible.
        if (interrupted && !signal.aborted) continue;
        throw error;
      }
      if (signal.aborted || !results.isConnected) break;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const next = doc.querySelector('.access-analytics .aa-results');
      if (!next) {
        // Status 0 is an unfollowed redirect, normally to the login page.
        if (doc.querySelector('.dn-login') || [0, 401, 403, 419].includes(response.status)) {
          message = 'ログインの有効期限が切れた可能性があります。別のタブでログインし直してから「表示を更新」で再読込してください。';
        }
        break;
      }
      if (next.dataset.retryOldest === undefined && !next.hasAttribute('data-monthly-progress')) {
        const download = doc.querySelector('.aa-filters .aa-export[href]');
        if (download) filters?.querySelector('.aa-export[aria-disabled]')?.replaceWith(download);
        results.replaceWith(next);
        return;
      }
      // A changed log snapshot starts over, possibly at the same byte offset.
      // Bound repeated rotations while still stopping a genuinely stalled read.
      if (monthly && next.dataset.reportBatch && next.dataset.reportBatch !== batch) {
        if (++restarts > 2) {
          message = 'ログの更新が続いています。少し待ってから「表示を更新」で再集計してください。';
          latest = next;
          break;
        }
        batch = next.dataset.reportBatch;
      } else if (!(position(next) < oldest)) break;
      oldest = position(next);
      latest = next;
    }
  } catch {
    // Keep the last verified server-rendered data if navigation or a read fails.
  } finally {
    if (latest && results.isConnected && !signal.aborted) {
      results.replaceWith(latest);
      noticeIn(latest).append(' ', progress);
    }
    progress.textContent = signal.aborted
      ? '自動更新を停止しました。期間などの条件を確認し、「表示を更新」で再読込できます。'
      : message;
    window.removeEventListener('pagehide', cancel);
    document.removeEventListener('visibilitychange', onVisibility);
    filters?.removeEventListener('input', cancel);
    filters?.removeEventListener('submit', cancel);
    results.removeEventListener('focusin', cancel);
  }
})();
