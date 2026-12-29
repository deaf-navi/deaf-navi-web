# Worldニュース　公式発表と事実の審査記録

2026年12月29日。外部送信を許す単位は確認した公共的な事実に限定する。番号は前回の照合用一覧の順。保存版、掲載順（1始まり）、掲載日（UTC）から再現できる。調査対象は過去638件から33件と別期間627件から18件。14件を保存時点での候補とし、37件を保留した。公開日の期限は維持し、既に掲載した記事は送信しない。一般的な媒体利用許諾に範囲を広げない。

## 取得ごとの処理

- Googleで未訳の記事だけを通常取得と朝の事前審査で共通の専用サービスに渡す。人や医療に関する情報を共有プロジェクトに渡さない。元の配信元・経路・掲載期間・既知の掲載日矛盾・一括日付・要配慮検査を適用。限定承認は個別の範囲に留める。
- 個別確認した発表は world-confirmed-facts.mjs に根拠と主体・動作や状況・対象・受け手を記録。対象記事は見出しと要約の同一性、見出し・URL全体・日時のハッシュ、分類、取得経路、配信元で限定する。重複報道の一方の審査を他方に流用しない。公式発表の日付で対象記事の掲載日を更新しない。再確認には原発表の意味、日付、権利、取り消し、個人の再特定可能性を含める。根拠が変わったら個別記録を停止し再審査する。
- 新しい団体の活動案内は登録済み7団体の固定RSSに問い合わせる。対象は取得からみて公開7日以内、構造を全文解釈できる場合に限る。外部への照会は公式RSSの固定URLのみ。利用者入力のURLをたどらない。原題を検索サービスに送らない。登録媒体の報道では公式発表後72時間以内、公式直接配信では記事URLと時刻の完全一致を要求。同じ主体・サービス・対象に対し公式側の該当が1件で、行為・時制が合う場合だけ共有する。通信失敗・不一致・曖昧な場合は保留。メモリ内の照合結果は10分。新しい経路では送信直前も同じ出典と事実を確認し、当日利用枠と使い切りの審査票を必須にする。既存の独立した審査規則は維持する。
- 未訳のままの候補は .state/world-translation.json の publicReview.factChecks に掲載順（pendingの1始まり）、日付の確度、行為・対象の候補と要確認箇所だけを残す。原文を含む内部の保留情報と照合し、初出日・主体・行為・対象の根拠が揃うまで送信しない。この一覧での語の検出は一切送信を許可しない。supplement.sharing.officialReview はライブ照合の件数で、実際の補完数は supplement.updated と利用台帳で確認する。

## 記事別の審査

|番号|版・順|媒体|掲載日|判定|根拠と範囲|
|---:|---|---|---|---|---|
|1|f792d56・371|qatar-tribune.com|2026-11-11|記事限定|カタール商工省による消費者の権利の啓発。後日の公式掲載と報道日を区別 [根拠](<https://www.moci.gov.qa/en/news/593>) [補足](<https://www.qatar-tribune.com/article/263676/business/moci-raises-consumer-rights-awareness-among-deaf-community>)|
|2|f792d56・388|latimes.com|2026-10-08|保留|字幕に関する語のみ。特定の公共施策を確定できない|
|3|f792d56・464|nytimes.com|2026-02-08|保留|個人の通訳者と出演予定が中心。原文の一部を削ると意味が変わる|
|4|f792d56・469|ctvnews.ca|2026-02-01|保留|地域の会合の告知と開催実績を照合できない|
|5|f792d56・507|koreatimes.co.kr|2026-02-04|保留|講義の字幕眼鏡。実施機関と導入時期の一次資料が不足|
|6|f792d56・595|bbc.com|2026-02-12|保留|法改正の影響に関する見解。施行の予告には使わない|
|7|13a7396・11|tradersunion.com|2026-12-07|保留|政府の増額発表は確認。転載側の初出日と金額の整合が不足 [参考](<https://www.canada.ca/en/canadian-heritage/news/2026/12/building-canada-strong-through-sport-government-of-canada-increases-support-for-canadian-deaf-sports-association.html>)|
|8|13a7396・57|gyeongnampost.com|2026-12-08|保留|個人の議会発言。通訳提供の決定と混同できない|
|9|13a7396・126|shorouknews.com|2026-12-03|保留|職業訓練の報道は確認。実施主体の当該発表との照合が不足|
|10|13a7396・196|minhabahia.com.br|2026-11-22|記事限定|バイーア州の催事における手話対応。73人は支援全体の職員数 [根拠](<https://www.ba.gov.br/comunicacao/noticias/2026-11/385779/governo-da-bahia-reforca-acolhimento-acessibilidade-e-protecao-de-direitos>) [補足](<https://minhabahia.com.br/municipios/micareta-de-feira-2026-plantao-direitos-humanos-acessibilidade/>)|
|11|13a7396・271|allafrica.com|2026-10-21|記事限定|ボツワナ政府広報で公用語化の提案を確認。成立とは扱わない [根拠](<https://dailynews.gov.bw/news-detail/93759>)|
|12|13a7396・288|cbsnews.com|2026-09-23|保留|学校の既存プログラムは確認。当該競技会の主催者発表が未確認 [参考](<https://lansing.aurorak12.org/deaf_hard_of_hearing_program_dhh>)|
|13|13a7396・306|independent.co.uk|2026-04-27|記事限定|HSBC UKが従業員に英国手話の入門研修を提供する予定 [根拠](<https://www.about.hsbc.co.uk/news-and-media/hsbc-uk-first-uk-bank-to-offer-british-sign-language-for-beginners-training>) [補足](<https://www.independent.co.uk/money/british-sign-language-bsl-b2965291.html>)|
|14|13a7396・432|punchng.com|2026-05-22|記事限定|FIFAが大会での手話放送を予告。放送済みとしない [根拠](<https://inside.fifa.com/organisation/news/accessibility-world-cup-2026-disability-social-inclusion>) [補足](<https://punchng.com/fifa-introduces-sign-language-broadcasts-for-2026-world-cup-match/>)|
|15|13a7396・474|independent.co.uk|2026-03-03|保留|個人の募金活動。個人を取り除くと主題が失われる|
|16|13a7396・511|jpost.com|2026-01-02|保留|法案存在は確認。報道時点での審議段階が不明 [参考](<https://main.knesset.gov.il/Activity/Legislation/Laws/Pages/LawBill.aspx?lawitemid=2229809&t=lawsuggestionssearch>)|
|17|4087127・95|alliance-scotland.org.uk|2026-11-12|記事限定|全国ろう児協会の地域助成の公募。受付状況のみ [根拠](<https://www.ndcs.org.uk/community-grants>) [補足](<https://www.alliance-scotland.org.uk/blog/news/national-deaf-childrens-society-opens-community-grants-programme/>)|
|18|4087127・130|regiaonoroeste.com|2026-11-07|保留|21番と同じブラジル高等選挙裁判所の窓口。独立した日付照合が不足し重複保留 [参考](<https://www.tse.jus.br/comunicacao/noticias/2026/Novembro/tse-lanca-central-de-intermediacao-em-libras-para-ampliar-acessibilidade>)|
|19|4087127・136|shorouknews.com|2026-10-28|保留|26、27番と同じ講座。関連する授業と今回の開講を区別できない|
|20|4087127・141|tribunahoje.com|2026-10-27|記事限定|アラゴアス州選挙裁判所で2回の投票時に手話対応を実施 [根拠](<https://www.tre-al.jus.br/comunicacao/noticias/2026/Outubro/tre-al-garantiu-atendimento-em-libras-para-eleitores-surdos-nos-dois-turnos-das-eleicoes-2026>)|
|21|4087127・154|metronews.com.br|2026-11-06|記事限定|ブラジル高等選挙裁判所が手話通訳者のいる遠隔窓口を開設。18番と同一発表 [根拠](<https://www.tse.jus.br/comunicacao/noticias/2026/Novembro/tse-lanca-central-de-intermediacao-em-libras-para-ampliar-acessibilidade>) [補足](<https://metronews.com.br/tse-lanca-plataforma-para-atendimento-a-surdos-com-interpretes-de-libras/>)|
|22|4087127・188|cope.es|2026-11-05|保留|通訳者の仕事に関する記事。独立した制度変更の根拠なし|
|23|4087127・194|cbsnews.com|2026-11-04|保留|観劇用眼鏡の報道。対象施設と機能を裏付ける発表が不足|
|24|4087127・238|ahlmasrnews.com|2026-11-01|保留|公的行事で紹介された技術と実際の提供状況を切り分けられない|
|25|4087127・271|youm7.com|2026-10-30|保留|話者のコメントと試験段階のプロジェクト。承認済みと誤認するおそれ|
|26|4087127・288|elbalad.news|2026-10-28|保留|19、27番と同じ講座。主催者の当該開講日の確証なし|
|27|4087127・289|youm7.com|2026-10-28|保留|19、26番と同じ講座。長い中継識別子と開講日が未照合|
|28|4087127・301|hellorayo.co.uk|2026-10-25|保留|家族の体験が中心|
|29|4087127・338|about.rte.ie|2026-09-21|記事限定|RTÉの公式発表で2026年アイルランド手話啓発週間への参加を確認 [根拠](<https://about.rte.ie/2026/09/21/rte-celebrates-irish-sign-language-awareness-week-2026/>)|
|30|4087127・353|bbc.com|2026-04-28|保留|制度の存在は確認。報道時点での提供条件と初事例という範囲が不明 [参考](<https://www.communities-ni.gov.uk/news/sign-language-act-receives-royal-assent>)|
|31|4087127・378|cbc.ca|2026-08-28|保留|学生個人の制作活動が中心|
|32|4087127・413|cbc.ca|2026-06-24|保留|同じURLの記録が6月16日と24日で異なる。日付の確定まで保留|
|33|4087127・477|bbc.com|2026-02-12|保留|6番に近い影響予測。引用と施行事実を区別|
|34|1ddf2ac・100|eastleighvoice.co.ke|2026-09-23|記事限定|ケニアの平等委員会が既存の法的保護の実施促進を要請 [根拠](<https://ngeckenya.org/blog/statement-by-the-commission-in-commemoration-of-the-international-day-of-sign-languages-2026/10909>) [補足](<https://eastleighvoice.co.ke/news/403727/tel%3A%2B254737500200>)|
|35|1ddf2ac・120|peopledaily.digital|2026-09-23|保留|34番に関連。通訳へのアクセス改善と通訳者の増員の要請を同一視しない [参考](<https://ngeckenya.org/blog/statement-by-the-commission-in-commemoration-of-the-international-day-of-sign-languages-2026/10909>)|
|36|1ddf2ac・132|youm7.com|2026-09-23|記事限定|エジプト社会連帯省の集計。13大学、学生587人、通訳者84人に限定 [根拠](<https://moss.gov.eg/%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2-%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%85%D9%8A/%D8%A7%D9%84%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1/%D8%A7%D9%84%D8%AA%D8%B6%D8%A7%D9%85%D9%86-%D8%A7%D9%84%D8%A7%D8%AC%D8%AA%D9%85%D8%A7%D8%B9%D9%8A-%D8%AA%D8%B3%D8%AA%D8%B9%D8%B1%D8%B6-%D8%AC%D9%87%D9%88%D8%AF%D9%87%D8%A7-%D8%A8%D8%A7%D9%84%D8%AA%D8%B2%D8%A7%D9%85%D9%86-%D9%85%D8%B9-%D8%A7%D9%84%D8%A7%D8%AD%D8%AA%D9%81%D8%A7%D9%84-%D8%A8%D8%A7%D9%84%D9%8A%D9%88%D9%85-%D8%A7%D9%84%D8%B9%D8%A7%D9%84%D9%85%D9%8A-%D9%84%D9%84%D8%A3%D8%B4%D8%AE%D8%A7%D8%B5-%D8%B0%D9%88%D9%8A-%D8%A7%D9%84%D8%A5%D8%B9%D8%A7%D9%82%D8%A9/>) [補足](<https://www.youm7.com/story/2026/9/23/%D8%A7%D9%84%D8%AA%D8%B6%D8%A7%D9%85%D9%86-%D8%AA%D9%88%D9%81%D9%8A%D8%B1-84-%D9%85%D8%AA%D8%B1%D8%AC%D9%85-%D9%84%D8%BA%D8%A9-%D8%A5%D8%B4%D8%A7%D8%B1%D8%A9-%D9%84%D8%AF%D8%B9%D9%85-587-%D8%B7%D8%A7%D9%84%D8%A8%D9%8B%D8%A7-%D9%88%D8%B7%D8%A7%D9%84%D8%A8%D8%A9/7555126>)|
|37|1ddf2ac・184|therailwayhub.co.uk|2026-09-15|保留|鉄道会社の手話通訳提供予定は確認。掲載媒体の日付を確認できない [参考](<https://www.eastlancsrailway.org.uk/news/elr-to-provide-bsl-interpreter-on-board-santa-specials/>)|
|38|1ddf2ac・256|timesofindia.indiatimes.com|2026-06-03|保留|企業の発表と記事に含まれる複数機能の時期・対象範囲が未照合 [参考](<https://www.apple.com/newsroom/2026/05/apple-unveils-new-accessibility-features-and-updates-with-apple-intelligence/>)|
|39|1ddf2ac・283|timesofindia.indiatimes.com|2026-05-12|保留|映画のロケ地の字幕への追加要望。聴覚支援との関連が薄い|
|40|1ddf2ac・427|japantimes.co.jp|2025-11-16|記事限定|東京大会の開幕と日本での初開催を確認。大会初日と掲載日は別 [根拠](<https://www.deaflympics.com/events/439>) [補足](<https://www.deaflympics.com/pdf/eng-25thsummerdeaflympicstokyo2025.pdf#page=3>)|
|41|3e7741b・65|ifronteira.com|2026-10-04|記事限定|サンパウロ州の選挙の第1回投票での手話窓口。45番と投票回が異なる [根拠](<https://www.tre-sp.jus.br/comunicacao/noticias/2026/Outubro/central-de-libras-como-usar-o-atendimento-24-horas-nas-eleicoes-2026>) [補足](<https://ifronteira.com/regiao/2359/central-de-libras-oferece-atendimento-a-eleitores-surdos-ou-com-deficiencia-auditiva>)|
|42|3e7741b・84|etnews.com|2026-09-30|保留|47番と同じ社内研修。企業の第8期実施発表が未確認|
|43|3e7741b・139|cbc.ca|2026-09-23|保留|募金関連の番組。選手の情報と団体の依頼を分離できない|
|44|e2aaf08・28|alsbbora.info|2026-10-21|保留|研修の主催団体・日程と当該講座の公式根拠が不足|
|45|e2aaf08・29|vejasp.abril.com.br|2026-10-22|記事限定|サンパウロ州の第2回投票に向けた手話案内。41番とは別の回 [根拠](<https://www.tre-sp.jus.br/comunicacao/noticias/2026/Outubro/atendimento-em-libras-no-2o-turno-central-24h-tira-duvidas-de-eleitores-surdos>) [補足](<https://vejasp.abril.com.br/cidades/eleicoes-2026-central-de-libras-oferece-atendimento-a-eleitoras-e-eleitores-surdos/>)|
|46|e2aaf08・47|sibconline.com.sb|2026-10-21|保留|関連する公的資料が医療や被害者支援に関係。共有しない|
|47|e2aaf08・114|newspim.com|2026-09-30|保留|42番と同じ社内研修。報道同士の一致だけでは未承認|
|48|02955b0・164|namibian.com.na|2026-10-05|保留|51番と同じ主張。要望主体と公的手続きが未照合|
|49|02955b0・220|youm7.com|2026-09-23|保留|36番と同じ集計を含む複合記事。話者や他の話題を含むため転載側は保留 [参考](<https://moss.gov.eg/%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2-%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%85%D9%8A/%D8%A7%D9%84%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1/%D8%A7%D9%84%D8%AA%D8%B6%D8%A7%D9%85%D9%86-%D8%A7%D9%84%D8%A7%D8%AC%D8%AA%D9%85%D8%A7%D8%B9%D9%8A-%D8%AA%D8%B3%D8%AA%D8%B9%D8%B1%D8%B6-%D8%AC%D9%87%D9%88%D8%AF%D9%87%D8%A7-%D8%A8%D8%A7%D9%84%D8%AA%D8%B2%D8%A7%D9%85%D9%86-%D9%85%D8%B9-%D8%A7%D9%84%D8%A7%D8%AD%D8%AA%D9%81%D8%A7%D9%84-%D8%A8%D8%A7%D9%84%D9%8A%D9%88%D9%85-%D8%A7%D9%84%D8%B9%D8%A7%D9%84%D9%85%D9%8A-%D9%84%D9%84%D8%A3%D8%B4%D8%AE%D8%A7%D8%B5-%D8%B0%D9%88%D9%8A-%D8%A7%D9%84%D8%A5%D8%B9%D8%A7%D9%82%D8%A9/>)|
|50|02955b0・422|ctvnews.ca|2026-02-02|保留|高齢者向け料理講座。提供主体・開催時期と無料条件が未照合|
|51|ae5152d・247|namibian.com.na|2026-10-05|保留|48番と同じ主張。公式の言語承認には読み替えない|
