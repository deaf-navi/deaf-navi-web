# Worldニュースの共有事実の確認

## 2026年12月29日（日本時間） 配信元と事実の追加審査

対象はGoogle翻訳で未訳になった記事のみ。個人の属性や医療情報を使わずに意味が成立する事実を、確認した語彙と集計値から組み立てる。学校への提案、団体の懸念、チームの目標、施策の実施を区別する。見出しと要約の一致、記事の有効期間、掲載保留、無料枠の当日確認、送信時の再判定は維持する。新しい配信元は下表の HTTPS ホスト・取得経路・分類・事実の組み合わせだけを許可し、汎用の解析には回さない。

| 配信元と根拠 | 経路と分類 | 共有する範囲 |
|---|---|---|
| [www.mdr.de](https://www.mdr.de/presse/mediendossier-prinzessin-aus-glas-100.html)・[ARDの番組発表](https://www.ard.de/die-ard/ard-programmdirektion/programmpresse/pressemeldungen/20261216-die-prinzessin-aus-glas-pm-100.html) | regional-fresh、一般・文化 | 確認した童話映画の作品名、架空の主人公の設定、クリスマスのテレビ初放送または翻案。実在の俳優情報や役名は含めない |
| [www.caceres.mt.gov.br](https://www.caceres.mt.gov.br/Noticias/Educacao-de-caceres-encerra-cursos-de-libras-2026-e-fortalece-acoes-de-inclusao-11474/) | regional-fresh、情報保障・教育 | カセレス市教育部門の2026年ブラジル手話講座の終了 |
| [www.comitatoparalimpico.it](https://www.comitatoparalimpico.it/comunicazione/attivita/notizie/dal-comitato/winter-deaflympics-2027-litalia-presenta-la-squadra-per-i-giochi-invernali-dei-sordi-20-azzurri-a-caccia-di-medaglie-in-austria.html) | regional-fresh、デフスポーツ | 2027年冬季デフリンピックのイタリア代表発表と人数 |
| [www.swissinfo.ch](https://www.swissinfo.ch/eng/various/sign-language-1st-in-switzerland-for-genevas-municipal-police-force/91400179) | major-media、情報保障 | ジュネーブ市警の手話通訳サービス |

前日の比較と同じ `08b8bed`、同じ時刻で再生し、65件を維持して28件追加。600件中93件が候補、要配慮132件、配信元等270件、文面105件を保留。判定IDのSHA-256は `643e16541f097a8c8d622fa6af5a40d26360a82a3a976fbf4d8b52cac2c32324`。追加28件に人名・連絡先・医療・否定・不一致・経路変更等を加えた616通りで送信対象外を確認した。掲載済みの比較記事は再送しない。

07:42取得分（`7a99d54`）の掲載600件では66件から94件。翻訳保留3件の再判定ではMDRの初放送のみが候補。手術費支援は医療、家族の体験は個人情報を除くと要点を保てないため対象外。候補数と本番の補完実績は分けて確認する。

### 08:19の本番取得と追加審査

Google翻訳の待機中にMDRのテレビ初放送1件をGPT-6.1 Solで補完。入力214・出力74トークン。送信した事実と元記事のハッシュを照合し、[取得処理](https://github.com/deaf-navi/deaf-navi-web/actions/runs/52406722551)の公開結果を日本語ページ・RSS・記事JSON・アプリ用JSONで確認。元の2件は共有せず、別に未訳3件を検出した。

- [PUNCHの配信記事](https://punchng.com/lagos-cuts-imports-with-local-braille-sign-language-materials/)で2026年12月28日23時 UTC の配信と教材の現地生産を確認。www なしの HTTPS 配信元と major-media、情報保障・教育の分類に限定し、ラゴスでの点字・手話教材生産と輸入依存を減らす目的だけを共有できる。輸入削減量は推測しない。
- [Monitorの原記事](https://www.monitor.co.ug/uganda/news/national/uhrc-asks-govt-to-hire-sign-language-interpreters-3863178)は2022年6月29日付。取得した2026年6月4日とは異なり有効期間外のため、掲載台帳で該当記事だけを source-date-review として保留する。
- 新しい医療記事は共有しない。

## 以前の審査記録

2026年12月28日（日本時間）

## 通常取得と朝の補完

Google翻訳で未訳となった記事に限る。登録した配信元、経路、期間、分類を確認した上で、専用サーバーの `world-fact-units.mjs` と `world-public-facts.mjs` が送信候補を作る。配信元と原文の照合は内部で行い、原文・記事URL・担当者名・自由記述を自動共有しない。個別に承認した原文があっても、通常の自動補完には事実の判定を必要とする。明示的な個別校正と他のサービスの承認条件は変えない。

- 署名・講師名・番組の表記等を独立した欄として識別し、出来事の主体、対象、提供内容、実施状況を読み取る。出力は管理した語彙と範囲を確認した日だけで構成し、自由記述を切り貼りしない。
- 個人や医療情報を必要とする話題、否定・中止・不確かな条件がある文、見出しと要約の不一致、権利や事実関係を判断できないものは送らない。要請、動議可決、計画、実施を区別する。投稿文から推測して実施日や人物を追加しない。
- `/filter-approved` の確認だけでは生成しない。通常は原文の承認状況にかかわらず、送信時に原文と構造化した事実を再計算し、対応する一度限りの確認記録を照合する。確認記録が欠けた場合は送信しない。予算と当日・週次の確認、未精算時の停止、公開前検査は従来どおり。
- 共有可能でも掲載を見合わせる記事がある。出典の日付に矛盾があれば、掲載確認台帳の `source-date-review` に記録し、既存の公開審査を通す。日付未確認のまま、検索結果の時刻だけで新着としない。

## 公共サービス・教育・団体競技などの追加規則

通常取得と朝の再確認で共通の `world-fact-units.mjs` を使う。追加規則は見出しと要約が同一で、登録した放送局の番組表記を除き、文全体を解釈できるものに限る。従来どおり、自治体3件には各自治体の専用規則だけを使う。提供の合意、試行、要請、予定、目標、結果を区別し、団体競技の勝敗や相手、対象人数を保持する。外部に渡すのは既定の語彙と範囲を確認した数に限定する。推論モデル、学習データ、記事IDによる許可リストは使わない。

比較用の `08b8bed` の `docs/articles-world.json` 600件を、2026年12月27日23時10分31秒 UTC 時点で、個別の原文承認なしで再生。既存26件と追加39件の計65件が候補になった。配信元等で274件、要配慮で132件、文面で129件を保留した。これは比較用記事での判定数で、実際の補完件数や今後の成功率ではない。未訳だけを補完し、1回50件の上限・予算確認・掲載日の保留を維持する。比較用記事の再送はしない。

検証時は `createWorldSharingReview().screen` に掲載順の1始まりの文字列ID、`issue: false`、`factsOnly: true` を指定する。判定結果の `approvedIds` を順序どおり `JSON.stringify` したUTF-8のSHA-256は `2d54c516c39806d0627917b1fe6c701dfcba7f9c3e07c05a905755dc37f7ecb3`。既存の掲載・翻訳待ちデータの変更は不要。追加対象に氏名や否定、医療、期間違反などを加えた702通りで保留を確認した。

## 追加配信元の審査

配信元のサイトと保存済み配信経路を照合した。新規の外部取得先や認証情報は追加しない。追加する3件は地方自治体の公式告知から抽出した、組織の施策に関する事実のみに限定する。記事本文・画像・表現の転載やAI学習用の文面共有の許諾は仮定しない。自治体ごとに下記のテーマと `regional-fresh` の経路、HTTPSの正確な配信元、45日以内、既存のGoogleニュース記事URLを確認する。別部門・別配信元の同文、任意の住民記事や市の一般発表は対象外。

| 配信元 | 対象の公表事実と根拠 |
|---|---|
| www.sanrafael.gov.ar | 市の監視員の[点字・手話対応](https://www.sanrafael.gov.ar/sembrando-inclusion-inspectores-municipales-ya-utilizan-sus-remeras-con-braille-y-lengua-de-senas-en-las-calles-de-san-rafael/)と[手話研修](https://www.sanrafael.gov.ar/inspectores-de-estacionamiento-controlado-de-la-municipalidad-de-san-rafael-se-capacitan-en-lengua-de-senas/) |
| santarem.pa.gov.br | 市の[ブラジル手話と点字の職員研修](https://santarem.pa.gov.br/noticias/educacao/santarem-avanca-na-educacao-inclusiva-com-formacao-de-profissionais-em-libras-e-braille-vegli8 ) |
| gurupi.to.gov.br | 市教育職員向け[ブラジル手話講座の進捗](https://gurupi.to.gov.br/2026/12/educacao-de-gurupi-conclui-primeira-etapa-do-curso-de-libras-para-profissionais-da-rede-municipal/) |

残り10配信元は今回追加しない。ifsertaope.edu.br は非営利等の条件付き表示、prefeituradebelfordroxo.rj.gov.br、agencia.go.gov.br、www.pmsg.rj.gov.br、www.koreatimes.co.kr は権利留保等があり、対象事実の追加検証を保留。pocosdecaldas.mg.gov.br は403、www.comitatoparalimpico.it は503、www.caceres.mt.gov.br と www.ufficiostampa.provincia.tn.it は接続の時間切れ、patrimonioculturale.regione.emilia-romagna.it は記事と条件の照合未了。アクセス制限の回避やドメインの一括許可は行わない。

## 今回の保留4件

8時10分の取得で残った4件を記事URLと元の文面で照合した。9時11分に従来の個別承認経路で金融講座と手話資料が補完されたため、その訳も確認台帳に保持する。両記事は今回の事実抽出による補完数に含めない。同じ回に追加された台湾の劇場字幕の見出しは[配信元の12月10日付の記事](https://news.pts.org.tw/article/839462)で確認した。対象者の区切りの違いを認識し、劇場用字幕の対象と用途のみを取り出す。

3件の同一配信元の検索時刻は12月24日17時44分（韓国時間）。[配信元のニュースサイトマップ](https://www.ablenews.co.kr/sitemap.xml)で確認した12月18日〜24日17時37分の100件に一致なし。時刻は配信元の掲載日時として保証できない。既存の公開確認台帳に3件を保留として追加した。削除・掲載終了・恒久除外にはしていない。

- 金融講座は、固有名のある講座名を落として福祉館・講座分野・対象の事実を抽出可能。開催月と元記事の日付を照合できるまで公開を保留。
- 映画の招待は個人の事情や医療情報を含むため自動共有しない。同じ作品の招待は[2021年6月に報道](https://cc.newdaily.co.kr/site/data/html/2021/06/08/2021060800042.html)されており、今回の新しい招待か未確認。
- 医療機器の手話資料は分野を落とすと要点が変わる。[同一見出しの掲載記録](https://www.dobongcil.or.kr/news/372100)は2026年3月。自動共有しない。
- 家族の体験は識別につながる内容を除くと独立した出来事を確認できない。無料枠の共有対象外とし、既存のGoogle翻訳再試行の対象に残す。
