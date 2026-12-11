/**
 * 国内版の情報源定義。
 *
 * 情報源を追加するときはこのファイルだけを編集する。
 * - DIRECT_FEEDS / EXPANDED_DIRECT_FEEDS: 直接RSS/Atomフィード
 *   - sourceTier: official（公式）/ specialist（専門）/ broad（関連媒体）
 *   - passThrough: true = 関連スコアによる足切りをしない（専門媒体向け）
 *   - minScore: この情報源の記事に要求する最低スコア（未指定は既定値）
 * - KEYWORD_GROUPS / EXPANDED_KEYWORD_GROUPS: Google News RSS 検索クエリ
 */

export const KEYWORD_GROUPS = [
  { query: '聴覚障害 OR 難聴', defaultCategory: 'general' },
  { query: 'ろう者 OR ろうあ者 OR 中途失聴', defaultCategory: 'general' },
  { query: '手話 OR 情報保障', defaultCategory: 'accessibility' },
  { query: '(聴覚障害 OR 難聴 OR ろう者 OR 手話) (情報保障 OR アクセシビリティ OR 合理的配慮)', defaultCategory: 'accessibility' },
  { query: '(聴覚障害 OR 難聴 OR ろう者 OR 手話) (手話通訳 OR 要約筆記 OR 字幕 OR バリアフリー)', defaultCategory: 'accessibility' },
  { query: '聴覚障害 制度 OR 聴覚障害 支援', defaultCategory: 'policy' },
  { query: 'site:jfd.or.jp', defaultCategory: 'general' },
  { query: 'site:asahi.com 聴覚障害', defaultCategory: 'general' },
  { query: 'site:yomiuri.co.jp 聴覚障害', defaultCategory: 'general' },
  { query: 'site:prtimes.jp 聴覚障害', defaultCategory: 'general' },
  { query: 'site:rehab.go.jp 聴覚障害', defaultCategory: 'medical' },
  { query: 'ろう者 演劇 OR ろう劇団', defaultCategory: 'culture' },
  { query: '手話 舞台 OR 手話パフォーマンス', defaultCategory: 'culture' },
  { query: 'ろう芸術 OR ろう映画 OR デフシアター', defaultCategory: 'culture' },
  { query: '手話映画 OR 手話 監督 OR ろう者 ドキュメンタリー', defaultCategory: 'culture' },
  { query: '聴覚障害 AI OR 難聴 AI OR 手話 AI OR 自動字幕 OR 音声認識 字幕', defaultCategory: 'technology' },
  { query: '聴覚障害 防災 OR ろう者 防災 OR 難聴 災害 OR 聴覚障害 避難', defaultCategory: 'safety' },
  { query: '聴覚障害 イベント OR ろう者 講座 OR 難聴者 セミナー OR 手話講座', defaultCategory: 'event' },
  { query: 'デフリンピック', defaultCategory: 'sports' },
  { query: 'デフスポーツ OR ろう者 スポーツ OR 聴覚障害 選手', defaultCategory: 'sports' },
  { query: 'デフバスケ OR デフテニス OR デフサッカー OR デフバレー OR デフ柔道 OR デフ陸上', defaultCategory: 'sports' },
];

export const EXPANDED_KEYWORD_GROUPS = [
  ...KEYWORD_GROUPS,
  { query: '(難聴児 OR ろう児 OR 聴覚障害学生 OR 手話通訳) (授業 OR 進学 OR ICT OR 教材)', defaultCategory: 'education' },
  { query: '(電話リレー OR 要約筆記 OR 難聴者 OR 手話通訳) (アプリ OR 買い物 OR 窓口 OR 交通)', defaultCategory: 'accessibility' },
  { query: '(ろう者 OR ろう俳優 OR 難聴者 OR 手話 OR 鑑賞サポート) (演劇 OR 芸能 OR ライブ OR 映画祭)', defaultCategory: 'culture' },
  { query: '(ろう者 OR 中途失聴 OR 手話通訳 OR 文字通訳) (ワークショップ OR 展覧会 OR 体験会)', defaultCategory: 'event' },
  { query: '失聴 OR 軽度難聴 OR 聴覚情報処理障害 OR 聞き取り困難', defaultCategory: 'general' },
  { query: '手話言語条例 OR 手話施策推進 OR 情報アクセシビリティ', defaultCategory: 'policy' },
  { query: '筆談対応 OR 文字による通報 OR 電話リレーサービス', defaultCategory: 'accessibility' },
  { query: '舞台手話通訳 OR オープン字幕 OR 日本語字幕上映 OR 鑑賞サポート 字幕', defaultCategory: 'culture' },
  { query: '字幕用スマートグラス OR 字幕タブレット OR ヒアリングループ OR 磁気ループ OR 文字通訳', defaultCategory: 'accessibility' },
  { query: '筆談カフェ OR 耳マーク OR 聾者', defaultCategory: 'general' },
  { query: '盲ろう OR 盲ろう者 OR 盲ろう児', defaultCategory: 'policy' },
  { query: '手話通訳 OR 要約筆記 OR 情報保障', defaultCategory: 'accessibility' },
  { query: '電話リレー OR 遠隔手話 OR 手話リンク', defaultCategory: 'policy' },
  { query: '人工内耳 OR 補聴器 OR 新生児聴覚スクリーニング', defaultCategory: 'medical' },
  { query: 'ろう学校 OR 聴覚特別支援学校 OR 難聴児 教育', defaultCategory: 'education' },
  { query: '字幕 バリアフリー OR UDCast OR 音声認識 字幕', defaultCategory: 'accessibility' },
  { query: 'AI字幕 OR リアルタイム字幕 OR 手話翻訳 OR 音声認識アプリ', defaultCategory: 'technology' },
  { query: '聴覚障害 緊急通報 OR ろう者 避難所 OR 難聴者 災害情報', defaultCategory: 'safety' },
  { query: '手話 研修会 OR 手話体験 OR ろう者 交流会 OR 難聴者 相談会', defaultCategory: 'event' },
];

export const DIRECT_FEEDS = [
  {
    url: 'https://www.jfd.or.jp/feed',
    sourceName: '全日本ろうあ連盟',
    sourceUrl: 'https://www.jfd.or.jp/',
    defaultCategory: 'general',
    sourceTier: 'official',
    passThrough: true,
  },
  {
    url: 'https://www.jfd.or.jp/category/sl-act/feed',
    sourceName: '全日本ろうあ連盟（手話言語法）',
    sourceUrl: 'https://www.jfd.or.jp/',
    defaultCategory: 'policy',
    sourceTier: 'official',
    passThrough: true,
  },
  {
    // 旧 /feed/ は2012年で停止。イベントフィードに切替（稼働中）
    url: 'https://shikaku.in/feed/event/',
    sourceName: 'しかくタイムズ（イベント）',
    sourceUrl: 'https://shikaku.in/',
    defaultCategory: 'event',
    sourceTier: 'specialist',
    passThrough: true,
  },
  {
    url: 'https://www.tfd.deaf.tokyo/feed/',
    sourceName: '東京都聴覚障害者連盟',
    sourceUrl: 'https://www.tfd.deaf.tokyo/',
    defaultCategory: 'local',
    sourceTier: 'official',
    passThrough: true,
  },
  {
    // マガジンハウス運営の福祉クリエイティブマガジン。関連スコアで絞る
    url: 'https://co-coco.jp/feed/',
    sourceName: 'こここ',
    sourceUrl: 'https://co-coco.jp/',
    defaultCategory: 'culture',
    sourceTier: 'broad',
    minScore: 7,
  },
  {
    // 日本ろう者劇団（アメブロ）
    url: 'https://rssblog.ameba.jp/jtd2009/rss20.xml',
    sourceName: '日本ろう者劇団',
    sourceUrl: 'https://ameblo.jp/jtd2009/',
    defaultCategory: 'culture',
    sourceTier: 'specialist',
    passThrough: true,
  },
  {
    // 全日本ろうあ連盟スポーツ委員会 - 国内デフスポーツ大会・選手団情報
    url: 'https://www.jfd.or.jp/sc/feed',
    sourceName: '全日本ろうあ連盟スポーツ委員会',
    sourceUrl: 'https://www.jfd.or.jp/sc/',
    defaultCategory: 'sports',
    sourceTier: 'official',
    passThrough: true,
  },
  {
    url: 'https://jdba.sakura.ne.jp/feed',
    sourceName: '日本デフバスケットボール協会',
    sourceUrl: 'https://jdba.sakura.ne.jp/',
    defaultCategory: 'sports',
    sourceTier: 'specialist',
    passThrough: true,
  },
  {
    url: 'https://www.deafswim.or.jp/feed',
    sourceName: '日本デフ水泳協会',
    sourceUrl: 'https://www.deafswim.or.jp/',
    defaultCategory: 'sports',
    sourceTier: 'specialist',
    passThrough: true,
  },
];

export const EXPANDED_DIRECT_FEEDS = [
  {
    url: 'https://www.pepnet-j.org/feed/',
    sourceName: '日本聴覚障害学生高等教育支援ネットワーク（PEPNet-Japan）',
    sourceUrl: 'https://www.pepnet-j.org/',
    defaultCategory: 'education',
    sourceTier: 'official',
    linkOnlySummary: true,
    minScore: 5,
  },
  {
    // Official centre homepage links this blog; RSS discovered in its alternate link.
    url:'https://mimisuppomiyagi.hatenablog.com/rss',
    sourceName:'みみサポみやぎ公式ブログ',
    requireTopicMatch:true,linkOnlySummary:true,
    sourceUrl:'https://www.mimisuppo-miyagi.org/',
    defaultCategory:'local',sourceTier:'official',minScore:5,
  },
  {
    url: 'https://www.zennancho.or.jp/feed/',
    sourceName: '全日本難聴者・中途失聴者団体連合会',
    sourceUrl: 'https://www.zennancho.or.jp/',
    defaultCategory: 'policy',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://www.com-sagano.com/feed/',
    sourceName: '全国手話研修センター',
    sourceUrl: 'https://www.com-sagano.com/',
    defaultCategory: 'education',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://www.jyoubun-center.or.jp/feed/',
    sourceName: '聴力障害者情報文化センター',
    sourceUrl: 'https://www.jyoubun-center.or.jp/',
    defaultCategory: 'culture',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://shigajou.or.jp/feed/',
    sourceName: '滋賀県立聴覚障害者センター',
    sourceUrl: 'https://shigajou.or.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://www.tokyo-shuwacenter.or.jp/feed/',
    sourceName: '東京手話通訳等派遣センター',
    sourceUrl: 'https://www.tokyo-shuwacenter.or.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://www.nftrs.or.jp/rss.xml',
    sourceName: '電話リレーサービス',
    sourceUrl: 'https://www.nftrs.or.jp/',
    defaultCategory: 'policy',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://www.nf-denwa-relay.jp/rss.xml',
    sourceName: '日本財団電話リレーサービス',
    sourceUrl: 'https://www.nf-denwa-relay.jp/',
    defaultCategory: 'policy',
    sourceTier: 'official',
    // Hearing-only official feed: neutral service notices are relevant too.
    minScore: 5,
  },
  {
    url: 'https://zentsuken.cocolog-nifty.com/blog/rss.xml',
    sourceName: '全通研NOW!!',
    sourceUrl: 'https://www.zentsuken.net/',
    defaultCategory: 'policy',
    sourceTier: 'specialist',
    minScore: 5,
  },
  {
    url: 'https://audiology-japan.jp/feed/',
    sourceName: '日本聴覚医学会',
    sourceUrl: 'https://audiology-japan.jp/',
    defaultCategory: 'medical',
    sourceTier: 'specialist',
    minScore: 6,
  },
  {
    url: 'https://www.hokurouren.jp/feed/',
    sourceName: '北海道聴覚障がい者情報センター',
    sourceUrl: 'https://www.hokurouren.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    minScore: 5,
  },
  {
    url: 'https://www.sapporo-deaf.jp/feed/',
    sourceName: '札幌聴覚障害者協会',
    sourceUrl: 'https://www.sapporo-deaf.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    minScore: 5,
  },
  {
    url: 'https://hyogocenter.jp/feed/',
    sourceName: '兵庫県立聴覚障害者情報センター',
    sourceUrl: 'https://hyogocenter.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    minScore: 5,
  },
  {
    url: 'https://shichocenter.kagoshima.kagoshima.jp/feed/',
    sourceName: '鹿児島県視聴覚障害者情報センター',
    sourceUrl: 'https://shichocenter.kagoshima.kagoshima.jp/',
    defaultCategory: 'local',
    sourceTier: 'official',
    minScore: 5,
  },
  {
    url: 'https://www.otjc.org/news/feed',
    sourceName: '沖縄聴覚障害者情報センター',
    sourceUrl: 'https://www.otjc.org/',
    defaultCategory: 'local',
    sourceTier: 'official',
    minScore: 5,
  },
];

export const SOCIAL_FEEDS = [
  {
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCEL-kFxU_6EnoEB4sj4DBTg',
    sourceName: '全日本ろうあ連盟 YouTube',
    sourceUrl: 'https://www.youtube.com/@JFDVideo',
    defaultCategory: 'general',
    sourceTier: 'official',
    sourceType: 'video',
    minScore: 6,
  },
  {
    url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCv-RELKOhMzxV6wBbIKpbhA',
    sourceName: '全国手話研修センター YouTube',
    sourceUrl: 'https://www.youtube.com/@%E5%85%A8%E5%9B%BD%E6%89%8B%E8%A9%B1%E7%A0%94%E4%BF%AE%E3%82%BB%E3%83%B3%E3%82%BF%E3%83%BC',
    defaultCategory: 'education',
    sourceTier: 'official',
    sourceType: 'video',
    minScore: 5,
  },
  {
    url: 'https://note.com/ontelope/rss',
    sourceName: 'ONTELOPE note',
    sourceUrl: 'https://note.com/ontelope',
    defaultCategory: 'general',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 7,
  },
  {
    url: 'https://note.com/psy_article/rss',
    sourceName: 'うりぼー note',
    sourceUrl: 'https://note.com/psy_article',
    defaultCategory: 'general',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 8,
  },
  {
    url: 'https://udcast.net/feed/',
    sourceName: 'UDCast',
    sourceUrl: 'https://udcast.net/',
    defaultCategory: 'culture',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 7,
  },
  {
    url: 'https://udcast.net/workslist/feed/',
    sourceName: 'UDCast 作品情報',
    sourceUrl: 'https://udcast.net/workslist/',
    defaultCategory: 'culture',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 7,
  },
  {
    url: 'https://palabra-i.co.jp/feed/',
    sourceName: 'Palabra',
    sourceUrl: 'https://palabra-i.co.jp/',
    defaultCategory: 'culture',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 7,
  },
  {
    url: 'https://silentvoice.co.jp/feed/',
    sourceName: 'Silent Voice',
    sourceUrl: 'https://silentvoice.co.jp/',
    defaultCategory: 'education',
    sourceTier: 'broad',
    sourceType: 'social',
    minScore: 7,
  },
];
