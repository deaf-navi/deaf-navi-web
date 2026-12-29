import {civicUnit,isCivicFeed,isEvidencePage,evidenceRows} from './world-civic-evidence.mjs';
// Live confirmation for new institutional announcements. Only the fixed publisher
// endpoint is requested. No search terms, tokens, article URLs or input text.
const feeds = [
  ['https://bda.org.uk/feed/', 'British Deaf Association', 'BDA'],
  ['https://nad.org/feed/', 'National Association of the Deaf'],
  ['https://rnid.org.uk/feed/', 'RNID'],
  ['https://deafaction.org/feed/', 'Deaf Action'],
  ['https://www.deaf.org.nz/feed/', 'Deaf Aotearoa'],
  ['https://deafblind.org.uk/feed/', 'Deafblind UK'],
  ['https://www.deafblindinternational.org/feed/', 'Deafblind International'],
];
const audiences = [
  ['teachers','for teachers','for educators'], ['students','for students'],
  ['schools','for schools'], ['deaf students','for deaf students'],
  ['deaf visitors','for deaf visitors'], ['staff','for staff'],
  ['museum staff','for museum staff'], ['public sector staff','for public sector staff'],
  ['employers','for employers'], ['volunteers','for volunteers'],
  ['businesses','for businesses'], ['libraries','for libraries'],
];
const programmes = [
  ['sign language training','sign language training','sign-language training'],
  ['sign language classes','sign language classes','sign-language classes'],
  ['British Sign Language courses','British Sign Language courses','BSL courses'],
  ['British Sign Language training','BSL training','British Sign Language training'],
  ['American Sign Language classes','ASL classes','American Sign Language classes'],
  ['New Zealand Sign Language courses','NZSL courses','New Zealand Sign Language courses'],
  ['deaf awareness training','deaf awareness training','Deaf Awareness training'],
  ['sign language workshops','sign language workshops','sign-language workshops'],
  ['captioned tours','captioned tours'], ['sign language tours','sign language tours'],
  ['live captioning services','live captioning services','live captioning'],
  ['sign language interpreting services','sign language interpreting services','sign language interpretation services'],
  ['community grants programme','community grants programme','community grant programme'],
  ['sign language resources','sign language resources'],
];
const actions = [
  ['launches','launches','starts'], ['announces','announces'],
  ['expands','expands'], ['offers','offers'],
  ['pilots','pilots','trials'], ['calls for','calls for'],
  ['plans to launch','plans to launch'],
  ['will launch','will launch'], ['will offer','will offer'],
  ['opens registration for','opens registration for','opens enrolment for'],
  ['opens applications for','opens applications for'],
];
function read(words,rest,offset=1) {
  for (const row of words) for(const phrase of row.slice(offset)) {
    if(rest===phrase || rest.startsWith(phrase+' ')) return [row,rest.slice(phrase.length+1)];
  }
  return [];
}
// The translated report and the source need not have identical wording. Each
// complete variation has to encode the same public roles as the announcement.
const equivalents = [
  ['proposera','will offer','des cours de langue des signes','sign language classes','aux enseignants','teachers'],
  ['offre','offers','des ateliers de langue des signes','sign language workshops','aux enseignants','teachers'],
  ['oferece','offers','oficinas de língua de sinais','sign language workshops','para professores','teachers'],
  ['ofrecerá','will offer','clases de lengua de signos','sign language classes','para docentes','teachers'],
  ['ofrece','offers','talleres de lengua de señas','sign language workshops','para estudiantes','students'],
  ['offrirà','will offer','corsi di lingua dei segni','sign language classes','per docenti','teachers'],
  ['bietet','offers','Gebärdensprachkurse','sign language classes','für Lehrkräfte','teachers'],
  ['تقدم','offers','دورة في لغة الإشارة','sign language training','للمعلمين','teachers'],
  ['öğretmenler için işaret dili eğitimi','offers','sunuyor','sign language training',null,'teachers'],
  ['교사 대상 수어 교육','offers','제공','sign language training',null,'teachers'],
  ['將提供','will offer','手語課程','sign language classes'],
];
export function mentionsAssociation(title){
  return typeof title==='string'&&!!read(feeds,title)[0];
}
function parse(title){
  if(typeof title!=='string'||title.length>200||title.trim()!==title)return;
  const [org,rest]=read(feeds,title);
  if(!org || !rest)return;
  for(const [verb,action,object,service,suffix,audience] of equivalents){
    const unit=verb+(verb==='將提供'?'':' ')+object;
    if(rest===unit||suffix&&rest===unit+' '+suffix)
      return {feed:org[0],actor:org[1],action,service,audience:suffix&&rest===unit?'':audience??''};
  }
  const [action,object]=read(actions,rest);
  if(!action||!object)return;
  const [service,tail]=read(programmes,object);
  if(!service)return;
  const [audience,unknown]=read(audiences,tail);
  if(tail&&(!audience||unknown))return;
  if(action[0]==='opens registration for'&&!/classes|training|workshops|tours|courses/.test(service[0]))return;
  if(action[0]==='opens applications for'&&service[0]!=='community grants programme')return;
  return {feed:org[0],actor:org[1],action:action[0],service:service[0],audience:audience?.[0]??''};
}
const day=86400000;
export function officialClaim(item,now) {
  const w=item.world;
  if(!w||item.original_title!==item.original_summary||
    !['アクセシビリティ・情報保障','教育','一般','文化・社会','権利・制度'].includes(item.topic))return;
  const time=Date.parse(w.publishedAt);
  if(!Number.isFinite(time)||time>now||now-time>7*day||new Date(time).toISOString()!==w.publishedAt)return;
  if(w.mode!=='official-feed'&&!/^https:\/\/news\.google\.com\/(?:rss\/)?articles\/[A-Za-z0-9_-]{12,800}(?:\?oc=5)?$/.test(w.url))return;
  const p=parse(item.original_title);
  if(!p)return;
  if(w.mode==='official-feed' && new URL(p.feed).hostname.replace(/^www\./,'')!==new URL(w.sourceUrl).hostname.replace(/^www\./,''))return;
  return {...p,time};
}
// A deliberately small RSS subset. Accept no XML declarations of external
// entities, nested markup or duplicate fields. Do not follow any item links.
function field(xml,name){
  const entries=[...xml.matchAll(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>','g'))];
  if(entries.length!==1)return '';
  const value=entries[0][1].trim().replace(/^<!\[CDATA\[([^<>]*)\]\]>$/u,'$1');
  return /[<>\p{C}]/u.test(value)?'':value;
}
function records(xml,feed,now) {
  if(!/<rss\b/i.test(xml)||!/<\/rss>\s*$/i.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml))return [];
  const rows=[];
  const clean=xml.replace(/<!--[\s\S]*?-->/g,'').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g,
    s=>/[<>]/.test(s.slice(9,-3))?'#':s);
  for(const [,entry] of clean.matchAll(/<item>([\s\S]*?)<\/item>/g)){
    const link=field(entry,'link'),date=field(entry,'pubDate');
    const title=field(entry,'title');
    const p=isCivicFeed(feed)?civicUnit(title,feed):parse(title);
    if(!p||p.feed!==feed||!date||!link||link.length>800)continue;
    let url;
    try{url=new URL(link);}catch{continue;}
    if(url.origin!==new URL(feed).origin||url.username||url.password||url.pathname==='/'||url.hash)continue;
    const time=Date.parse(date);
    if(!Number.isFinite(time)||time>now||now-time>10*day||!/(?:GMT|UTC|[+-]\d{4})$/.test(date))continue;
    const m=/^\/(\d{4})\/(\d\d)\/(\d\d)\//.exec(url.pathname);
    if(m && !(Math.abs(Date.parse(m.slice(1).join('-'))-Date.parse(new Date(time).toISOString().slice(0,10)))<=day))continue;
    rows.push({...p,time,link});
  }
  return rows;
}
async function readFeed(feed,request,now){
  const page=isEvidencePage(feed);
  const mime=page?/^text\/html(?:;|$)/i:/^(?:application\/(?:rss\+)?xml|text\/xml)(?:;|$)/i;
  const res=await request(feed,{redirect:'error',signal:AbortSignal.timeout(4500),
    headers:{'User-Agent':'DeafNavi-World/1.0','Accept':page?'text/html':'application/rss+xml, application/xml, text/xml'}});
  if(res.status!==200||res.redirected||(res.url&&res.url!==feed)||!res.body||
     !mime.test(res.headers.get('content-type')??'')){
    await res.body?.cancel();return [];
  }
  const parts=[];let size=0;
  for await(const chunk of res.body){
    size+=chunk.length;if(size>1048576)return [];
    parts.push(chunk);
  }
  const body=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts));
  return page?evidenceRows(body,feed,now):records(body,feed,now);
}
export function createOfficialCheck(request=fetch){
  const cache=new Map();
  async function prepare(claims,now) {
    await Promise.all([...new Set(claims.map(p=>p.feed))].filter(s=>feeds.some(row=>row[0]===s)||isCivicFeed(s)||isEvidencePage(s)).map(async feed=>{
      let entry=cache.get(feed);
      if(!entry||entry.expires<=now){
        entry={expires:now+10*60000,rows:[]};
        cache.set(feed,entry);
        entry.ready=readFeed(feed,request,now).then(rows=>{entry.rows=rows;}).catch(()=>{entry.rows=[];});
      }
      await entry.ready;
    }));
  }
  function verify(item,p,now){
    const entry=cache.get(p.feed);
    if(!entry||entry.expires<=now)return;
    const related=entry.rows.filter(r=>r.actor===p.actor&&r.service===p.service&&r.audience===p.audience&&
      (item.world.mode==='official-feed' ? r.time===p.time&&r.link===item.world.url :
        p.time>=r.time&&p.time-r.time<=3*day));
    if(related.length!==1||related[0].action!==p.action||related[0].count!==p.count)return;
    const {actor,action,service,audience}=related[0];
    return {facts:'actor = '+actor+'. action = '+action+'. service = '+service+(audience?'. audience = '+audience:'')+
        (p.count?'. participants = '+p.count:''),
      evidence:[related[0].time,related[0].link,related[0].digest??null]};
  }
  return {prepare,verify};
}
