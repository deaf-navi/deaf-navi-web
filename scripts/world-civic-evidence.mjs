import {createHash} from 'node:crypto';

// Fixed bulletin endpoints. Neither an input URL nor any search term is fetched.
const seoul='https://mediahub.seoul.go.kr/news/rss/';
const belford='https://prefeituradebelfordroxo.rj.gov.br/feed/';
const rafael='https://www.sanrafael.gov.ar/feed/';
const justice='https://www.moj.go.kr/bbs/moj/182/613528/artclView.do';
const lagos='https://punchng.com/lagos-cuts-imports-with-local-braille-sign-language-materials/';
const days=86400000;
const access='アクセシビリティ・情報保障';
const sha=text=>createHash('sha256').update(text).digest('hex');
export const isEvidencePage=url=>url===justice||url===lagos;
export const isCivicFeed=url=>[seoul,belford,rafael].includes(url);

// Each side of the comparison must consume an entire headline. Preserve
// registration vs commencement, place, beneficiaries and explicit quantities.
const services=[
  [seoul,'Seoul Metropolitan Government','sign language classes','citizens',[
    ['opens registration for',/^서울시,? (?:시민 대상 |시민을 위한 )수어교실 수강생 모집$/u,
      /^Seoul opens registration for sign language classes for citizens$/u],
    ['launches',/^서울시,? 시민 대상 수어교실 개강$/u,
      /^Seoul launches sign language classes for citizens$/u],
  ]],
  [seoul,'Seoul Metropolitan Government','sign language interpretation','deaf citizens',[
    ['expands',/^서울시,? 농인 대상 수어 ?통역 서비스 확대$/u,
      /^Seoul expands sign language interpreting services for deaf citizens$/u],
    ['launches',/^서울시,? 농인 대상 수어 ?통역 서비스 시작$/u,
      /^Seoul launches sign language interpreting services for deaf citizens$/u],
  ]],
  [belford,'Belford Roxo municipality','Brazilian Sign Language course','',[
    ['opens registration for',/^(?:Prefeitura de )?Belford Roxo abre inscrições para (?:o )?curso de Libras$/u,
      /^Belford Roxo opens registration for a Brazilian Sign Language course$/u,
      /^Belford Roxo abre inscripciones para (?:el )?curso de lengua de señas brasileña$/u],
    ['launches',/^(?:Prefeitura de )?Belford Roxo inicia (?:o )?curso de Libras$/u,
      /^Belford Roxo launches a Brazilian Sign Language course$/u],
  ]],
  [rafael,'San Rafael municipal inspectors','T-shirts with Braille and sign language','',[
    ['use',/^(?:sembrando inclusión: )?inspectores municipales (?:ya )?utilizan (?:sus )?remeras con braille y lengua de señas en las calles de san rafael$/iu,
      /^inspectores municipales de san rafael (?:ya )?utilizan remeras con braille y lengua de señas$/iu,
      /^San Rafael municipal inspectors (?:now )?wear T-shirts with Braille and sign language$/u,
      /^Fiscais municipais de San Rafael usam camisetas com braille e língua de sinais$/u],
  ]],
  [rafael,'San Rafael parking inspectors','sign language communication training','',[
    ['completed',/^(?:más inclusión: )?inspectores de estacionamiento controlado de san rafael (?:ya )?están capacitados para comunicarse en lengua de señas$/iu,
      /^San Rafael parking inspectors completed sign language communication training$/u],
  ]],
];

export function civicUnit(title,feed){
  if(typeof title!=='string'||title.length>200||title!==title.trim()||/[\p{C}]/u.test(title))return;
  for(const [url,actor,service,audience,actions] of services){
    if(feed && url!==feed)continue;
    for(const [action,...patterns] of actions){
      if(patterns.some(p=>p.test(title)))return {feed:url,actor,service,audience,action};
    }
  }
  // The city may be implicit only on the city's own feed.
  if(!feed||feed===belford){
    const local=feed===belford && /^Curso de Libras forma ([1-9]\d{1,2}) profissionais da Rede Municipal de (?:Ensino|Educação)$/u.exec(title);
    const report=/^Belford Roxo: curso de Libras forma ([1-9]\d{1,2}) profissionais da rede municipal de ensino$/iu.exec(title) ||
      /^Belford Roxo: ([1-9]\d{1,2}) municipal education staff completed a Brazilian Sign Language course$/u.exec(title);
    const number=(local||report)?.[1];
    if(number)return {feed:belford,actor:'Belford Roxo municipal education staff',action:'completed',
      service:'Brazilian Sign Language course',audience:'',count:Number(number)};
  }
}

// Explicit source / route pairs for previously verified notices. Rotating
// Google links are transport only. A new URL still needs fresh corroboration.
const reviewed=[
  {feed:justice,source:'https://www.mp-news.com',topic:'権利・制度',
    modes:['regional-fresh','regional-multilingual'],stamp:'2026-12-23T01:26:03.000Z',
    headline:'법무부, 시각·청각장애 수용자용 점자 책자·수어 영상 배포',
    digest:'34daa88922d709cf9137ca37a6b6af4ec469b0fe03cc348e00714b36cb2edddc',
    actor:'South Korean Ministry of Justice',action:'distributed',service:'Braille booklets and sign language videos',
    audience:'correctional facilities'},
  {feed:lagos,source:'https://punchng.com',topic:access,
    modes:['major-media-fresh','major-media'],stamp:'2026-12-28T23:08:37.000Z',
    headline:'Lagos cuts imports with local Braille, sign language materials',
    digest:'eb2093f94b87999eae18b8ec0ad36b4c897c9b948650025614a0e55fac44b6c4',
    actor:'Lagos State Government',action:'began local production of',
    service:'Braille and sign language teaching materials',audience:''},
];
function unit({feed,actor,action,service,audience}){
  return {feed,actor,action,service,audience};
}

export function civicClaim(item,now,registered){
  const {world:w,topic,original_title:title,original_summary:summary}=item;
  if(!w||typeof w.mode!=='string'||!Number.isFinite(now)||typeof title!=='string'||title!==summary||
     ![access,'教育','権利・制度','文化・社会','一般'].includes(topic)||
     typeof w.url!=='string'||!/^https:\/\/news\.google\.com\/(?:rss\/)?articles\/[A-Za-z0-9_-]{12,800}(?:\?oc=5)?$/.test(w.url))return;
  const time=Date.parse(w.publishedAt);
  if(!(time<=now)||new Date(time).toISOString()!==w.publishedAt)return;
  const pin=reviewed.find(r=>r.source===w.sourceUrl&&r.topic===topic&&r.modes.includes(w.mode)&&
    r.stamp===w.publishedAt&&r.headline===title);
  if(pin && now-time<=45*days)return {...unit(pin),time};
  if(!['regional-fresh','regional-multilingual','major-media','major-media-fresh'].includes(w.mode)||
     now-time>7*days||typeof w.sourceUrl!=='string'||!/^https:\/\/[a-z0-9.-]+\/?$/.test(w.sourceUrl))return;
  const p=civicUnit(title);
  if(!p)return;
  const origin=new URL(p.feed).origin;
  if(!registered && w.sourceUrl!==origin && w.sourceUrl!==origin+'/')return;
  return {...p,time};
}

function section(html,justice){
 const clean=html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,'');
 const body=justice ? clean.split('<div class="artclView">') :
    clean.split('<div class="post-content" style="margin-top: 1.5em;">');
 if(body.length!==2||!body[1].includes('</div>'))return;
 const text=body[1].split('</div>')[0].replace(/<[^>]*>|&nbsp;/g,' ').replace(/\s+/g,' ').trim();
 return {head:body[0],text};
}

// Pin the reviewed visible release or article lead. Ads, page chrome,
// search snippets and unrelated headlines must not establish a match.
export function evidenceRows(html,feed,now){
  const r=reviewed.find(row=>row.feed===feed);
  if(!r)return [];
  const time=Date.parse(r.stamp);
  if(time>now||now-time>45*days)return [];
  const page=section(html,feed===justice);
  if(!page||sha(page.text)!==r.digest)return [];
  if(feed===justice){
    if(!page.head.includes('교정시설, 점자와 수어로 장애의 벽을 넘다')||
       !page.head.includes('2026.12.23')||!page.text.includes('전국 교정시설에 배포하였습니다.'))return [];
  }else{
    const dates=[...page.head.matchAll(/(?:article:published_time["']\s+content=["']|["']datePublished["']\s*:\s*["'])([0-9:.TZ+-]{16,32})["']/gi)];
    if(!dates.length||dates.some(m=>Date.parse(m[1])!==Date.parse('2026-12-28T23:00:04Z'))||
       !page.head.includes(r.headline)||!page.text.includes('reducing dependence on imported instructional resources'))return [];
  }
  return [{...unit(r),time,link:feed,digest:r.digest}];
}
