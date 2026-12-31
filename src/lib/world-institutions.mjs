import {journalByUrl} from './world-journals.mjs';
// The collector requests only fixed public lists. No title, URL
// from a story, queue value or search expression is used in the request.
const posts='wp-json/wp/v2/posts?per_page=';
const fields='&_fields=id,date_gmt,modified_gmt,link,title';
export const city='https://www.sanrafael.gov.ar/';
export const state='https://www.agenciaminas.mg.gov.br/';
export const company='https://www.endesa.com/';
export const federation='https://wfdeaf.org/';
const press='es/prensa/sala-de-prensa';
export const institutionFeeds=[
  {root:city,name:'Municipalidad de San Rafael',region:'americas',url:city+posts+30+fields,format:'posts'},
  {root:state,name:'Agência Minas',region:'americas',url:state+'rss',format:'rss'},
  {root:company,name:'Endesa',region:'europe_cis',url:company+press,format:'press'},
  {root:federation,name:'World Federation of the Deaf',region:'unknown',url:federation+posts+12+fields,format:'posts'},
];
export const institution=a=>a.sourceMode==='official-feed'&&institutionFeeds.find(f=>f.root===a.sourceUrl);
const dayOnly=/^\d{4}-\d\d-\d\d$/;
export function withinWeek(a,now) {
  const time=Date.parse(a.publishedAt);
  // Days on the Spanish newsroom are Madrid calendar days. Test the
  // earliest possible instant, never upgrade a day to a publishable time.
  if(dayOnly.test(a.publishedAt))return time+86400000<=now&&now-time+7200000<=604800000;
  return time<=now&&now-time<=604800000;
}

const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function item(link,title,date){
  return '<item><link>'+escape(link)+'</link><title>'+escape(title)+'</title><pubDate>'+date+'</pubDate></item>';
}
function time(s){
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(s)||
    new Date(s+'Z').toISOString()!==s+'.000Z')throw Error('Invalid GMT');
  return s+'Z';
}
function fromPosts(s,feed,metadata){
  const rows=JSON.parse(s);
  const paired=journalByUrl.get(feed.url)?.format==='posts';
  if(!Array.isArray(rows)||!rows.length||rows.length>(paired?100:30))throw Error('Post list');
  const ids=new Set();
  const items=rows.flatMap(({id,link,title,date_gmt,modified_gmt})=>{
    // Some desks syndicate selected posts. Never follow or certify a
    // foreign URL. Reject malformed IDs and duplicate IDs for the whole list.
    if(!Number.isSafeInteger(id)||id<=0||ids.has(id))throw Error('Invalid post ID');
    ids.add(id);
    if(paired&&typeof link==='string'&&new URL(link).origin+'/'!==feed.root){
      if(metadata)metadata.foreign=(metadata.foreign??0)+1;
      return [];
    }
    if(typeof title?.rendered!=='string'||!title.rendered.trim()||
       !link?.startsWith(feed.root)||new URL(link).href!==link||new URL(link).origin+'/'!==feed.root)
      throw Error('Invalid public post');
    // Scheduled posts can be edited before publication. Only the paired
    // journals require the identical publication instant on the RSS side.
    const changed=time(modified_gmt),published=time(date_gmt);
    if(changed<published&&!paired)return [];
    if(paired&&metadata){
      if(changed<published)metadata.editedBeforePublication=(metadata.editedBeforePublication??0)+1;
      if(!metadata.latestEdit||changed>metadata.latestEdit)metadata.latestEdit=changed;
    }
    return item(link,title.rendered,date_gmt+'Z');
  });
  if(!items.length)throw Error('Inconsistent post dates');
  return items;
}
const months='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
export function spanishDay(day){
  if(!dayOnly.test(day)||new Date(day).toISOString().slice(0,10)!==day)throw Error('Invalid day');
  const [y,m,d]=day.split('-');
  return +d+' '+months[+m-1]+' '+y;
}
function fromPress(html){
  if(!/<\/html>\s*$/i.test(html)||/<base\b|http-equiv\s*=\s*["']?refresh\b/i.test(html))throw Error('Invalid list');
  const cards=html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ')
    .split(/<div class="NewsModuleItem [^>]+>/).slice(1);
  if(!cards.length||cards.length>64)throw Error('Missing press cards');
  return cards.map(card=>{
    const m=/<h3 class="title">\s*<a class="link" href="(\/es\/prensa\/sala-de-prensa\/noticias\/[a-z0-9/-]+)">\s*([^<>]+?)\s*<\/a>\s*<\/h3>\s*<time class="time" datetime="([^"]+)">\s*([^<>]+?)\s*<\/time>/.exec(card);
    if(!m||!validPressTime(m[3])||m[4].replace(/^0/,'')!==spanishDay(m[3].slice(0,10)))throw Error('Incomplete press card');
    return item(company+m[1].slice(1),m[2].trim(),m[3]);
  });
}

export function validPressTime(s){
  if(dayOnly.test(s))return Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+0[12]:00$/.test(s)||!Number.isFinite(Date.parse(s)))return false;
  const local=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',dateStyle:'short',timeStyle:'medium'}).format(new Date(s));
  return local.replace(' ','T')===s.slice(0,19);
}

// A calendar day can only be resolved after checking the publisher page.
// An explicitly UTC instant may fall on the previous UTC calendar date.
export function madridDay(iso){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',dateStyle:'short'}).format(new Date(iso));
}
export function pressInstant(s){
  if(typeof s!=='string')return;
  if(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s)){
    if(Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===(s.length===20?s.slice(0,-1)+'.000Z':s))return new Date(s).toISOString();
  }else if(!dayOnly.test(s)&&validPressTime(s))return new Date(s).toISOString();
}
// A newsroom date can be investigated on the date itself. The exact
// instant still has to pass the rolling seven-day window before release.
export function reviewableDay(a,now){
  return a.sourceUrl===company&&!!institution(a)&&dayOnly.test(a.publishedAt)&&validPressTime(a.publishedAt)&&
    a.publishedAt<=madridDay(now)&&a.publishedAt>=madridDay(now-604800000);
}

export function resolvedPress(a,stamp,now){
  return a.sourceUrl===company&&!!institution(a)&&dayOnly.test(a.publishedAt)&&
    typeof stamp==='string'&&pressInstant(stamp)===stamp&&madridDay(stamp)===a.publishedAt&&
    withinWeek({...a,publishedAt:stamp},now);
}

// Bound decoded bytes (including compressed input). A broken API or a
// consent/error page must show up as a feed failure, not a healthy empty feed.
export async function institutionList(res,feed,metadata){
  const mime=res.headers.get('content-type')?.split(';')[0]?.toLowerCase();
  if(!({rss:['application/rss+xml','application/xml','text/xml'],posts:['application/json'],press:['text/html']})[feed.format].includes(mime))
    throw Error('Media type');
  const parts=[];
  let size=0;
  for await(const bytes of res.body){
    if((size+=bytes.length)>2500000)throw Error('Oversize');
    parts.push(bytes);
  }
  const s=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));
  if(feed.format==='rss'){
    if(/<!DOCTYPE|<!ENTITY/i.test(s)||!/<item\b/i.test(s))throw Error('Missing state posts');
    return s;
  }
  const rows=feed.format==='posts'?fromPosts(s,feed,metadata):fromPress(s);
  return '<rss><channel>'+rows.join('')+'</channel></rss>';
}
