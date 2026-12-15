// Search areas for the sign circle directory (2026-12-15).
// Hokkaido's four areas (p. 9) and municipalities by subprefecture:
// https://www.pref.hokkaido.lg.jp/fs/1/1/4/5/0/4/8/2/_/北海道災害廃棄物処理計画(R7.3変更).pdf#page=9
// https://www.pref.hokkaido.lg.jp/ss/scs/gyousei/soshikizu.html
// https://www.gikai.metro.tokyo.lg.jp/link/ward_municipality.html
export const districts = [
  { id:'doou', pref:'北海道', label:'道央', examples:'札幌・小樽・室蘭など' },
  { id:'donan', pref:'北海道', label:'道南', examples:'函館・北斗など' },
  { id:'dohoku', pref:'北海道', label:'道北', examples:'旭川・士別など' },
  { id:'doto', pref:'北海道', label:'道東', examples:'帯広・釧路・北見など' },
  { id:'tokyo-23', pref:'東京都', label:'23区', examples:'新宿区・足立区など' },
  { id:'tokyo-other', pref:'東京都', label:'23区外', examples:'八王子市・町田市など' },
];

// Keep these lookups out of the browser bundle. Do not infer a district for
// an unknown municipality or use a municipality from another prefecture.
const municipalities = {
  'doou': [
    '夕張市 芦別市 滝川市 深川市 上砂川町 栗山町 新十津川町 雨竜町 岩見沢市 赤平市 砂川市 南幌町 由仁町 月形町 妹背牛町 北竜町 美唄市 三笠市 歌志内市 奈井江町 長沼町 浦臼町 秩父別町 沼田町', // 空知
    '札幌市 恵庭市 当別町 江別市 北広島市 新篠津村 千歳市 石狩市', // 石狩
    '小樽市 黒松内町 真狩村 京極町 岩内町 積丹町 余市町 島牧村 蘭越町 留寿都村 倶知安町 泊村 古平町 赤井川村 寿都町 ニセコ町 喜茂別町 共和町 神恵内村 仁木町', // 後志
    '室蘭市 伊達市 白老町 安平町 苫小牧市 豊浦町 厚真町 むかわ町 登別市 壮瞥町 洞爺湖町', // 胆振
    '日高町 浦河町 新ひだか町 平取町 様似町 新冠町 えりも町', // 日高
  ],
  'donan': [
    '函館市 福島町 七飯町 八雲町 北斗市 知内町 鹿部町 長万部町 松前町 木古内町 森町', // 渡島
    '江差町 乙部町 せたな町 上ノ国町 奥尻町 厚沢部町 今金町', // 檜山
  ],
  'dohoku': [
    '旭川市 富良野市 当麻町 上川町 上富良野町 占冠村 下川町 中川町 士別市 鷹栖町 比布町 東川町 中富良野町 和寒町 美深町 幌加内町 名寄市 東神楽町 愛別町 美瑛町 南富良野町 剣淵町 音威子府村', // 上川
    '留萌市 苫前町 遠別町 増毛町 羽幌町 天塩町 小平町 初山別村', // 留萌
    '稚内市 中頓別町 礼文町 幌延町 猿払村 枝幸町 利尻町 浜頓別町 豊富町 利尻富士町', // 宗谷
  ],
  'doto': [
    '北見市 美幌町 清里町 置戸町 湧別町 西興部村 網走市 津別町 小清水町 佐呂間町 滝上町 雄武町 紋別市 斜里町 訓子府町 遠軽町 興部町 大空町', // オホーツク
    '帯広市 上士幌町 清水町 更別村 幕別町 本別町 浦幌町 音更町 鹿追町 芽室町 大樹町 池田町 足寄町 士幌町 新得町 中札内村 広尾町 豊頃町 陸別町', // 十勝
    '釧路市 浜中町 鶴居村 釧路町 標茶町 白糠町 厚岸町 弟子屈町', // 釧路
    '根室市 標津町 別海町 羅臼町 中標津町', // 根室
  ],
  'tokyo-23': [
    '千代田区 中央区 港区 新宿区 文京区 台東区 墨田区 江東区 品川区 目黒区 大田区 世田谷区 渋谷区 中野区 杉並区 豊島区 北区 荒川区 板橋区 練馬区 足立区 葛飾区 江戸川区',
  ],
  'tokyo-other': [
    '八王子市 立川市 武蔵野市 三鷹市 青梅市 府中市 昭島市 調布市 町田市 小金井市 小平市 日野市 東村山市 国分寺市 国立市 福生市 狛江市 東大和市 清瀬市 東久留米市 武蔵村山市 多摩市 稲城市 羽村市 あきる野市 西東京市',
    '瑞穂町 日の出町 檜原村 奥多摩町 大島町 利島村 新島村 神津島村 三宅村 御蔵島村 八丈町 青ヶ島村 小笠原村',
  ],
};

const byCity = new Map();
for (const {id,pref} of districts) {
  for (const city of municipalities[id].join(' ').split(' ')) {
    const key = pref+city;
    if (byCity.has(key)) throw Error('手話サークルの地域区分が重複しています '+key);
    byCity.set(key,id);
  }
}

export function districtOf(pref,city) {
  if (!city) return;
  const name = pref==='北海道' ? city.replace(/^札幌市.+区$/,'札幌市') : city;
  return byCity.get(pref+name);
}
