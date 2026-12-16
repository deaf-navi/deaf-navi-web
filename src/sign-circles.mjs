import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { WEB_PREFECTURES as PREFECTURES } from '../config/regions.mjs';
import paths from './assets/prefectures.json' with { type: 'json' };
import { pageSize } from './assets/sign-circles.js';

export const circleRoot = '/connect/sign-circle/';
// Public paths are stable even if the regional grouping or display order changes.
const slugs = {
  北海道:'hokkaido', 青森県:'aomori', 岩手県:'iwate', 宮城県:'miyagi', 秋田県:'akita', 山形県:'yamagata', 福島県:'fukushima',
  茨城県:'ibaraki', 栃木県:'tochigi', 群馬県:'gunma', 埼玉県:'saitama', 千葉県:'chiba', 東京都:'tokyo', 神奈川県:'kanagawa',
  新潟県:'niigata', 富山県:'toyama', 石川県:'ishikawa', 福井県:'fukui', 山梨県:'yamanashi', 長野県:'nagano',
  岐阜県:'gifu', 静岡県:'shizuoka', 愛知県:'aichi', 三重県:'mie',
  滋賀県:'shiga', 京都府:'kyoto', 大阪府:'osaka', 兵庫県:'hyogo', 奈良県:'nara', 和歌山県:'wakayama',
  鳥取県:'tottori', 島根県:'shimane', 岡山県:'okayama', 広島県:'hiroshima', 山口県:'yamaguchi',
  徳島県:'tokushima', 香川県:'kagawa', 愛媛県:'ehime', 高知県:'kochi',
  福岡県:'fukuoka', 佐賀県:'saga', 長崎県:'nagasaki', 熊本県:'kumamoto', 大分県:'oita', 宮崎県:'miyazaki', 鹿児島県:'kagoshima', 沖縄県:'okinawa',
};

export function circleAreas(rows=loadSlots()) {
  return [...blockOf].flatMap(([pref,block])=>{
    const count = rows.filter(s=>s.pref===pref).length;
    if (!count) return [];
    if (!slugs[pref]) throw Error('Missing circle path for '+pref);
    const href = circleRoot+'area/'+slugs[pref]+'/';
    const pages = Array.from({length:Math.ceil(count/pageSize)},(_,i)=>i ? href+'page/'+(i+1)+'/' : href);
    return [{pref,block,href,pages}];
  });
}

// The order follows JIS prefecture codes. Positions are for the nine map labels.
// Boundary paths: lalamalink/japan-map-svg (2026.06.30), CC0 1.0, simplified commands.
export const blocks = [
  ['hokkaido','北海道',1,1, 1640,235],
  ['tohoku','東北',2,7, 1585,760],
  ['kanto','関東',8,14, 1770,1265],
  ['hokushinetsu','北信越',15,20, 993,868],
  ['tokai','東海',21,24, 1325,1670],
  ['kinki','近畿',25,30, 842,1180],
  ['chugoku','中国',31,35, 480,1195],
  ['shikoku','四国',36,39, 630,1850],
  ['kyushu','九州・沖縄',40,47, 278,740],
].map(([id,label,first,last,x,y])=>({
  id, label, x, y,
  prefs: (['kanto','hokushinetsu','tokai','kinki'].includes(id)
    ? PREFECTURES.filter(p=>p.region===id) : PREFECTURES.slice(first-1,last)).map(({name})=>name),
}));
export const mapPaths = paths;
export const mapLeaders = 'M278 820V1490M480 1260V1430M843 1240V1460M1000 940L1200 1220M1300 1640L1160 1480M1650 1265H1540M630 1800V1660';
export const blockOf = new Map(blocks.flatMap(b=>b.prefs.map(p=>[p,b.id])));
const isoDay = value => /^\d{4}-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const fields = ['pref','city','name','venue','days','when','start','end','note','source','url','checked','asOf'];

export function checkedSlots(rows) {
  const seen = new Set();
  return rows.map((s,i) => {
    const error = msg => { throw Error(`手話サークル ${i+1}行目 ${s.name} / ${msg}`); };
    if (Object.keys(s).some(k=>!fields.includes(k))) error('未定義の項目');
    if (!blockOf.has(s.pref) || !s.name?.trim() || !s.source?.trim() || !isoDay(s.checked)) error('出典・参照日・都道府県・名称を確認');
    const url = new URL(s.url);
    if (!['https:','http:'].includes(url.protocol) || url.username || url.password) error('出典URL');
    if (!Array.isArray(s.days) || s.days.some(n=>!Number.isInteger(n)||n<1||n>7)) error('曜日');
    for (const time of [s.start,s.end]) if (time!=null && !clock.test(time)) error('時刻');
    if (s.end && s.start && s.start>=s.end) error('終了時刻');
    for (const key of fields.filter(k=>!['url','days','checked'].includes(k))) {
      if (s[key]!=null && (typeof s[key]!=='string' || /@|(?:0\d{1,4}[-ー ]?\d{1,4}[-ー ]?\d{4})|電話番号|携帯番号|連絡先[:：]/u.test(s[key]))) error('個人情報・連絡先の混入を確認');
    }
    const key=[s.pref,s.city,s.name,s.venue,s.when,s.start,s.end,s.note].join('|');
    if (seen.has(key)) error('同一活動枠が重複');
    seen.add(key);
    return { ...s, block:blockOf.get(s.pref), id:createHash('sha256').update(key).digest('hex').slice(0,16) };
  });
}

export function loadSlots() {
  const dir = new URL('../content/connect/sign-circles/',import.meta.url);
  const files = readdirSync(dir).filter(f=>f.endsWith('.json')).sort();
  const order = [...blockOf.keys()];
  return checkedSlots(files.flatMap(file=>JSON.parse(readFileSync(new URL(file,dir),'utf8'))))
    .sort((a,b)=>order.indexOf(a.pref)-order.indexOf(b.pref));
}
