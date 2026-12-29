import {releaseHash} from './world-release.mjs';
import {publicHeadline,textReason} from './world-direct.mjs';

const sport='https://ukdeafsport.org.uk/';
const action='https://deafaction.org/';
const publicTerms=new Set(('a an and at by for from in of on the to with uk gb british deaf sport sports deaflympics '+
  'awards award evening celebration celebrates celebrating annual year personality england scotland wales football '+
  'athletics tennis swimming tournament championships championship games competition national international '+
  'school pupils schools students explore visit learn about discover history culture heritage sign language '+
  'action education workshops workshop accessibility community events festival exhibition services classes courses').split(' '));

// No arbitrary article lookups. Both the original and the shortened path must be
// composed of public subject terms, in the same order. Never expand redirects.
export function pageRoute(a) {
  const t=a.originalTitle;
  if(typeof t!=='string'||t.length>180||a.sourceMode!=='official-feed'||![sport,action].includes(a.sourceUrl)||
     !publicHeadline(t)||!Number.isFinite(Date.parse(a.publishedAt))||!/^[A-Za-z ]+(?: [0-9]{4})?$/.test(t))return;
  const year=t.match(/ ([0-9]{4})$/)?.[1];
  const plain=year?t.slice(0,-5):t;
  if(textReason(plain)||!plain.toLowerCase().split(' ').every(w=>publicTerms.has(w)))return;
  if(year && (a.sourceUrl!==sport || a.topic!=='sports'||!/\bdeaf sports?\b.*\bawards$/i.test(plain)||
      Math.abs(+year-new Date(a.publishedAt).getUTCFullYear())>1))return;
  const root=a.sourceUrl+(a.sourceUrl===action?'news/':'');
  if(typeof a.id!=='string'||!a.id.startsWith(root))return;
  const suffix=a.id.slice(root.length);
  if(suffix.length>180||!/^[a-z]+(?:-[a-z]+){2,}(?:-\d{4})?\/?$/.test(suffix))return;
  const slug=suffix.replace(/\/$/,'').split('-');
  if(!slug.includes('deaf')||year&&slug.at(-1)!==year)return;
  const words=t.toLowerCase().split(' ');
  let pos=0;
  for(const s of slug){
    pos=words.indexOf(s,pos);
    if(pos++<0)return;
  }
  return {year,root:a.sourceUrl};
}

export function checkedYear(a,ja){
  const year=pageRoute(a)?.year;
  if(!year||typeof ja!=='string'||!ja.includes(year+'年')||/年度|年生|歳|生まれ|受賞者|候補者|選手(?!権)|連絡|電話|[〇一二三四五六七八九十百千]/u.test(ja)||
     /\p{N}/u.test(ja.normalize('NFKC').replace(year,''))||!/賞|アワード/.test(ja)||
     !/スポーツ/.test(ja)||!/(?:祝|称え|たたえ|祭|盛典)/.test(ja)&&/\bcelebrat/i.test(a.originalTitle)||
     /\bpersonality\b/i.test(a.originalTitle)!==/パーソナリティ/.test(ja)||
     /\bevening\b/i.test(a.originalTitle)!==/夕|晩|夜/.test(ja)||/午前|正午|昼間|朝/.test(ja))return;
  return year;
}

// The non-empty envelope is signed. The receiver recomputes the projection
// and drops the receipt. No page content or private classification travels.
export function pageReceipt(a,checkedAt){
  return releaseHash(['publisher-page-1',a.id,a.sourceUrl,a.publishedAt,a.originalTitle,a.topic,checkedAt]);
}

export function currentPage(a,receipt,checkedAt,now){
  const at=Date.parse(checkedAt);
  return !!pageRoute(a)&&Number.isFinite(at)&&at<=now&&now-at<13*3600000&&
    receipt===pageReceipt(a,checkedAt);
}
