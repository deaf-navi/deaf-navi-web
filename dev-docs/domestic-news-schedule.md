# 国内ニュース定時起動の補強

## 原因と対象

2026-12-4〜10 JSTの `Curate & Build` は設定21枠に対してschedule起動12件。起動した30件（push込み）は成功。Workflowはactive、cronはUTC `10 3,9,21 * * *`、直近のjob待ち時間も短く、国内の収集・ビルド失敗ではなくscheduleイベントの遅延・欠落が境界。GitHub内部の個別原因はUNKNOWN。GitHub公式も混雑による遅延・欠落を明記している。

国内ニュースだけを対象とし、World、日次無料API比較、カフェ、イベント復旧、認証/共有条件、40万tokens、掲載条件、公開URL、DB、通知先は変えない。

## 実装

- GitHubの既存cron・push・手動更新、publisher concurrency、既存取得/検証/commit/push/Deployを維持する。
- `scheduled_slot` 入力でVPS起動を識別。Actionsの既存ロック内で最新mainをcheckoutし、同じ枠の生成済みデータがある場合は取得を繰り返さない。遅れて届いた過去枠は処理しない。
- VPSの `deafnavi-news-schedule.timer` は5分ごと（遅延の乱数なし・精度1秒）に06:10/12:10/18:10 JSTの最新到来枠を検査する。5分ごとの収集ではない。実行中・成功済みの更新がなければ、既存Workflowのmainを1度だけdispatchする。
- 通信前に私有台帳へ意図をfsyncして保存。204応答だけで成功扱いにせず、run titleから受付を照合する。結果不明は日付や次枠を越えても再送しない。HTTP拒否・処理失敗を自動再試行しない。
- Workflow成功後、識別付き公開HTTPで `articles.json.generatedAt` と非空記事を確認して `published` を記録する。30分経っても未公開ならserviceを非成功・attentionにする。既存Actions失敗通知は維持し、新しい対外通知は追加しない。
- サーバーが停止した場合、復帰後は最新到来枠だけ扱い、過去枠をまとめて再取得しない。GitHub cronも予備経路として残る。
- 時刻は**起動予定**。取得・検証・GitHub runner待ち・本番反映には時間がかかる。外部障害時の分単位の公開保証ではない。

## 有効化の境界

この文書とコードがmainへ入るだけではVPS timerは有効にならない。2026-12-11、ユーザーからDeaf Navi専用のActions起動資格情報の追加と有効化を明示承認済み。GitHub側の本人確認・資格情報の発行/保管・稼働検証はコード配備と別に実施記録を残す。

必要な資格情報は **deaf-navi/deaf-navi-webだけを選択したGitHub fine-grained token、Actions read/write、Metadata read、その他なし**。期限は設定・記録し、失効時に停止/再確認する。個人の広権限CLI tokenや他アプリの資格情報を流用しない。本文/画像や無料APIキーの共有は不要。

承認後の配置:

| 対象 | パス/保護 |
| --- | --- |
| 実行コード | `/usr/local/libexec/deafnavi-news-schedule.py`、root所有0755 |
| 資格情報 | `/etc/deafnavi/news-schedule.github-token`、root所有0600・親0700、systemd LoadCredential |
| 台帳 | `/var/lib/deafnavi-news-schedule`、DynamicUser・0700、state/historyは0600 |
| units | `/etc/systemd/system/deafnavi-news-schedule.{service,timer}` |

配置前の既存ファイル/有効状態を私有バックアップへ保存。`systemd-analyze verify` 後にこのtimerだけenable/start。既存service/timerを停止せず、再起動やPM2全体復元を行わない。

## 動作確認

```
node --test test/domestic-schedule-guard.test.mjs
python3 test/news-schedule.test.py
python3 operations/news-schedule.py --check
systemctl list-timers deafnavi-news-schedule.timer
systemctl start deafnavi-news-schedule.service
```

最後の2コマンドは資格情報承認・配備後のみ。run ID、UTC/JST枠、Workflow完了、Deploy成功、公開generatedAt、トップ/RSS/app APIを記録する。次の実時刻の起動は実施日時を分け、テストを3枠の実績と呼ばない。

復旧: 対象timerだけ停止/無効化し、前のunit/codeを復元。既存GitHub cronは継続する。資格情報は必要なら所有者が失効。未照合dispatchの台帳は削除/初期化しない。GitHub側の差分はこのPRのrevertで戻せる。

401/403は後続枠も停止し、資格情報を実確認するまで再送しない。明確な拒否を解消した場合だけ元台帳をバックアップし、承認された運用操作としてstatusを記録し直す。結果不明/受付済みの台帳を同じ操作で解除してはいけない。
