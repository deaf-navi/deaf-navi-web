# 無料APIによる選別・抽出・比較

2026-10-24：宿泊案内の公式HTML比較・新規候補の条件抽出も既存サーバー処理へ統合。`SERVER_CURATION.md`の宿泊節に従い、私有lodgingTargets/lodgingCandidates・公開guesthouses.json・lodging-review.jsonを使う。従来のイベント日付規則を常設宿へ流用せず、料金・予約の原文と最新掲載版を比較する。候補の運営属性・現在の受付と公開判断は実確認を残し、無料枠・共有条件は変更しない。

2026-10-21更新：日次の起動主体と共有確認済み同一文面の再利用は `SERVER_CURATION.md` に従う。サーバーが09:10に比較し、許可台帳更新時も再開するため、Codexから日次CLIを重複実行しない。Worldは09:20の既存workflowが承認済み未訳を処理する。以下の旧手動起動・新しいcronを追加しない記述は、この承認済みの移行範囲について置き換わる。新規共有適性、画像/PDF、公開承認、無料アカウント確認は例外対応として残る。

2026-10-18のユーザー許可範囲。Codexは共有適性の確認、新規情報源と例外の調査、公開差分の確認を担当する。全件を毎回LLMで読み直さず、同じ文面・同じ判定仕様の結果は私有キャッシュを再利用する。

## 国内ニュース

### CI候補から既存のサーバー比較へ渡す

1. 国内収集の成功runのサマリーにある「URL・記事hashの台帳」を開く。最新mainの `.state/news-review-candidates.json` で同じURLと `articleHash` が残ることを確認する。このJSONを下記の `QUEUE` とする。個別本文・共有可否は候補台帳に含まれない。
2. 非公開のローカルJSON `REVIEW` に候補の `sourceUrl` と `articleHash` をコピーする。`node scripts/news-review-handoff.mjs inspect QUEUE REVIEW` は候補URLのHTMLを読み、サーバーと同じ方法で `documentHash` を表示する。公式性、本文の関連性、短文と題名の共有適性を実読し、共有できる場合にだけ `title`、`officialVerified: true`、`fragments`（短い原文の文字列配列）、`approvedDocumentHash`（確認した版のhash）、`sharingReviewedAt`（実際の確認時刻、タイムゾーン付き）をREVIEWに記入する。転載、非公式の二次情報、非公開文面、原典に解決できない候補は保留する。
3. `node scripts/news-review-handoff.mjs target QUEUE REVIEW` は現行記事hash・公式HTMLの版と抜粋を再照合し、私有カタログ用の1項目を出力する。既存の更新手順でサーバーの `curation-review-catalog.json` の `discoveryTargets` に追加する。同じニュースURLの旧項目はこの項目へ置換し、他の対象を保持する。カタログ更新は既存pathの起動対象。09:10のtimerと同じ日次比較を二重起動しない。無料口座・残量・当日許可・文面照合を通った場合だけ既存の `curation_review` が結果を私有 `discovery-review.json` に保存する。キャッシュ再利用・新規送信・保留はサーバーの内訳で確認する。
4. 私有結果を `REPORT` として読み、最新QUEUEで `node scripts/news-review-handoff.mjs draft QUEUE REVIEW REPORT` を実行する。取得時刻、記事hash、文面に対応する応答ID、モデル、原文根拠と現在の公式HTMLを照合し、`approved: false`、`reviewedAt: null` の補正案を表示する。公開確認者が元記事・分類・根拠を点検した場合にだけ、実際の `reviewedAt` と `approved: true` を付けて `content/news/assisted.json` の同じIDの記録を追加・更新する。通常の公開経路で取り込む。CLIはカタログ、共有許可台帳、公開ファイルに書き込まない。

2026-10-22更新：新規情報源の候補選別は `SERVER_CURATION.md` の「新規候補と公式HTMLの拡張」に従う。共有確認後の候補は私有カタログの `discoveryTargets` へ登録し、サーバーが関連性・開催条件を抽出する。Codexは `discovery-review.json` の新規・変更・不足と掲載前確認を担当する。候補の抽出結果を既存掲載との一致や公開承認として扱わない。無料枠、通常回数、共有条件は共通のまま。

1. 既存の06:10/12:10/18:10 JST更新でRSSと検索を取得。難聴・聞き取り困難、情報アクセシビリティ、文字通報、鑑賞支援の検索を追加。みみサポみやぎ公式ブログと全国盲ろう者協会の公式お知らせも取得する。雑記を含むブログは本文の関連性条件を必須とし、本文を一覧へ転載しない。
   教育・ICT、生活窓口・交通、演劇・芸能、体験会・ワークショップは当事者または支援の語と組み合わせて検索する。PEPNet-Japanの公式RSSはリンク案内で掲載し、沖縄聴覚障害者情報センターはお知らせ専用RSSを取得する。翻訳字幕付き予告編は、鑑賞支援の手掛かりがある場合に選別を続ける。
2. 基礎選別は継続。漏れの候補を `.state/news-review-candidates.json` に最大40件のURL・hashとして残す。これは非掲載の調査入口であり、API送信済み・掲載承認済みを意味しない。画像一覧・広告等の明示除外、掲載済み記事の近似重複、候補間の重複は再調査へ回さない。関連性不足・本文未確認・点数不足は候補に残す。公式・専門の直接取得、その他の直接取得、検索で発見した公式・専門、その他の順に優先し、同じ優先度では配信元を交互に選ぶ。本文や個人名は追加保存せず、理由・配信元ドメイン・優先順位を記録する。
3. 日次調査で候補の公式本文を確認し、共有に適した短い抜粋を選ぶ。`prepare-curation-review.mjs` で本文中に抜粋が存在するか照合し、`curation-review.mjs` で関連性と開催案内/開催報告を抽出・比較する。APIが関連ありとしただけで公開せず、根拠との一致を確かめる。
4. 確認済みの差分だけ `content/news/assisted.json` へ記録する。ID・取得文面hash・元URL・短い根拠・モデル・確認日時・approvedを保存。必要な場合は確認者が書いた180文字以内の `publicSummary` で、関連する支援内容を簡潔に説明できる。原文の長文転載や未確認条件の補完はしない。本文変更や7日経過で無効となり、再確認まで元の選別に戻る。開催日を公開日に変えない。明示的な無関係判定・広告・工事中除外は補助結果でも解除しない。APIのno判定だけで既存記事を削除しない。

ニュースの保存済み一覧には補助判定の日時・期限・記事hashと公開文面hashを添え、再ビルドでも確認済みの分類を保持する。改変・7日失効は再ビルドでも除外し、承認取り下げは収集時の承認台帳との照合で再確認へ戻す。日時を延長しない。新しい記事を取得できたURLは旧スナップショットで補わず、変更後の本文が旧承認を引き継がないようにする。保存済み要約だけで関連性を再認定しない。

## Worldの取得ごとの共有確認（2026-12-28）

ユーザー指定により、通常のWorld取得のたびに新着と保留のうち、保存訳とGoogleで訳せなかった記事を同じ実行中に確認する。対象にはGoogleの待機中や制限で未送信の記事も含める。結果照合待ち・掲載保留は既存条件で除く。既存の承認済み原文を優先する。原文が未承認の場合は、専用サーバーで公開案内の事実を抽出して適性を確認できた場合だけ、定義済みの語句から組み立てた事実を送る。原文の共有許可は追加しない。確認方法は `COMPLIMENTARY_TOKENS.md` を参照。

未訳を100件ずつ確認した後、対象記事から既存の上限50件までを選ぶ。通常の取得中に補完を実施する。無料枠の条件を確認できない、実行時間や残量の上限に達した、または個別確認が必要な場合は保留する。未送信・応答不明・生成済みを区別する。共有判定と日本語公開検査は独立して行う。

## Worldの朝の補完

朝の確認は当日の利用許可と例外対応のために継続する。09:20の事前確認でも同じ共有判定を行う。事前確認では一時的な送信許可の発行や翻訳をせず、実際の起動時に判定し直す。

朝の同じ日次作業で、アカウントの無料枠・共有適性・正確な保留文面を確認した後、承認済みの未訳があれば既存 `Curate & Build World` を main・通常補完モード（`use_codex_post_edit=false`）で1回実行する。起動中・待機中の同じ対象は合流して結果を待ち、成功要求を再送しない。Google翻訳は利用可能なら使い、保存済み訳も再利用し、不足分だけを当日の確認済み無料APIで処理する。GoogleのHTTP 429等は外部応答であり、ユーザーがGoogle翻訳や無料APIを禁止した指示として扱わない。新しいcron・追加校正全件モード・上限回避は追加しない。

起動・workflow成功と翻訳完了を区別し、承認した固定URL/文面hashについて日本語・公開データの実行エンジン/モデル・公開画面を照合する。承認済みの未訳が残れば理由を確認して扱い、12:10の別実行待ちだけにしない。実使用量を同じUTC日のUsageのData sharing incentive tierと照合し、反映待ちは既存の私有billing-reconciliation台帳で追跡する。全件Googleやキャッシュで解決した場合のAPI0件は正常と区別する。

毎朝09:20より前に最新mainで `node scripts/world-review-queue.mjs status` を実行する。掲載済みは固定URL・原題・原要約の3点一致で除外する。対象期間外と編集保留は理由付きで分け、翻訳成功には含めない。原文変更は別の審査対象とする。

1. 私有環境で同コマンドの `inspect` により未訳の原題・原要約を実読し、公開性・関連性・転載制限・個人情報・医療情報を個別に確認する。原文をCIログに出さない。制限該当や判断できない原文は承認しない。
2. 共有可能な行のidだけを `{"publicDataReviewed":true,"keys":["…"]}` として `prepare` の標準入力に渡す。出力を既存の私有経路で `record-complimentary-allowance.mjs` の `approve-text` に渡し、当日許可と一致を確認する。一括自動承認・翌日への許可流用はしない。
3. 通常実行では保存訳とGoogleを先に使い、翻訳不能分だけを再照合して無料APIへ送る。1回最大50件。共有未確認は次の確認へ残す。成否不明・拒否・応答異常は自動再送せず、`reviewRequired` と私有台帳・原応答を突合してから扱う。直近の正常な取得結果で再試行した場合も検索の取得時刻は更新しない。
4. 承認済みで送信前の保留が残った場合のみ、既存 `review-public-text.mjs` の通常モードで対象の固定ID・原題・短い要約を補完できる。既存の上限は守り、成功済み・要照合は送らない。原文・ID・日本語とエンジン/モデルを照合した結果だけを600件の上限内で合流し、残るpending・確認日時・履歴を保持してWorldとアプリAPIのbuild、verify、既定のPR・CI・公開手順へ進める。

## イベント・カフェ

1. 既存の収集・照合が得た公式HTMLを対象に、`prepare-curation-review.mjs` へ `targets`（kind、title、sourceUrl、sourceMode=html、officialVerified、短いfragments、既存baseline、固定recordId）を渡す。1回最大8件。`approvedDocumentHash` がある場合はページ全体の変更も例外にする。結果は公開root・Gitの外へ0600で保存する。URLの取得失敗・抜粋の消失・画像/PDFは例外として返す。
2. 抜粋・題名を実際に読んで共有適性を確認し、当日allowanceに `prepareReviewItem` が作る正確な文面hashを登録する。個人の健康の話・名前・連絡先等を含む文面は送らない。自動fetchや正規表現だけでpublicDataReviewedをtrueにしない。
3. `curation-review.mjs` に `publicDataReviewed=true/tasks` を渡す。APIは日付・会場・申込・情報保障・状態を根拠の原文とともに返す。別工程が引用の存在、年を含む日付、必須項目、既存台帳との差異を検証する。締切日を開催日として返した場合も既存日付との比較で例外にする。未知の新規開催はbaseline不足として例外になる。
4. 既存情報と一致した抽出は `corroborated`、変更・不足は `exception`。結果の `reviewedAt=null` と `publicationApproved=false` は仕様。APIは目視や掲載承認を代行せず、48時間期限を延長しない。申込条件など新しく見つかった情報も差分として確認する。カフェDBと国内イベントの公開は従来の `CAFE_EVENT_CURATION.md` / `EVENT_CURATION.md` に従う。

## 実行場所と頻度

### 日次のイベント・カフェ比較

`/srv/deaf-navi-codex-app-server/curation-batch/scripts/daily-curation-review.mjs` を09:00 JSTの既存heartbeatから1回実行する。別cronは追加しない。現在の `events.json` と `curate-cafe-events.php --review-export` の読み取り専用出力から比較基準を作る。カフェの固定ID・掲載revision・根拠revisionも照合し、非公開レコードや管理メモは出力しない。

私有 `curation-review-catalog.json`（version 1、targets）は、kind/recordId/title/sourceUrl/sourceMode=html/officialVerified=true/fragments/approvedDocumentHash/sharingReviewedAtを持つ。公式本文と共有する短文を実際に読んで登録する。全文hashは `prepare-curation-review.mjs` が実取得した `sourceDocumentHash` を使う。カタログ登録だけでは当日のAPI送信を許可しない。初期対象は確認したHTML資料から増やし、未登録・変更された文面は例外に残す。

通常の国内イベント6週間・カフェイベント4か月・公演6か月の範囲で、登録済み情報をイベントとカフェ交互に最大40件選び、4件ずつ順番に比較する。同じURLのHTMLは実行内で一度だけ取得し、全文hashと抜粋の存在を再照合する（取得失敗も実行内で再送しない）。イベント・手話カフェの新規候補は 件数上限を設けず、最大4件ずつ準備・抽出する。1要求のトークン上限と共通の日次トークン予算を適用する。API/キャッシュ異常時は後続バッチも止め、UNKNOWNと例外を残す。

API結果・既存キャッシュと最新台帳を比較し、一致は `corroborated`、差異・不足・未登録・目視対象は `exception`。対象上限超過は `deferred` として保持する。48時間の期限切れやカフェのrevision不一致を、この処理で復旧・承認しない。常設店舗の年次棚卸は別途維持する。

表記の違い等を公式本文と掲載内容で実際に照合済みの場合だけ、私有カタログの `comparisonReview` に `baselineHash/documentHash/decisionHash/checkedAt/note` を保存できる。根拠本文、最新掲載内容・カフェrevision、抽出結果が全て同一で、理由が `differs-from-current` のみの場合は `reviewed-unchanged` に分ける。差分と確認日時を結果に残し、毎日の同じ確認を避ける。日付不足、関連性不明、別の出力、48時間切れ、本文や掲載内容の変更には使えない。掲載承認や鮮度延長を意味せず、`reviewedAt=null/publicationApproved=false` を維持する。

同日・同じ台帳/カタログ/当日共有許可の再実行は保存済み結果を返す。強制再調査は `--research --force` の明示実行のみで、無料枠や結果不明の停止条件は共通。新規API送信は当日許可に正確な文面hashがあるものだけ。未承認の1件で他のキャッシュ照合を止めない。API/キャッシュ異常時の送信件数はUNKNOWN(null)とし、自動再送しない。

`daily-curation-review.json` は公開root外に0600で保存する。Codexは主に `exceptionRecords` と未探索の情報源を確認し、一致した抽出を毎回手で作り直さない。新規発見、画像/PDF/SNS、共有適性・当日無料枠の確認、掲載差分の承認は残る。公開DB、承認台帳、reviewedAt、年次期限をこのCLIから更新しない。

本体はGitHubのCI・PR・既定公開後、同じcommitのscripts（daily/prepare/curation-review/contract/complimentary-text-client）と参照するsrc/lib（thumbnail-fetch/thumbnail-metadata/text）を専用サービス内の版別フォルダへ設置し、`curation-batch` のリンクを原子的に切り替える。共有クライアントに変更がある場合はHTTPサービス側にも同じ変更を適用し、専用PM2プロセスだけを再起動する。キー設定は保持する。切替前のフォルダと私有カタログ・結果を保持し、旧リンクへ戻せるよう記録する。

比較CLIは `/srv/deaf-navi-codex-app-server/curation-review.mjs`、私有キャッシュは `/srv/deafnavi/shared/ai/curation-review-cache.json`。当日の承認済み文面だけ処理する。ロックにより二重実行を防ぐ。同じ結果は再取得せず、再利用時に既存台帳・取得時刻との比較をやり直す。結果不明の送信を自動再試行しない。

日次の `deaf-navi-2` に統合し、新しいcron・定時API連打は追加しない。登録済み情報源の復旧は引き続き非AI。毎日の共有適性・無料枠確認は必要なため、Codexが完全に不要になるわけではない。新規発見・画像・PDF・SNSの実確認も残る。

調査・再試験に限りCLIへ `--research` を付け、実要求数を通常処理と別に記録する。トークン予算、当日残量、秘密保護、結果不明時の停止は共通。モデル比較時の `modelOverride` も調査CLIのみ。定時HTTPの入力から上限を回避する経路はない。

API応答の件数・固定ID・重複はバッチ全体で厳密に検証する。その上で、引用や日付が根拠と合わない項目だけを `api-evidence-invalid` として私有キャッシュへ保存し、正常な項目の照合は継続する。無効な原文や出力は保存せず、同じ文面の無効結果を自動再送しない。別IDや結果不明の応答をこの仕組みで正常扱いしない。

## 比較と公開

日次で候補台帳の `counts` / `comparison` と、APIの `submitted/cached/corroborated/exceptions`、実使用量・無料枠区分を比較する。候補数の増加だけを改善と見なさず、明示除外・重複を再確認せずに済んだ件数と、根拠を確認して掲載できた取りこぼしを分けて記録する。`feedChange=unchanged` は取得済みフィードの同一性だけであり、公式本文の再確認や48時間期限の更新を代行しない。上限で後回しになった件数も `deferred` に残す。既存の私有キャッシュを使う場合も鮮度と台帳との差分を毎回検証する。

実測: みみサポみやぎの開催報告、ふれあいランド岩手の交流会、豊中市の手話カフェの3資料を両モデルで比較。関連性、記事種別、開催日と会場は一致。6.1 Solは比較データに未収録の「予約制」を抽出し、例外確認になった。少数の試験で全情報源の精度を保証せず、未確認の新規情報を自動公開しない。

新しい情報源の構造変更、根拠のない出力、日付不足、通信失敗、無料枠不明は既存処理を維持して例外に残す。私有原文やAPIキーはPRに含めない。
