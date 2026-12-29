import {reviewedNotice} from './world-reviewed-notices.mjs';
import { createHash } from 'node:crypto';

// Publisher calendar dates verified against original reports, never search,
// event or modification dates. See dev-docs/world-source-dates-20261229.md.
// Match the source and full headline, independent of rotating Google URLs.
const evidence = [
  ['pocosdecaldas.mg.gov.br', '9bfd941aea9f14df208f32357052101348d0f440ea04c741d3a489063d5477a7', '2026-12-17'],
  ['prefeituradebelfordroxo.rj.gov.br', 'bd632f89706d0bc7ef33ea406985c309f199f8d00ccf358d676f96d5721a15b6', '2026-12-11'],
  ['ufficiostampa.provincia.tn.it', 'da24fa6fa96ac50c2fe4c590420ae8910ad1353f2a5138c346da8fba26a206d5', '2026-12-04'],
  ['cna.com.tw', 'ad5fb2742ba3ad23d9135627e97faaa0ecc2cdf6085853cf79855cb8a452d34e', '2026-11-25'],
  ['monitor.co.ug', '9d0317fd82b9f64dd86e5548411a7b3db465ce9c3b40fd5cd63907a7a0129658', '2026-10-04'],
  ['patrimonioculturale.regione.emilia-romagna.it', '0bca64de4241fe8820016b554da364767b0ab568845f558c5141acf48f3a0f49', '2026-11-09'],
  ['japantimes.co.jp', '701115205db33ad651c5134664528c4d4120c85debc1ba79e8700274fa23abb7', '2026-09-18'],
  ['monitor.co.ug', '4d3cbd740f4a1d5a7ad5d32379282df3590c8628693e850fed6ccd5e2d0ab418', '2021-06-02'],
  ['autostrade.it', '1a5745e668df658469bb4cea0539f1bd0195d7cfc4c603b9c62f1f8375531091', '2026-12-03'],
  ['pmpf.rs.gov.br', '3466a38e6379eb8905b2f537dac375201023f586aab21486324c01f954b6b575', '2026-12-03'],
  ['lucasdorioverde.mt.gov.br', '1c8413c1c20db4be85cabd335ee4781b919d2cc287108555b6c1f21ed4245111', '2026-11-07'],
];

const verified = new Map(evidence.map(([host,key,day])=>[host+'/'+key,day]));
const knownBatches = new Map([
  ['monitor.co.ug','2026-06-04T07:00:00.000Z'],
  ['nation.africa','2026-06-05T07:00:00.000Z'],
]);
export function sourceDate(world,title) {
  let source, url;
  try { source=new URL(world.sourceUrl); url=new URL(world.url); }
  catch { return 'unknown'; }
  const time=Date.parse(world.publishedAt);
  if (!Number.isFinite(time) || typeof title!=='string') return 'unknown';
  const host=source.hostname.replace(/^www\./,'');
  const stamp=new Date(time).toISOString();
  const day=verified.get(host+'/'+createHash('sha256').update(title).digest('hex'));
  if (day) return stamp.slice(0,10)===day?'confirmed':'conflict';
  if (knownBatches.get(host)===stamp) return 'batch';
  // The date comes from the publisher's own RSS, never a Google redirect.
  // A permalink can be in the publisher's time zone, one calendar day
  // either side of UTC. Do not derive a publication date from the slug.
  if (world.mode==='official-feed' && source.origin===url.origin) {
    const match=/^\/(\d{4})\/(\d\d)\/(\d\d)\//.exec(url.pathname);
    if (match) {
      const pathDay=Date.parse(match.slice(1).join('-'));
      if (!Number.isFinite(pathDay) || Math.abs(pathDay-Date.parse(stamp.slice(0,10)))>86400000)
        return 'conflict';
    }
    return 'feed';
  }
  return 'unknown';
}
export function articleDate(a) {
  const world={sourceUrl:a.sourceUrl,url:a.id,mode:a.sourceMode,publishedAt:a.publishedAt};
  const status=sourceDate(world,a.originalTitle);
  if (status!=='unknown') return status;
  return reviewedNotice({world,topic:a.topicLabel,original_title:a.originalTitle,
    original_summary:a.originalSummary})?'confirmed':'unknown';
}
