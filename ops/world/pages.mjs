import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {pageReceipt,pageRoute} from '../../src/lib/world-page.mjs';
import {retryTime} from '../../src/lib/world-search.mjs';
import {company} from '../../src/lib/world-institutions.mjs';
import {civicPage,pressPublication} from './institution-pages.mjs';

const single=(a,value)=>a.length===1 && a[0]===value;
const spacing=s=>typeof s==='string'?s.replace(/&(?:nbsp|#160|#x[aA]0);/g,' ').replace(/\s+/g,' ').trim().normalize('NFC'):s;
const clean=s=>spacing(s.replace(/<[^>]*>/g,' '));
function socialTitle(a,value){
  const t=spacing(value);
  if(t===a.originalTitle)return true;
  const brand=a.sourceUrl==='https://ukdeafsport.org.uk/'?'UK Deaf Sport':
    a.sourceUrl==='https://deafaction.org/'?'Deaf Action':null;
  return !!brand&&[' - ',' | ',' – ',' &#8211; '].some(sep=>t===a.originalTitle+sep+brand);
}

// Only the publisher templates we can verify. Never follow links found in HTML.
function checkedPage(a,html,now,proof){
  proof.reason='document';
  html=html.replace(/<!--[\s\S]*?-->/g,' ');
  if(!pageRoute(a)||!/<\/html\s*>/i.test(html)||/<base\b|http-equiv\s*=\s*["']?refresh\b/i.test(html))return false;
  const ld=[];
  for(const m of html.matchAll(/<script\b[^>]*?type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
    const data=JSON.parse(m[1]);
    ld.push(...[data].flat().flatMap(x=>x['@graph']??x).filter(x=>/^(?:NewsArticle|Article|BlogPosting|WebPage)$/.test(x?.['@type'])));
  }
  const doc=html.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  if((doc.match(/<head\b/gi)??[]).length!==1||(doc.match(/<body\b/gi)??[]).length!==1)return false;
  const head=doc.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];
  if(!head)return false;
  const tags=[];
  for(const m of head.matchAll(/<(?:meta|link)\s[^>]*>/gi)){
    const attrs=Array.from(m[0].matchAll(/\s([\w-]+)\s*=\s*(["'])(.*?)\2/gs),z=>[z[1].toLowerCase(),z[3]]);
    const tag=Object.fromEntries(attrs);
    if(attrs.length!==Object.keys(tag).length)return false;
    tags.push(tag);
  }
  const meta=k=>tags.filter(x=>x.property===k).map(x=>x.content);
  const canonical=tags.filter(x=>x.rel==='canonical').map(x=>x.href);
  proof.reason='civic';
  if(pageRoute(a).civic){
    const evidence={doc,meta,canonical,ld,now};
    if(a.sourceUrl!==company)return civicPage(a,evidence);
    const publishedAt=pressPublication(a,evidence);
    if(!publishedAt||!civicPage({...a,publishedAt},evidence))return false;
    proof.publishedAt=publishedAt;
    return true;
  }
  const date=v=>typeof v==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Date.parse(v)===Date.parse(a.publishedAt);
  const changed=v=>Date.parse(v)>=Date.parse(a.publishedAt)&&Date.parse(v)<=now;
  const published=meta('article:published_time');
  const t=a.originalTitle;
  proof.reason='canonical';
  if(!single(canonical,a.id)||!single(meta('og:url'),a.id)||!single(meta('og:type'),'article'))return false;
  proof.reason='social-title';
  if(meta('og:title').length!==1||!socialTitle(a,meta('og:title')[0]))return false;
  proof.reason='published';
  if(published.length!==1||!date(published[0])||
     !meta('article:modified_time').every(changed))return false;
  proof.reason='structured';
  const article=ld.filter(x=>x['@type']!=='WebPage');
  if(article.length!==1||spacing(article[0].headline)!==t||!date(article[0].datePublished)||
     article[0]['@id']?.split('#')[0]!==a.id||
     ld.some(x=>(x.datePublished&&!date(x.datePublished))||(x.dateModified&&!changed(x.dateModified))||
       (x.headline&&spacing(x.headline)!==t)||[x.url,x['@id'],x.mainEntityOfPage?.['@id']].some(u=>u&&u.split('#')[0]!==a.id)))return false;
  proof.reason='heading';
  const main=doc.split(/<body\b[^>]*>/i)[1]?.replace(/<(nav|footer|aside)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  if(!main)return false;
  const headings=Array.from(main.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi));
  const primary=headings.filter(m=>m[1]==='1');
  const found=primary.length?primary:headings.filter(m=>clean(m[2])===t);
  if(found.length!==1||clean(found[0][2])!==t||found[0][1]==='2'&&a.sourceUrl!=='https://ukdeafsport.org.uk/')return false;
  proof.reason='body';
  const intro=main.slice(found[0].index+found[0][0].length).split(/<\/(?:article|main)>/i)[0];
  const paragraphs=Array.from(intro.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi),m=>clean(m[1]));
  const full=paragraphs.join(' ');
  const body=paragraphs.filter(s=>s.length>35).slice(0,5).join(' ').toLowerCase();
  if(/\b(?:cancelled|canceled|revoked|withdrawn|correction|postponed|not held|did not|cannot|could not|never|no longer)\b/i.test(full)){
    proof.reason='withdrawn';
    return false;
  }
  // A headline's time-of-day descriptor must be verbatim in the feed,
  // article heading, structured headline and social title (apart from
  // a fixed publisher suffix). The prose must
  // support the event and year and must not give a conflicting time.
  const {year}=pageRoute(a);
  const evening=year&&/\bevening\b/i.test(t);
  if(evening&&/\b(?:morning|afternoon|lunch|breakfast|noon|\d{1,2}(?::\d\d)?\s?am)\b/i.test(full))return false;
  if(year&&(!body.includes(year)||Array.from(body.matchAll(/\b(?:awards? (?:in )?)?((?:19|20)\d{2}) awards?\b/ig),m=>m[1]).some(y=>y!==year)))return false;
  const required=t.toLowerCase().split(' ').filter(s=>s.length>=4&&!['celebration','about','with'].includes(s)&&!(evening&&s==='evening'));
  return required.length>=3 && required.every(s=>
    new RegExp('\\b'+s+'\\b').test(body)||
    (s==='explore'&&a.sourceUrl==='https://deafaction.org/'&&/\bpupils\b.*\bexplor(?:ed|ing)\b/i.test(body))) &&
    (!/\bcelebration\b/i.test(t)||/\bcelebrat\w*/i.test(body));
}

export function agrees(a,html,now){
  try{return !!checkedPage(a,html,now,{});}catch{return false;}
}

export async function confirmPages({requests,checkedAt,wait={}},request=fetch,now=Date.now){
  const result={receipts:{},checks:{},wait:{...wait}};
  const hosts=new Set();
  for(const a of requests.slice(0,3)){
    const host=pageRoute(a)?.root;
    if(!host)continue;
    const hash=pageReceipt(a,checkedAt);
    if(Object.hasOwn(result.checks,hash))continue;
    if(result.wait[host]>now()){result.checks[hash]='cooldown';continue;}
    const current=()=>Date.parse(checkedAt)<=now()&&now()-Date.parse(checkedAt)<13*3600000;
    if(!current()){result.checks[hash]='expired';continue;}
    if(hosts.has(host))await new Promise(resolve=>setTimeout(resolve,1200));
    hosts.add(host);
    result.checks[hash]='unavailable';
    try{
      const res=await request(a.id,{redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.timeout(9000),headers:{'User-Agent':'DeafNaviWorld/1.0 (+https://github.com/deaf-navi/deaf-navi-web)'}});
      if([401,403,429,503].includes(res.status))result.wait[host]=retryTime(res.headers.get('retry-after'),now());
      if(res.status!==200||res.url!==a.id||!/^text\/html(?:;|$)/i.test(res.headers.get('content-type')??'')){
        result.checks[hash]=result.wait[host]>now()?'cooldown':'response';
        await res.body?.cancel();
        continue;
      }
      let size=0;const bytes=[];
      for await(const b of res.body){
        if((size+=b.length)>2100000)throw Error('oversize');
        bytes.push(b);
      }
      const proof={publishedAt:a.publishedAt};
      if(checkedPage(a,new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(bytes)),now(),proof)){
        if(!current()){result.checks[hash]='expired';continue;}
        result.checks[hash]='verified';
        result.receipts[hash]=proof.publishedAt===a.publishedAt?true:
          {publishedAt:proof.publishedAt,page:pageReceipt({...a,...proof},checkedAt)};
      }else result.checks[hash]=proof.reason;
    }catch{/* A missing or ambiguous page cannot authorize a handoff. */}
  }
  return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  process.stdout.write(JSON.stringify(await confirmPages(JSON.parse(readFileSync(0,'utf8')))));
