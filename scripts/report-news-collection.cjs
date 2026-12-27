const { readFileSync } = require('node:fs');

function assessWorld({ sourceHealth: { direct, search: s }, checkedAt }) {
  if (!s.planned || s.requested + s.skipped !== s.planned || s.planned + s.deferred !== s.configured
      || s.failed + s.succeeded !== s.requested || !direct.length || !s.recent.planned) {
    throw new Error('World の今回の取得件数を確認できません。');
  }
  const feeds = direct.filter(d => d.accepted != null).length;
  const unavailable = direct.filter(d => d.accepted == null);
  const revalidated = direct.filter(d => d.revalidated).length;
  const rollingLow = !s.warmingUp && s.covered24h < s.configured * 0.8;
  const alert = s.succeeded < s.planned * 0.8 || s.recent.succeeded < s.recent.planned
    || !s.accepted || feeds < direct.length * 0.8 || unavailable.some(d => d.failures >= 2) || rollingLow;
  const warning = alert || s.failed > 0 || s.skipped > 0 || feeds < direct.length
    || (!s.warmingUp && s.covered24h < s.configured);
  const lines = [
    '検索成功 ' + s.succeeded + '/' + s.planned + '（直近分 ' + s.recent.succeeded + '/' + s.recent.planned + '）',
    '失敗 ' + s.failed + '（うち HTTP 429 は ' + s.rateLimited + '）、未実施 ' + s.skipped + '、計画上の次回以降 ' + s.deferred,
    '有効記事なし ' + s.empty + ' 検索、検索の候補 ' + s.accepted + ' 件（重複除去前）、公式配信の取得 ' + feeds + '/' + direct.length,
    '過去24時間に成功した検索条件 ' + s.covered24h + '/' + s.configured + (s.warmingUp ? '（計測開始から24時間未満）' : ''),
    '取得確認 ' + checkedAt,
  ];
  if (revalidated) lines.push('公式配信のうち更新なしを確認（HTTP 304） ' + revalidated + ' 件');
  for (const d of unavailable) {
    lines.push(d.sourceName + '　' + (d.status ? 'HTTP ' + d.status : '応答なし') + ' / ' + d.error
      + '、連続失敗 ' + d.failures + ' 回、保存分 ' + d.reused + ' 件'
      + (d.lastVerifiedAt ? '（最終確認 ' + d.lastVerifiedAt + '）' : '')
      + (d.retryAt ? '、再開可能 ' + d.retryAt + ' 以降' : ''));
  }
  if (s.stopReason) lines.push('中断理由 ' + s.stopReason + (s.retryAt ? '、再開可能 ' + s.retryAt + ' 以降' : ''));
  return { alert, warning, lines };
}

function assessDomestic({ quality: { sourceHealth: { direct, discovery } }, generatedAt }) {
  if (!direct.requested || direct.succeeded + direct.failed.length !== direct.requested) {
    throw new Error('国内の今回の取得件数を確認できません。');
  }
  const refused = direct.failed.filter(f => f.status === 403);
  const alert = refused.some(f => f.consecutive403 >= 3);
  const warning = direct.failed.length > 0 || discovery.failed.length > 0;
  const lines = [
    '直接配信の取得 ' + direct.succeeded + '/' + direct.requested + '、検索成功 ' + discovery.succeeded + '/' + discovery.requested,
    ...refused.map(f => f.sourceName + '　HTTP 403 が ' + f.consecutive403 + ' 回連続'),
    'データ生成 ' + generatedAt,
  ];
  return { alert, warning, lines };
}

// Separate from build failures and translation holds. Only manage this monitor's own issue.
async function report({ github, context, core }, world, snapshot) {
  const data = snapshot ?? JSON.parse(readFileSync(world ? '.state/world-collection.json' : 'docs/articles.json', 'utf8'));
  const { alert, warning, lines } = world ? assessWorld(data) : assessDomestic(data);
  const title = world ? 'Worldニュースの取得不足' : '国内ニュースの配信元でHTTP 403が継続';
  const heading = (world ? 'World' : '国内') + 'ニュース取得結果　' + (alert ? '要対応' : warning ? '一部未取得' : '正常');
  const details = lines.map(line => '- ' + line).join('\n');
  core.info([heading, ...lines].join(' / '));
  if (warning) core.warning([heading, ...lines].join(' / '));
  await core.summary.addHeading(heading).addRaw('\n' + details + '\n').write();

  const { owner, repo } = context.repo;
  const marker = '<!-- deaf-navi/news-collection/' + (world ? 'world' : 'domestic') + ' -->';
  const issues = await github.paginate(github.rest.issues.listForRepo, { owner, repo, state: 'open', per_page: 100 });
  const issue = issues.find(i => !i.pull_request && i.user?.login === 'github-actions[bot]'
    && i.title === title && i.body?.startsWith(marker));
  const url = context.serverUrl + '/' + owner + '/' + repo + '/actions/runs/' + context.runId;
  const body = [marker, heading, '', details, '', '[実行ログ](' + url + ')'].join('\n');
  if (issue && alert) {
    await github.rest.issues.update({ owner, repo, issue_number: issue.number, body });
  } else if (issue && !warning) {
    await github.rest.issues.update({ owner, repo, issue_number: issue.number,
      body: issue.body + '\n\n[復旧確認](' + url + ')', state: 'closed', state_reason: 'completed' });
  } else if (alert && !issue) {
    await github.rest.issues.create({ owner, repo, title, body });
  }
}

module.exports = { report, assessDomestic, assessWorld };
