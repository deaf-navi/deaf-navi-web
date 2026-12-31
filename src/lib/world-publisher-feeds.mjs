// Fixed, same-origin publisher RSS. A search result quoting these publishers
// gains no authority. Paths are checked again on the receiving end.
export const publisherFeeds = [
  ['ukdeafsport.org.uk', 'UK Deaf Sport', 'europe_cis', ''],
  ['www.signature.org.uk', 'Signature', 'europe_cis', 'news/'],
  ['deafway.org.uk', 'Deafway', 'europe_cis', ''],
  ['www.fesord.org', 'FESORD CV', 'europe_cis', ''],
  ['feneis.org.br', 'FENEIS', 'americas', ''],
  ['www.agenciasp.sp.gov.br', 'Agência SP', 'americas', 'social/', 'tag/libras/'],
  ['limpingchicken.com', 'The Limping Chicken', 'europe_cis', 'dated'],
].map(([host,name,region,path,channel=''])=>({
  url:'https://'+host+'/'+channel+'feed/',name,region,path
}));

// Track each category independently even where the general feed overlaps.
export const specialistFeeds=[
  ['ukdeafsport.org.uk/category/deaflympics-news','UK Deaf Sport · Deaflympics','europe_cis'],
  ['ukdeafsport.org.uk/category/deaflympicsgb','UK Deaf Sport · DeaflympicsGB','europe_cis'],
  ['www.signature.org.uk/category/news','Signature · BSL news','europe_cis'],
  ['feneis.org.br/category/noticias','FENEIS · Notícias','americas'],
].map(([path,name,region])=>({url:'https://'+path+'/feed/',name,region}));

// Keep new channels at the end of the persisted source-index list.
export const bulletinFeeds=[
  {url:'https://agencia.ac.gov.br/tag/libras/feed/',name:'Agência de Notícias do Acre · Libras',
    region:'americas',path:'',weekly:true}
];

export function publisherFeed(a){
  return a.sourceMode==='official-feed' && [...publisherFeeds,...bulletinFeeds].find(f=>new URL(f.url).origin+'/'===a.sourceUrl);
}

export function publisherLink(a,feed){
  const title=a.originalTitle.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
  if(/[^a-z0-9\p{P}\p{Zs}]/u.test(title))return false;
  const slug=title.replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const prefix=feed.path==='dated'?a.publishedAt.slice(0,10).replaceAll('-','/')+'/':feed.path;
  return slug.length>=12 && [slug,slug+'/'].some(s=>a.id===a.sourceUrl+prefix+s);
}

// A DEAF tag by itself is ambiguous (Deaf Smith County, metaphors, etc.).
// Require evidence in the headline, never a publisher name or RSS description.
export function explicitCommunity(t){
  if (/\b(?:tone[- ]deaf|deaf ears?|deaf smith|o[ií]dos sordos|ouvidos surdos|peso|esterlinas?|d[oó]lares?|quil[oô]s?|kg)\b/iu.test(t))return false;
  return /\b(?:deaf|sord[oa]s?|surd[oa]s?|lengua de (?:señas|signos)|língua (?:brasileira )?de sinais|comunidade surda|comunidad sorda|central de libras)\b/iu.test(t)
    || (/\bLibras\b/u.test(t)&&/\b(?:curso[s]?|intérpretes?|inclusão|acessibilidade|sinais|tradução|aulas?|atendimento|capacitação|oficinas?|formação|educação|escolas?|língua|acessível)\b/iu.test(t));
}

const regional={
  KR:'(수어 OR 농인 OR 농아인 OR 청각장애) (교육 OR 통역 OR 자막 OR 대회 OR 서비스)',
  TW:'(手語 OR 聽障 OR 聾人 OR 手语 OR 听障) (教育 OR 翻譯 OR 字幕 OR 服務 OR 比賽 OR 通譯 OR 平權 OR 無障礙) -"手語新聞"',
  MX:'("lengua de señas" OR "personas sordas" OR "comunidad sorda") (curso OR educación OR inclusión OR intérpretes OR accesibilidad)',
  ES:'(("lengua de signos" OR "personas sordas" OR "comunidad sorda") (educación OR curso OR accesibilidad OR servicios OR festival)) OR (site:faxpg.es ("personas sordas" OR "lengua de signos"))',
  BR:'("língua de sinais" OR Libras OR "comunidade surda") (curso OR acessibilidade OR educação OR intérpretes OR inclusão)',
  FR:'("langue des signes" OR sourds) (accessibilité OR festival OR école OR formation OR interprètes)',
  DE:'(Gebärdensprache OR Gehörlose) (Schule OR Bildung OR Barrierefreiheit OR Kultur OR Sport)',
  IT:'("lingua dei segni" OR sordi) (accessibilità OR scuola OR cultura OR servizi OR sport)',
  TR:'("işaret dili" OR "işitme engelli") (eğitim OR spor OR kursu OR belediye)',
};
// Keep the same number of fresh jobs. Mixed international desks use their
// local edition and fixed, reviewed institutions where possible. Historical
// discovery still covers every original domain and topic.
const desks=new Map([
  ['abc.net.au',['AU',['australia.gov.au','deaf.org.nz']]],
  ['theguardian.com',['NZ',['deaf.org.nz']]],
  ['channelnewsasia.com',['IN',['thehindu.com','newindianexpress.com','gov.sg']]],
  ['indianexpress.com',['KR',['ablenews.co.kr','koreadisablednews.com','korea.kr','news1.kr']]],
  ['taipeitimes.com',['TW',['news.pts.org.tw','cna.com.tw','news.tvb.com']]],
  ['apnews.com',['US',['nad.org','pbs.org','deaflympics.com']]],
  ['latimes.com',['US',['canada.ca','un.org','unesco.org']]],
  ['elpais.com',['MX',['gob.mx','rtve.es','efe.com','oem.com.mx','almomento.net']]],
  ['oglobo.globo.com',['BR',['gov.br','g1.globo.com','agenciabrasil.ebc.com.br']]],
  ['bbc.com',['GB',['gov.uk','gov.ie','bda.org.uk','wfdeaf.org','eud.eu']]],
  ['independent.co.uk',['FR',['franceinfo.fr','radiofrance.com','france24.com']]],
  ['france24.com',['GB',['gov.ie','itv.com','news.sky.com']]],
  ['egyptindependent.com',['ZA',['news24.com','guardian.ng']]],
  ['dailymaverick.co.za',['KE',['nilepost.co.ug','newsghana.com.gh']]],
]);
export function newsDesk(sources,english){
  const [gl,extra]=desks.get(sources[0][0])??[undefined,[]];
  const domains=[...new Set([...sources.map(([host])=>host),...extra])];
  return {gl,query:'('+domains.map(host=>'site:'+host).join(' OR ')+') ('+(regional[gl]??english)+')'};
}

export function regionalNews({gl,hl,query}){
  if(regional[gl])return regional[gl];
  if(hl.startsWith('ar'))return '(الصم OR "لغة الإشارة") (تعليم OR بطولة OR خدمات OR ترجمة)';
  const place=query.match(/\) (\([^()]+\))$/)?.[1];
  if(!place)throw Error('Missing World region');
  return '(deaf OR "sign language" OR "hard of hearing" OR Deaflympics OR Auslan) (education OR schools OR sports OR interpreters OR accessibility OR services OR festival OR rights) '+place;
}
