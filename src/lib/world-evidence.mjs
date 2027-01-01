// Reviewed for the local direct path only. Never authorizes external sharing,
// requests to article URLs or a fallback when official corroboration failed.
const desks=new Map([
  ['news.tvb.com','zh'],['almomento.net','es'],
  ['radiovillamaria.com.ar','es'],['www.portalmarcossantos.com.br','pt'],
  ['www.kbsm.net','ko'],['www.nn.de','de'],['www.srf.ch','de'],['www.leparisien.fr','fr']
]);
// These local-only desks require a public service, institution or event
// in addition to a community keyword. Never authorize an article fetch.
const hkDesks=new Set(['news.hket.com','www.stheadline.com']);
const hkTopic=/手語(?:傳譯|翻譯|服務|課程|教育|講座)|(?:公共|市立|圖書館|大學|博物館|政府|學校).{0,18}(?:手語|字幕|聽障)|(?:字幕|手語).{0,10}(?:服務|博物館|圖書館)/u;
const focus={
  zh:/手語|聽障|聾人|字幕/u,
  es:/\b(?:lengua de (?:señas|signos)|subtítulos)\b/iu,
  pt:/\b(?:libras|língua (?:brasileira )?de sinais|legendas)\b/iu,
  ko:/수어|수화통역|자막/u,
  fr:/\b(?:langue des signes|sous-titres)\b/iu,
  de:/\b(?:gebärdensprache|untertitel)\b/iu
};
export function regionalSubject(a){
  const additional=/^https:\/\/(?:news\.tvb\.com|almomento\.net)\/?$/u.test(a.sourceUrl);
  if(!(a.sourceMode==='regional-fresh'||additional&&a.sourceMode==='major-media-fresh')||
     !['accessibility','education','culture','general','rights'].includes(a.topic))return false;
  const host=/^https:\/\/([a-z0-9.-]+)\/?$/u.exec(a.sourceUrl)?.[1];
  if(hkDesks.has(host))return ['accessibility','education','culture'].includes(a.topic)&&
    hkTopic.test(a.originalTitle)&&!/(?:患者|病|治療|醫|手術|家屬|家長|父母|男子|女子|學生|少年|受訪|指稱|疑犯|失蹤|申訴|要求|倡議|擬|將|取消|暫停)/u.test(a.originalTitle);
  const language=desks.get(host);
  return !!language && focus[language].test(a.originalTitle);
}

export function regionalDesk(a,now){
  const age=now-Date.parse(a.publishedAt);
  return age>=0&&age<=7*86400000&&regionalSubject(a);
}

// The original, including punctuation, remains bound to the translation.
// Only one standalone course/service label may be quoted. Never trim a quote
// around an arbitrary name, an attribution or a full assertion.
const marks=/[‘’“”「」"『』«»„‟＂]/u;
const end=new Map([['“','”'],['‘','’'],['「','」'],['"','"'],['«','»'],['„','“']]);
const labels=[
  [/^(?:sign language (?:courses?|classes|workshops?)|cursos? de libras|cursos? de lengua de señas|수어 (?:교실|강좌)|手話(?:教室|講座|ワークショップ))$/iu,/手話(?:教室|講座|ワークショップ)/u],
  [/^(?:sign language interpretation|수어 통역|手話通訳)$/iu,/手話通訳/u],
  [/^(?:live captions|실시간 자막|リアルタイム字幕|生字幕)$/iu,/リアルタイム字幕|生字幕/u]
];
export function quotedLabel(t){
  t=t.replace(/(?<=\p{Script=Latin})’(?=\p{Script=Latin})/gu,"'");
  if(!marks.test(t))return null;
  const at=t.search(marks),suffix=t.slice(at+1),stop=suffix.search(marks);
  if(stop<=0||!end.has(t[at])||end.get(t[at])!==suffix[stop]||marks.test(suffix.slice(stop+1)))return false;
  const left=t.slice(0,at),right=suffix.slice(stop+1),inner=suffix.slice(0,stop);
  const i=labels.findIndex(([re])=>re.test(inner));
  if(i<0||!left.trim()||/[:：]|(?:\bsays?|\bsaid|\bclaims?|\breports?|\baccording to|\bdice|\bdiz)\b|発言|語る|밝혀/iu.test(t)||
     /[a-z0-9]$/iu.test(left)||/^[a-z0-9]/iu.test(right))return false;
  if(!/(?:\boffers?|\bhosts?|\blaunch(?:es)?|\bopens?|\badds?|\bprovides?|\bofrece|\boferece|\babre)\s+$|(?:が|は|に|で|, |，|시 |관 )$/iu.test(left))return false;
  if(!/^(?:[.。]?|を(?:開始|開催|提供|導入)(?:する)?[。]?| (?:운영|개설|개최|제공|시작))$/u.test(right))return false;
  return {i,plain:left+inner+right};
}
export function quotesAgree(src,ja){
  const a=quotedLabel(src), b=quotedLabel(ja);
  if(!a&&!b)return a===null&&b===null;
  return !!a && b!==false && (!b||b.i===a.i) && labels[a.i][1].test(ja);
}

// Whole bilingual roles. A bare dictionary hit, short token or nearby
// suffix cannot override a personal name. Marks use Unicode code points.
const roles=[
  ['organization','British Deaf Association','英国ろう協会'],
  ['organization','World Federation of the Deaf','世界ろう連盟'],
  ['location','Lisbon','リスボン'],['location','London','ロンドン'],
  ['location','San Rafael','サンラファエル'],['location','Seoul','ソウル']
];
const age=/\d+(?:\s*(?:歳|才|살|세(?=\s|의|인|$)|años(?: de edad)?\b|anos(?: de idade)?\b|ans\b)|[- ]+years?[- ]old\b)|(?:aged?|age of|عمره?|بعمر)\s*\d|[٠-٩\d]+\s*(?:عام[اً]?|سنة|سنوات)/iu;
const people=/([1-9]\d{0,2})\s*(?:participants?|people|personas|participantes|pessoas|명|人|名|شخص(?:ا|اً|ًا)?|مشارك(?:ا|ين)?)(?!\p{Script=Latin})/iu;
function digits(t){
  return t.normalize('NFKC').replace(/[٠-٩]/gu,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/gu,c=>String(c.charCodeAt(0)-1776));
}
export function quantityType(t){
  const s=digits(t);
  if(age.test(s))return 'age-or-duration';
  return people.test(s)?'people':/\d/u.test(s)?'other':null;
}
export function pairedCount(t,j){
  // Restrict the exception to capacity, never ages, years or headcounts of named people.
  const actor=new Map([['City','市'],['Library','図書館'],['Museum','博物館'],['University','大学'],
    ['La biblioteca','図書館'],['El museo','博物館'],['La universidad','大学'],['도서관','図書館'],['박물관','博物館'],['대학교','大学']]);
  const a=/^(City|Library|Museum|University) offers sign language classes for ([1-9]\d{0,2}) participants$/u.exec(t)||
    /^(La biblioteca|El museo|La universidad) ofrece cursos de lengua de señas para ([1-9]\d{0,2}) participantes$/u.exec(t)||
    /^(도서관|박물관|대학교), ([1-9]\d{0,2})명 대상 수어 교실 개최$/u.exec(t);
  const b=/^(?:市|図書館|博物館|大学)[がは]([1-9]\d{0,2})(?:人|名)向けに手話教室を(?:提供|開催)(?:する)?$/u.exec(j);
  if(a&&b&&a[2]===b[1]&&j.startsWith(actor.get(a[1])))return a[2];
}
export function pairedRole(t,j){
  for(const [kind,s,z]of roles){
    const institution=kind==='organization';
    const subject=institution?s:'City of '+s,ja=institution?z:z+'市';
    if(!t.startsWith(subject+' ')||!j.startsWith(ja+'が'))continue;
    const action=t.slice(subject.length+1),jp=j.slice(ja.length+1);
    if((action==='offers sign language classes'&&/^手話教室を開催(?:する)?$/u.test(jp))||
       (action==='offers sign language workshops'&&/^手話講座を開催(?:する)?$/u.test(jp))||
       (action==='launches a sign language service'&&/^手話サービスを開始(?:する)?$/u.test(jp)))
      return {kind,tokens:[s,z]};
  }
}
export function entitySupport(t,j,r,side){
  const reported=r.entities?.[side];
  const n=pairedCount(t,j),role=pairedRole(t,j);
  const tag=n?'participants':role?.kind;
  if(!tag||!Array.isArray(r.entities)||r.entities.length!==2||!Array.isArray(reported)||reported.length===0||reported.length>64)return null;
  const value=side?j:t,token=n??role.tokens[side],start=value.indexOf(token),end=start+token.length;
  if(start<0||value.indexOf(token,start+1)!==-1||value.length!==Array.from(value).length)return null;
  const valid=reported.every(p=>Array.isArray(p)&&p.length===3&&p[2]===(n?'age':'name')&&
    Number.isInteger(p[0])&&Number.isInteger(p[1])&&p[0]>=start&&p[1]<=end&&p[0]<p[1]);
  return valid?tag:null;
}
