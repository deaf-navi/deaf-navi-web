import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { WEB_PREFECTURES as PREFECTURES } from '../config/regions.mjs';
import paths from './assets/prefectures.json' with { type: 'json' };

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
