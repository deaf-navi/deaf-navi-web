# World 公開事実と掲載日の確認　2026年12月29日

検索日時を根拠に公開日を更新しない。scripts/world-source-dates.mjs は配信元・原見出し全体の SHA-256 と原記事の日付を照合する。日付は下表の媒体掲載日と取得値の UTC 日が一致したもの。見出しや日付が変わった追加配信元は再確認まで送らない。URLの長さ、HTTPS、分類、経路、期限、全文一致も必要。登録を更新する際は権利条件と一次情報、掲載日、分類を確認し、見出し・引用・氏名・個別の健康情報を送らず、定型の公共事実に限定する。作品や記事本文の転用は認めない。

|配信元の原記事|日付|確認した範囲|
|---|---|---|
|[Poços de Caldas](https://pocosdecaldas.mg.gov.br/noticias/profissionais-da-rede-municipal-de-ensino-concluem-curso-de-libras-com-apresentacao-musical/)|2026/12/17|市立学校職員のブラジル手話講座修了と音楽発表|
|[Belford Roxo](https://prefeituradebelfordroxo.rj.gov.br/2026/12/11/secretaria-municipal-de-educacao-realiza-cerimonia-de-formatura-de-108-alunos-do-curso-da-lingua-brasileira-de-sinais-libras/)|2026/12/11|教育部門の手話講座修了式、受講者の集計|
|[Lucas do Rio Verde](https://lucasdorioverde.mt.gov.br/site/noticias/curso-de-libras-forma-24-profissionais-da-rede-municipal-de-educacao-15296)|2026/11/07|市教育職員の手話講座修了人数|
|[Passo Fundo](https://www.pmpf.rs.gov.br/secretaria-de-cidadania-e-assistencia-social/2026/12/03/prefeitura-lanca-programa-para-ampliar-acessibilidade-de-libras-nos-servicos-municipais/)|2026/12/03|市民サービスの手話対応を拡充する計画の開始|
|[Autostrade per l’Italia](https://www.autostrade.it/en/comunicazione-e-media/comunicati-stampa-corporate/-/bulletin/view/b95e606a-c280-4bec-b426-b3377eb87340)|2026/12/03|全国ろう者団体との料金所の手話試行|
|[Trento 自治県](https://www.ufficiostampa.provincia.tn.it/content/view/pdf/315771#page=1)|2026/12/04|窓口の委託先と期間。Sportello をスポーツと誤認しない|
|[中央社](https://www.cna.com.tw/postwrite/chi/451100)|2026/11/25|河川の自然を紹介する手話ガイドの活動のみ|
|[Japan Times](https://www.japantimes.co.jp/news/2026/09/18/japan/society/deaflympics-public-recognition/)|2026/09/18|大会認知度調査で示された改善と残る課題の両方|

上6配信元は regional-fresh の情報保障（講座は教育も可）に限定。一般記事の解析には通さない。下2件は既存媒体の限定追加。公式団体の直接フィードでは配信元の pubDate を使用し、記事URL冒頭の年月日との大きな乖離を除外する。団体名、実施状況、催し、対象を固定語彙で組み合わせる。提案を実施済みに変換しない。

[Monitor の記事1](https://www.monitor.co.ug/uganda/lifestyle/reviews-profiles/why-learning-sign-language-could-change-deaf-inclusion-5618788) は10月4日、[記事2](https://www.monitor.co.ug/uganda/magazines/healthy-living/transparent-face-masks-make-communication-3423602) は2021年6月2日。[イタリアの文化施設研修](https://patrimonioculturale.regione.emilia-romagna.it/novita/notizie/2026/il-visitatore-sordo-strategie-comunicative-per-una-reale-inclusione-nei-luoghi-della-cultura) は11月9日掲載、16日開催。既知の不一致は旧記事からの補充も止める。同一媒体・同一時刻に20原題以上の検索結果が集中した場合と既知の2群は、独立した根拠のない新規処理を止める。過去掲載を一括削除しない。既存媒体の通常検索で一次資料がないものは unknown とし、既存の審査を維持。全記事の原典を自動取得する仕組みではない。

208900e の600件を前回と同時刻で判定すると、既存95件のうち日付要確認25件を除いて70件。保存分類のまま4件増、新規取得の分類修正でさらに1件が候補。異なる638件では1件から4件。うち追加3件は今回の配信元審査に使用したため、将来の翻訳成功率の推定には使わない。保留3件は引き続き共有対象外。

通常取得では state の dateChecks と publicReview を参照。node scripts/world-review-queue.mjs priorities は保留の確認順をキーで出すだけで、審査や送信を許可しない。World の自動補完は GPT-6.1 Sol の検証済み無料残量を使う。予約前の残量不足は次回再判定し、結果不明の送信は照合待ちを維持する。

本番では専用テキストサービス内の world-source-dates、world-public-services、world-public-facts、world-fact-units、codex-app-server、complimentary-text-client を照合する。専用版クライアントには後者のWorld差分だけを当て、別用途の契約を変更しない。復旧は対象の旧コードと該当PM2プロセスのみ。利用・審査・未精算の台帳は巻き戻さない。
