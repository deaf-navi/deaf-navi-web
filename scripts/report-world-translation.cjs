const { readFileSync } = require('node:fs');

module.exports = async function reportTranslations({ github, context, core }, input, collection) {
  const state = input ?? JSON.parse(readFileSync('.state/world-translation.json', 'utf8'));
  const checked = collection ?? JSON.parse(readFileSync('.state/world-collection.json', 'utf8'));
  const google = Date.parse(state.checkedAt) >= Date.parse(checked.checkedAt) ? state.google : null;
  const localVps=state.provider==='vps-local' ? state.local : null;
  const count=localVps ? localVps.waiting+localVps.failed+localVps.review : state.pending.length;
  const status = 'Pending translations: ' + count;
  const lines = [status];
  if(localVps) {
    lines.push('専用サーバー内のみ　翻訳待ち '+localVps.waiting+' 件、要再確認 '+localVps.failed+' 件、下訳済み・校閲待ち '+localVps.review+' 件（検査通過 '+localVps.passed+' 件）',
      '自動掲載候補 '+(localVps.ready??0)+' 件、候補の本番掲載確認累計 '+(localVps.delivered??0)+' 件',
      'うちローカルAI訳の直接掲載候補 '+(localVps.direct??0)+' 件、本番掲載確認累計 '+(localVps.directDelivered??0)+' 件',
      '翻訳完了累計 '+localVps.processed+' 件。停止 '+localVps.stops+' 回、再開 '+localVps.resumes+' 回、現在 '+(localVps.paused?'一時停止':'稼働'),
      '確認時刻 '+state.updatedAt);
    if(localVps.paused)core.warning('World VPS paused');
  } else if (google) {
    lines.push('Google翻訳の通信 ' + google.requests + ' 回、HTTP 429 は ' + google.rateLimited + ' 回',
      '原文 ' + google.requested + ' 件、失敗 ' + google.failures + ' 件、未送信 ' + google.deferred + ' 件');
    if (google.reason) lines.push('中断理由 ' + google.reason + '、再開可能 ' + google.retryAt + ' 以降');
    // One refusal per run looks harmless. Show the streak that stops new articles.
    if (google.consecutiveLimits > 1) lines.push('HTTP 429 が連続 ' + google.consecutiveLimits + ' 回、最終の翻訳成功 '
      + (google.lastSuccessAt ?? '記録なし') + '。新着記事の公開が滞っている可能性があります');
    // Counted apart from both services, so that it never hides their outage.
    const local = state.local;
    if (local) lines.push('ローカル規則による訳　今回生成 ' + local.generated + ' 件、公開済みの規則訳を維持 ' + local.kept
      + ' 件（外部送信なし。Google翻訳と承認済み補完の件数には含まない）', '全経路の処理後も保留 ' + local.held + ' 件');
    if (state.reviewRequired?.length) lines.push('送信結果の照合待ち ' + state.reviewRequired.length + ' 件（規則訳でも公開しない）');
    const s=state.supplement?.sharing;
    if(s?.officialReview)lines.push('公式RSSとの照合一致 '+s.officialReview.matched+' 件、未確認 '+s.officialReview.unconfirmed+' 件');
    if(state.publicReview?.factChecks?.length)lines.push('事実単位での確認待ち '+state.publicReview.factChecks.length+' 件（送信の承認前）');
    if (s) lines.push('共有確認 ' + s.checked + ' 件、今回の確認で利用可 ' + s.automatic + ' 件、事前承認済み ' + s.manual + ' 件',
      '無料枠の対象外（規則翻訳の前）　共有制限 ' + s.sensitive + ' 件、配信元・期限 ' + s.source + ' 件、個別確認 ' + s.review + ' 件、利用許可待ち ' + s.account + ' 件');
    if (state.supplement) lines.push('承認済み補完 ' + state.supplement.updated + ' 件'
      + (state.supplement.stopReason ? '（' + state.supplement.stopReason + '）' : ''));
  } else lines.push('翻訳処理は今回未実施');
  const details = lines.join('\n\n');
  core.info(lines.join(' / '));
  await core.summary.addHeading('Worldニュースの翻訳状況').addRaw('\n' + details + '\n').write();
  if (count || google?.circuitOpen) core.warning(lines.join(' / '));
  const { owner, repo } = context.repo;
  const title = 'World translations are pending';
  const issues = await github.paginate(github.rest.issues.listForRepo, { owner, repo, state: 'open', per_page: 100 });
  const issue = issues.find(i => !i.pull_request && i.user?.login === 'github-actions[bot]'
    && i.title === title && i.body?.startsWith('Pending translations: '));
  const url = context.serverUrl + '/' + owner + '/' + repo + '/actions/runs/' + context.runId;
  if (count) {
    const body = details + '\n\n保留記事は翻訳状況と公開承認を別々に確認します。\n\nRun: ' + url;
    if (!issue) await github.rest.issues.create({ owner, repo, title, body });
    else if (issue.body !== body) await github.rest.issues.update({ owner, repo, issue_number: issue.number, body });
  } else if (issue && (google || localVps)) {
    await github.rest.issues.update({ owner, repo, issue_number: issue.number, state: 'closed', state_reason: 'completed',
      body: issue.body + '\n\n[保留解消を確認](' + url + ')' });
  }
};
