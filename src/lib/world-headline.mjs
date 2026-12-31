// Presentation tokens never become a replacement title or change a story key.
// A date is metadata only on the reviewed daily desk, and only if it agrees
// with the precise publication time. No embedded number is exempted.
const segment=/｜| [—–] /u;
const daily=a=>a.sourceMode==='major-media-fresh'&&/^https:\/\/news\.pts\.org\.tw\/?$/u.test(a.sourceUrl);
const community=/手語|手语|手話|聽障|听障|聾人|字幕|ろう者|聴覚障害/u;

export function headlineShape(a){
  const title=a.originalTitle;
  const stamp=title.match(/^(20\d{6}) (?=[^\d\s])/u)?.[1];
  if(!stamp&&!segment.test(title))return null;
  if(title.length>180||/[\p{C}<>@/\\]|[‘“「」”"『』]/u.test(title))return {reason:'format'};
  if(stamp){
    const time=Date.parse(a.publishedAt);
    if(!daily(a)||!Number.isFinite(time)||new Date(time).toISOString()!==a.publishedAt||
       stamp!==a.publishedAt.slice(0,10).replaceAll('-',''))return {reason:'date'};
  }
  const parts=(stamp?title.slice(9):title).split(segment).map(x=>x.trim());
  // The news programme may be signed even when the reported story is unrelated.
  if(daily(a)&&parts.length>1&&community.test(parts[0])&&!parts.slice(1).some(s=>community.test(s)))
    return {reason:'programme',stamp};
  if(parts.length>3||parts.some(s=>s.length<4||/[\p{N}|｜—–]/u.test(s)))return {reason:'format'};
  return {stamp,parts,plain:parts.join(' ')};
}

export function targetParts(shape,ja){
  if(!shape?.parts||!ja||ja.length>180||ja.trim()!==ja||ja!==ja.normalize('NFC')||
     /[\p{C}<>@/\\]/u.test(ja))return null;
  if(shape.stamp&&!ja.startsWith(shape.stamp+' '))return null;
  const parts=(shape.stamp?ja.slice(9):ja).split(segment).map(x=>x.trim());
  if(parts.length!==shape.parts.length||parts.some(s=>s.length<4||/[\p{N}|｜—–]/u.test(s)))return null;
  return parts;
}
