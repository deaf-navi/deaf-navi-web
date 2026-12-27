# Deaf Navi 公開テキストの無料API運用

2026-10-27：ユーザー指定でアカウント確認を分割。毎日は組織全体・他クライアントを含む当日使用量と前日/未照合分の無料計上を確認する。共有設定・無料枠登録・適格モデル/群・専用キー所属・正の残高は週1回（実確認から最大7日）と変更・異常時に確認する。Codex内部ブラウザを優先し、未ログイン・接続不能なら既存ログイン済みChromeへ移る。両方で確認不能ならUNKNOWNで停止し、期限を延長しない。利用上限・予約・文面共有・再送防止は変更しない。

2026-10-24：ユーザー許可により宿泊案内の公式HTML抽出・比較と候補選別を追加。同じcuration_review用途・専用キー・既存予算と停止条件を使用する。運営者個人の障害・健康体験・連絡先は送らず、共有確認済みの短い宿泊条件だけを扱う。詳細はSERVER_CURATION.md。

2026-10-21：サーバー主導の比較・Worldの朝処理は `SERVER_CURATION.md` を参照。当日アカウント確認は自動更新しない。既存プロジェクトキーによるOrganization Usage APIは実測403であり、管理権限を追加していない。手動確認済みの同一文面は、再取得した公式本文hash・URL・題名・抜粋の全一致を条件に元の共有確認日時を保持して再利用する。新規文面の共有承認・当日の適格性や残量の推測・許可期限延長は行わない。

ユーザーが2026-10-18に shared-free-tier の利用とDeaf Navi専用キーの発行を許可。同日の追加許可で、国内ニュースの補助選別、イベント・カフェの事実抽出と既存情報の比較にも対応する。既存のデータ共有設定・請求設定・他アプリのキーは変更しない。RSS収集・情報源照合・復旧は非AIのまま。APIは証拠付き下書きを作り、差異・不足・画像/PDF等の例外をこのチャットで確認する。具体的手順は `API_CURATION.md`。

## 適格性と上限

- 公式条件: https://help.openai.com/en/articles/10306912-sharing-feedback-evaluation-and-fine-tuning-data-and-api-inputs-and-outputs-with-openai
- 2026-10-18にアカウントの登録済み表示、Launch tier、shared-free-tierだけの入出力共有、正の残高を確認。このモデル群の無料枠は組織全体で入力・出力合計100万トークン/UTC日。将来も同じとは扱わない。
- 通常モデルは `gpt-6.1-sol`、`reasoning.effort=low`、Responses APIのStandard処理。高性能群100万tokens/日の無料残量で次の予約量を安全に収められない場合だけ、別の軽量群1,000万tokens/日の `gpt-5.6-terra` / lowへ切り替える。両群の有効な週次適格性・実利用可否と、当日の組織全体の消費を確認した `groups` が必要。Astra・Fast・Ultrafast・有料検索ツールは使わない。HTTPエラーは切替条件にしない。
- モデル・推論設定の定義元は `scripts/complimentary-text-client.mjs` の `COMPLIMENTARY_MODEL` / `COMPLIMENTARY_REASONING_EFFORT`。日次記録とhealth表示も同じ定義を参照する。モデル変更前のallowanceは一致検査で拒否し、新モデルの対象可否・残量を実確認してから記録し直す。モデルを変えても当日の使用台帳・予約量は保持する。
- モデル仕様: https://developers.openai.com/api/docs/models/gpt-6.1-sol 。最新モデルという理由だけで無料対象・利用可能とは扱わず、上記の無料枠条件とアカウント表示、実APIを照合する。
- 2026-10-18に `gpt-6.1-sol` の無料対象を確認し、shared-free-tierのモデル許可リストへ同モデルのみ追加した（既存5.6系3モデル・支出上限は保持）。保存後も実APIが403 `model_not_found` / project does not have accessを返したため、本番移行は保留して5.6 Solへ明示的に戻した。APIキーの権限は変更していない。設定伝播以外の原因はUNKNOWN。6.1へ再移行する場合も実応答と無料枠区分を確認してから定義・日次記録を揃える。失敗したリクエストの予約量は払い戻さない。
- 同日08:49 UTC、ユーザー許可で要求回数を見直して同じキー・プロジェクトで再試験し、`gpt-6.1-sol` のHTTP 200・completed・日本語の構造化応答を確認した（入力210＋出力73＝283トークン）。追加のキー権限・共有設定変更は行っていない。以前の403が解消した内部原因はUNKNOWN。本番反映はこの要求の無料枠区分をUsage画面で照合してから行う。
- 日付の境界は00:00 UTC（09:00 JST）。毎日、有効な週次設定記録と当日の残量・他の利用・無料計上を確認した記録が必要。前日や過去7日間だけの確認では当日の許可を更新しない。
- 2026-12-27のユーザー指定により、Deaf Naviの全用途で「確定実使用＋未精算の予約」をUTC日あたり最大50万トークンまで、モデル群ごとの確認済み無料残量内で利用する。日次の要求数上限は設けず実数を記録する。モデル群残量は確認時点の組織全体使用量、確認後のローカル実使用、未精算予約を差し引いて判定する。送信前に入力UTF-8バイト数＋出力上限＋余裕を確保し、APIが返した入力・出力tokensが妥当で予約内と確認できた場合だけ実使用へ精算する。推論tokensはoutput_tokensに含まれるため二重加算しない。元の予約量・履歴は削除せず、既存version 1台帳も同じ計算で読む。
- 拒否された要求の使用量が不明な場合は予約を保持し、通信断・5xx・使用量不明は再送を停止する。成功した要求の余剰分だけを解放し、失敗分をゼロと推測しない。実要求数と失敗は記録する。明示的な調査・再試験は `--research` で別集計し、同じトークン予算・確認済み残量・台帳を適用する。HTTPサービスや定時処理は通常モード固定。
- 無料枠をまたぐリクエストは全体が通常課金になり得る。ローカル上限はOpenAI側の強制無料設定ではない。他クライアントの消費も調べ、不明なら使用しない。料金画面の反映待ちは0円確定と書かない。
- 残量・対象・キー所属・当日の確認が不明、期限切れ、上限超過、結果不明なら送信しない。自動で有料APIやCodexへ切り替えない。Google翻訳・キャッシュ・翻訳保留の仕組みは継続する。

## 私有ファイルと公開データの境界

専用サービスは `/srv/deaf-navi-codex-app-server/`、環境設定は既存の `/etc/deaf-navi-codex-app-server.env`。秘密・利用記録は公開root外の `/srv/deafnavi/shared/ai/`（0700）、ファイルは0600。Git・静的公開物・プロンプト・画面キャプチャにキーを含めない。

```text
DEAFNAVI_TEXT_BACKEND=complimentary
DEAFNAVI_OPENAI_KEY_FILE=/srv/deafnavi/shared/ai/shared-free-tier.key
DEAFNAVI_OPENAI_PROJECT_ID=<確認済みプロジェクトID>
DEAFNAVI_AI_STATE_DIR=/srv/deafnavi/shared/ai
```

既定値は従来の `codex`。APIを有効にするには上記の明示設定と当日の `allowance.json` の両方が必要。`provider=codex_app_server` は既存HTTP契約の識別子で、実際の実行先は `engine=openai_complimentary` と私有使用記録で区別する。

一般公開されたニュースにも個人情報・第三者の健康情報は含まれる。公開済みだから共有可能とは扱わない。送るタイトルと短い要約を実際に確認し、個人・患者・連絡先・秘密・契約上の制限を含まないものだけ `approvedTextHashes` に記録する。正確な文面のhashが当日の許可と一致しなければ送信しない。医療・健康分類や明らかな秘密等は追加の拒否条件であり、正規表現だけで安全判定を完了したとは扱わない。

### Worldの定型的な公開案内に限った共有確認（2026-12-28）

ユーザーの指定によりWorldの取得処理ごとに、未訳分に限って共有適性を判定する。上記の原文共有には引き続き当日承認が必要。対象外の原文は自動承認しない。専用サーバー内の `world-public-facts.mjs` が配信元、取得経路、期限、分類、見出しと要約の一致を確かめ、短い公開案内の全体を既知の語句で解析できる場合に限って、団体・施策・情報保障の種類等を定義済みの語句から構成する。外部へはこの事実と短い連番だけを送る。原文の自由記述、記事URL、配信元URL、指示文、確認用の識別子は含めない。未知語・曖昧な内容・個人や医療に関する内容は保留する。

`world-sharing-review.mjs` は有効な当日・週次記録がある場合に、記事・原文・送信文面・当日確認の組み合わせに対してプロセス内で一度だけ使用できる識別子を発行する。有効期間は最長10分と当日許可の早い方まで。再起動でも失効する。送信時に利用台帳の排他内で元データから再判定し、確認時と同一の送信文面だけをその要求に限って許可する。専用サービスの他用途や共通の `approvedTextHashes` に許可を転用しない。私有の使用台帳には確認時刻と入力・送信文面のハッシュを記録する。無料残量、既存モデル、日次上限、未精算要求の扱いは維持する。

## 毎日の確認と使用

09:00 JST以降の統合日次キュレーションで、OpenAI Usageの同じUTC日の組織全体・全プロジェクト/キー・モデル群の使用量を確認する。前日および既存pendingの日は、専用キーと全体のData sharing incentive tierのモデル別入出力を本番使用台帳と照合する。成功要求の再送はしない。表示遅延だけはpendingで追跡し、無料確定にしない。通常課金・用途不明の利用・異常消費は停止する。前日や過去7日間の表示を当日残量に流用しない。

`account-review.json` は共有設定・登録状態・モデル群の適格性/利用可能性・キー所属・正の残高の実確認記録で、最大7日間だけ有効。`allowance.json` は当日の使用量・無料計上確認と元の設定確認のコピーを持つversion 2。日次更新は設定確認日時・期限を変更しない。キー/プロジェクト/モデルの変更、設定変更の発見、通常課金、認証/権限エラー等は週次期限を待たず `require-account-recheck` で停止する。毎回のAPI送信・サーバー比較・World事前確認が現在の設定記録と照合するため、発行済みの当日許可でも失効する。週次期限が日中に切れた場合も送信しない。

ブラウザはCodex内部を最初に使う。ログイン画面・本人確認で停止した場合は認証回避やCookie転送をせず、既存ログイン済みChromeを代替にする。内部ブラウザのログイン保持は保証しない。どちらでも必要項目を読めなければUNKNOWNのまま記録し、APIを停止する。ブラウザ選択自体を確認済みの根拠にしない。

より早い時刻のWorldで保留された未訳は、朝の共有確認後に既存09:20処理と実行中/完了記録を照合して処理する。利用可能なGoogle翻訳・保存済み訳を使い、不足する承認済み文面を無料APIで補完する。外部のHTTP 429等と利用者の制限指定は区別する。端末が動かない日は当日許可の期限でAPIが止まり、非AI取得・既存キャッシュは継続する。

`scripts/record-complimentary-allowance.mjs` は標準入力の確認結果を記録する補助。アカウントの検証を自動で代行するものではない。秘密はファイルから読み、標準出力には日付・期限・上限・許可文数だけを出す。

- `mode=weekly-account-check`: `checkedAt`（実確認から30分以内）、`model`、`keyProjectVerified/enrolled/sharingEnabled/balancePositive=true`、`groups.high/light` の `model/eligible/modelAccessVerified/groupDailyLimit`、`browser=iab|chrome-fallback`、非公開の根拠記録を指す `evidenceReference` を渡す。7日後の期限は元の実確認時刻から計算し、前の記録を私有履歴へ保存する。この操作だけでは当日のAPI利用を許可しない。未確認の軽量群は省略でき、自動切替には使われない。
- `mode=daily-usage-check`: `checkedAt`（30分以内・当日UTC）、`otherUsageReviewed/billingReviewed=true`、`billingUtcDay`（前日UTC）、`billingStatus=reconciled|pending|no-usage`、`settingsChanged=false`、`anomaliesDetected=false`、`observedGroupTokens.high/light`（当日組織全体の実測）、`dailyBudget`（省略時は最大500000、明示した低い上限も有効）、`publicDataReviewed=true`、`reviewedPublicItems` を渡す。設定とモデル群は有効な週次記録から読み、入力で書き換えない。pendingは表示遅延として既存照合台帳で追跡する。変更/異常がtrueなら設定記録を失効させ、日次許可を発行しない。falseは日次の使用量・計上・既知の変更/異常の確認を表し、全設定を当日見直したという意味ではない。
- `mode=require-account-recheck`: `reason=settings-changed|billing-anomaly|usage-anomaly|account-unavailable` でAPIを停止。通常の確認不能では期限を延長せず、現行許可も止める必要があればこのモードを使う。旧日時・使用台帳・保留予約は保持し、解除には実際の設定確認と当日の使用量確認が必要。
- 旧 `daily-account-check` は週次記録のない移行前環境のみ互換。週次記録導入後は拒否され、既存version 1の日次許可も週次確認の迂回に使えない。
- `mode=approve-text`: 同じ日の有効な許可に、`publicDataReviewed=true` と `reviewedPublicItems` のhashだけを追加する。期限・残量・利用記録は更新しない。
- 二群の適格性と利用可能性は週次設定記録、使用量は当日の実測を使用する。本番自動切替は実応答と無料区分を確認した `modelAccessVerified=true` の群のみ。群の残量は確認済みの組織全体の残量から確認後の実使用・未精算予約を引いて評価し、共通予算と結果不明ロックはモデル変更でも維持する。
- `reviewedPublicItems` の各項目は `id/title/summary` または `id/original_title/original_summary`。共有する文面を変更したら再確認する。
- `scripts/review-public-text.mjs` は `publicDataReviewed=true`、`items`、`purpose=world_translation|public_event_summary|public_cafe_summary|curation_review` を標準入力から受ける。比較には `scripts/curation-review.mjs` を使う。返答は下書きであり、掲載承認・確認期限更新を実行しない。

APIに検索ツールやファイルは渡さない。公式本文・画像・PDFの閲覧は既存の調査方法を使う。画像や長文の転載、日程・会場の推測、48時間期限の見せかけの延長は禁止のまま。

## 使用記録・障害・復旧

`usage-YYYY-MM-DD.json` に日時、プロジェクト、モデル、目的、件数、予約量、実入力/出力tokens、推定費用、課金実測（未確認はnull）、結果を保存する。本文・キーは残さない。

API拒否時も安全な形式のrequest ID・error code/typeだけを保存し、問い合わせ時に照合できるようにする。応答本文・エラーメッセージは入力やアカウント情報を含み得るため保存しない。通常の利用量計算や結果不明時の停止条件は変えない。

`scripts/complimentary-usage.mjs` は非生成・読取専用の状態確認。`actualTokens`（確定実使用）、`heldTokens`（未精算予約）、`accountedTokens`（上限判定に使用）、`historicalReservedTokens`（履歴上の仮予約合計）を分けて返す。`remainingLocalBudget` はDeaf Navi独自上限の残りであり、OpenAI組織全体の無料枠残量ではない。秘密やプロンプトは出力しない。端末からは既存の非公開環境設定を読み込んだ上で実行する。

Worldの既存 `WORLD_JP_CODEX_*` 変数・`codex_app_server` provider・キャッシュ識別子は互換性のため残す。実生成時は応答の `engine=openai_complimentary` と `model` をログへ記録し、新しい翻訳記事には `japanesePostEditEngine` / `japanesePostEditModel` として保持する。旧キャッシュの実行先は推測せずunknownのまま。Google/キャッシュで解決した回は無料APIも呼ばない。

`request.lock` は多重実行を防止する。`inflight.json` は送信前に作成し、処理結果・使用量が確認できた場合だけ除く。通信断・5xx・使用量不明は、翌日になっても自動再送しない。これらの記録が残る場合はOpenAIのリクエスト/使用状況と照合してから、専用バックアップを取り、対象記録だけを復旧する。確認なしに削除しない。

`/health` は認証付きの非生成確認。60分ごとの監視にはこれだけを使う。`/ready` は生成を伴い、当日の文面承認が必要。サービス到達成功を無料枠利用成功と混同しない。

初回は確認済みの短い公開文1件で実行し、プロジェクトと実使用tokens、Usage画面のdata sharing incentive tierを確認する。通常課金や対象外が判明したらAPIを止める。切替前のサービス・環境設定をバックアップし、必要なら当該サービスだけを戻す。PM2全体や他アプリの設定は復元しない。
