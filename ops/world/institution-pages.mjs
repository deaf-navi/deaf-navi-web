import {city,state,company,federation,spanishDay,madridDay,pressInstant,resolvedPress} from '../../src/lib/world-institutions.mjs';
import {sourceFacts} from '../../src/lib/world-fact-review.mjs';
import {fold} from '../../src/lib/world-events.mjs';

const only=(arr,value)=>arr.length===1&&arr[0]===value;
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const parts=(stamp,zone)=>Object.fromEntries(new Intl.DateTimeFormat('en-GB',{
  timeZone:zone,day:'numeric',month:'numeric',year:'numeric'
}).formatToParts(new Date(stamp)).map(({type,value})=>[type,+value]));

// Use only initial publication fields. An unlabelled time, an event,
// an update or a date on an unrelated page is never a substitute.
export function pressPublication(a,{meta,ld,now}){
  if(a.sourceUrl!==company)return;
  const times=meta('article:published_time'),articles=ld.filter(x=>x['@type']!=='WebPage');
  if(times.length>1||articles.length>1)return;
  const article=articles[0];
  if(article){
    const links=[article.url,article['@id'],article.mainEntityOfPage?.['@id']].filter(Boolean);
    if(!['NewsArticle','Article'].includes(article['@type'])||article.headline!==a.originalTitle||!links.length||links.some(u=>u.split('#')[0]!==a.id))return;
    if('datePublished' in article)times.push(article.datePublished);
  }
  const stamp=pressInstant(times[0]);
  if(!stamp||!times.every(s=>pressInstant(s)===stamp)||Date.parse(stamp)>now)return;
  if(a.publishedAt.length===10?resolvedPress(a,stamp,now):a.publishedAt===stamp)return stamp;
}

// No body data is stored. The publisher controls a single canonical, heading
// and publication date. Require primary prose supporting this specific action.
export function civicPage(a,{doc,meta,canonical,ld,now}){
  const source=sourceFacts(a);
  if(!source||!doc.includes('</body>'))return false;
  const t=a.originalTitle,stamp=a.publishedAt,root=a.sourceUrl;
  const sameTime=v=>typeof v==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Date.parse(v)===Date.parse(stamp);
  const main=doc.split(/<body\b[^>]*>/i)[1]?.replace(/<(nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  if(!main||!(only(canonical,a.id)||root===company&&only(canonical,a.id.slice(company.length-1))))return false;
  const headings=[...main.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
    .filter(m=>!(root===company&&text(m[1])==='Endesa'));
  if(headings.length!==1||text(headings[0][1])!==t)return false;
  const intro=main.slice(headings[0].index+headings[0][0].length).split(/<\/(?:article|main)>/i)[0];
  const paragraphs=[...intro.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(m=>fold(text(m[1]))).filter(p=>p.length>35);
  const first=paragraphs.slice(0,3).join(' ');
  if(!first||paragraphs.some(p=>/\b(?:cancel\w*|revog\w*|suspend\w*|retific\w*|desmiente|correction|postponed|withdrawn|adiad\w*|en breve|nao esta|no esta|not yet|ainda nao|pasara a)\b/.test(p)))return false;
  if(meta('article:published_time').length>1||!meta('article:published_time').every(sameTime)||!meta('article:modified_time').every(v=>Date.parse(v)>=Date.parse(stamp)&&Date.parse(v)<=now))return false;
  if(ld.some(x=>x.headline&&x.headline!==t||x.datePublished&&!sameTime(x.datePublished)||
    x.dateModified&&!(Date.parse(x.dateModified)>=Date.parse(stamp)&&Date.parse(x.dateModified)<=now)||
    [x.url,x['@id'],typeof x.mainEntityOfPage==='string'?x.mainEntityOfPage:x.mainEntityOfPage?.['@id']]
      .some(v=>v&&v.split('#')[0]!==a.id)))return false;
  if(root===city){
    const {day,month,year}=parts(stamp,'America/Argentina/Mendoza');
    const name='Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic'.split(' ')[month-1];
    if(!only([...main.matchAll(/<span class="published">([^<>]+)<\/span>/g)].map(m=>m[1]),name+' '+day+', '+year)||
       !meta('og:url').every(v=>v===a.id)||!meta('og:title').every(v=>v===t))return false;
    if(source.action==='wear')return /\binspectores municipales\b/.test(first)&&
      ['san rafael','remeras','braille','lengua de senas'].every(w=>first.includes(w))&&
      /comenzaron a (?:utilizar|vestir)|ya (?:usan|utilizan)/.test(first);
  }else{
    if(!only(meta('og:url'),a.id)||!only(meta('og:title').map(v=>v?.trim()),
      root===federation?t+' - World Federation of the Deaf':t))return false;
    if(root===company){
      const day=madridDay(stamp);
      if(!only(meta('og:type'),'news')||
         !only([...main.matchAll(/<div class="date">\s*([^<>]+?)\s*<\/div>/g)].map(m=>m[1]),spanishDay(day)))return false;
      if(source.action==='introduce')return paragraphs.slice(0,3).some(p=>/\be distribucion\b/.test(p)&&
        ['ha incorporado','lengua de signos','canales','atencion','personas sordas'].every(w=>p.includes(w)));
    }
    if(root!==company){
      const article=ld.filter(x=>x['@type']!=='WebPage');
      if(!only(meta('og:type'),'article')||article.length!==1||!sameTime(article[0].datePublished)||
         article[0].headline!==t||(article[0].mainEntityOfPage?.['@id']??article[0].url)!==a.id)return false;
    }
    if(root===state){
      if(meta('article:published_time').length!==1)return false;
      if(source.action==='extend')return /\bcentral\b.*\bde libras\b.*\b853 municipios mineiros\b/.test(paragraphs[0])&&
        paragraphs.some(p=>/\btodos\b/.test(p)&&/\bdisponivel\b/.test(p))&&
        !paragraphs.some(p=>/\b(?:vai chegar|chegara|apenas|parcialmente|sera disponibilizado)\b/.test(p));
    }
  }
  return source.action==='start'&&paragraphs.slice(0,3).some(p=>p.includes(fold(t))&&
    !/\b(?:no|not|nao|might|podria|pretende|planeja|deve)\b/.test(p));
}
