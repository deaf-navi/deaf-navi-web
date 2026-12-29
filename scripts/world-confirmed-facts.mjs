import {createHash} from 'node:crypto';

// Private review evidence. See dev-docs/world-evidence-51.md. Values in units are
// authored individually. No text, URL or other field is populated from captures.
const records = [
  {caseNumber:1, date:"2026-11-11", topic:"権利・制度",
    source:"https://www.qatar-tribune.com", mode:"regional-fresh",
    digest:"572add275dd234950c7764e40ce635e1246e60660769fd35f110eee1cca96595",
    evidence:"https://www.moci.gov.qa/en/news/593",
    units:{"actor":"Qatar Ministry of Commerce and Industry","status":"held","subject":"consumer rights awareness workshop","audience":"deaf community"}},
  {caseNumber:10, date:"2026-11-22", topic:"アクセシビリティ・情報保障",
    source:"https://minhabahia.com.br", mode:"regional-fresh",
    digest:"974ec7fb2b460d8151903bb2350839fc4025830eadf317cc81921d310c94dc73",
    evidence:"https://www.ba.gov.br/comunicacao/noticias/2026-11/385779/governo-da-bahia-reforca-acolhimento-acessibilidade-e-protecao-de-direitos",
    units:{"actor":"Micareta de Feira 2026 rights support desk","status":"provided","subject":"access to Brazilian Sign Language interpreting as part of a 73-person service"}},
  {caseNumber:11, date:"2026-10-21", topic:"アクセシビリティ・情報保障",
    source:"https://allafrica.com", mode:"major-media",
    digest:"baa9d1804f28edcefd67a4e044602d72d36c971f7380d474036f0623e80fc0f0",
    evidence:"https://dailynews.gov.bw/news-detail/93759",
    units:{"actor":"Botswana","status":"proposal","subject":"recognition of sign language as an official language"}},
  {caseNumber:13, date:"2026-04-27", topic:"アクセシビリティ・情報保障",
    source:"https://www.independent.co.uk", mode:"major-media",
    digest:"310f68a09b4b954d5653fe3590089d7d05bc21c5e3b6141736827c04ffd0f328",
    evidence:"https://www.about.hsbc.co.uk/news-and-media/hsbc-uk-first-uk-bank-to-offer-british-sign-language-for-beginners-training",
    units:{"actor":"HSBC UK","status":"will offer","subject":"beginner British Sign Language training","audience":"employees"}},
  {caseNumber:14, date:"2026-05-22", topic:"アクセシビリティ・情報保障",
    source:"https://punchng.com", mode:"major-media",
    digest:"66df198af22278b16e33cf6f251d151742120e89270aaa88a551b0b9c1b81c63",
    evidence:"https://inside.fifa.com/organisation/news/accessibility-world-cup-2026-disability-social-inclusion",
    units:{"actor":"FIFA","status":"announced plans","subject":"sign language broadcasts at the 2026 World Cup"}},
  {caseNumber:17, date:"2026-11-12", topic:"教育",
    source:"https://www.alliance-scotland.org.uk", mode:"regional-fresh",
    digest:"f74e7da45753ce6872c104dccbc0712cc0acb7491014abc134922e29ee11dbe1",
    evidence:"https://www.ndcs.org.uk/community-grants",
    units:{"actor":"National Deaf Children's Society","status":"opened applications","subject":"community grants programme"}},
  {caseNumber:20, date:"2026-10-27", topic:"アクセシビリティ・情報保障",
    source:"https://tribunahoje.com", mode:"regional-fresh",
    digest:"ff7cfcc006ec6375fb446611076d922bbb98e6ef04e2e2c5ed61366acffe3d6c",
    evidence:"https://www.tre-al.jus.br/comunicacao/noticias/2026/Outubro/tre-al-garantiu-atendimento-em-libras-para-eleitores-surdos-nos-dois-turnos-das-eleicoes-2026",
    units:{"actor":"Alagoas electoral court","status":"provided","subject":"Brazilian Sign Language assistance in both rounds of the 2026 elections","audience":"deaf voters"}},
  {caseNumber:21, date:"2026-11-06", topic:"アクセシビリティ・情報保障",
    source:"https://metronews.com.br", mode:"regional-fresh",
    digest:"2652bdb99b54d77e8c73df63ba5ed3ff0373bd2c73921f2b72ae20f967ce3bd8",
    evidence:"https://www.tse.jus.br/comunicacao/noticias/2026/Novembro/tse-lanca-central-de-intermediacao-em-libras-para-ampliar-acessibilidade",
    units:{"actor":"Brazilian Superior Electoral Court","status":"launched","subject":"remote service with Brazilian Sign Language interpreters","audience":"deaf people"}},
  {caseNumber:29, date:"2026-09-21", topic:"アクセシビリティ・情報保障",
    source:"https://about.rte.ie", mode:"major-media",
    digest:"f81d28869189911c6c15143f98444a2c9523e09224f9d5862819fd32a506453b",
    evidence:"https://about.rte.ie/2026/09/21/rte-celebrates-irish-sign-language-awareness-week-2026/",
    units:{"actor":"RTÉ","status":"supports","subject":"Irish Sign Language Awareness Week 2026"}},
  {caseNumber:34, date:"2026-09-23", topic:"権利・制度",
    source:"https://eastleighvoice.co.ke", mode:"regional-fresh",
    digest:"f39d59652cf978e0d98216874668d685c0c99b1b014c2319b10e43d64c2e97ef",
    evidence:"https://ngeckenya.org/blog/statement-by-the-commission-in-commemoration-of-the-international-day-of-sign-languages-2026/10909",
    units:{"actor":"Kenya National Gender and Equality Commission","status":"called for","subject":"faster implementation of laws protecting deaf people"}},
  {caseNumber:36, date:"2026-09-23", topic:"一般",
    source:"https://www.youm7.com", mode:"regional-fresh",
    digest:"7c173f155918759f77c93fb9182b1ed342477cd48885e6af9d022d2df344ece6",
    evidence:"https://moss.gov.eg/المركز-الإعلامي/الأخبار/التضامن-الاجتماعي-تستعرض-جهودها-بالتزامن-مع-الاحتفال-باليوم-العالمي-للأشخاص-ذوي-الإعاقة/",
    units:{"actor":"Egyptian Ministry of Social Solidarity","status":"reported","subject":"84 sign language interpreters supporting 587 students across 13 universities"}},
  {caseNumber:40, date:"2025-11-16", topic:"デフスポーツ",
    source:"https://www.japantimes.co.jp", mode:"major-media",
    digest:"a7a4710fdfb513a74bde9c696e9e31a397b778bd26d41aae8f8923237cf22e35",
    evidence:"https://www.deaflympics.com/events/439",
    units:{"actor":"Japan","status":"hosts","subject":"the opening of the Tokyo 2025 Deaflympics as the first edition held in Japan"}},
  {caseNumber:41, date:"2026-10-04", topic:"アクセシビリティ・情報保障",
    source:"https://ifronteira.com", mode:"regional-fresh",
    digest:"afbeda9b2686333cfa66425e0547938fe5eda7eeed50815790a33103a5241be7",
    evidence:"https://www.tre-sp.jus.br/comunicacao/noticias/2026/Outubro/central-de-libras-como-usar-o-atendimento-24-horas-nas-eleicoes-2026",
    units:{"actor":"Sao Paulo election assistance service","status":"offers","subject":"Brazilian Sign Language assistance for the first round","audience":"deaf and hard of hearing voters"}},
  {caseNumber:45, date:"2026-10-22", topic:"アクセシビリティ・情報保障",
    source:"https://vejasp.abril.com.br", mode:"regional-fresh",
    digest:"2ea88540dccc7fa1c770ee319ce72f70e330ad55e312c838bf2ea92a7aadc3d9",
    evidence:"https://www.tre-sp.jus.br/comunicacao/noticias/2026/Outubro/atendimento-em-libras-no-2o-turno-central-24h-tira-duvidas-de-eleitores-surdos",
    units:{"actor":"Sao Paulo election assistance service","status":"offers","subject":"Brazilian Sign Language assistance for the second round","audience":"deaf voters"}},
];
const confirmed = new Map(records.map(r=>[r.digest,r]));
export function confirmedFacts(item){
  const {original_title:title,original_summary:summary,world:w,topic}=item;
  if(typeof title!=='string'||!title||title!==summary||title.length>300||
    typeof w?.url!=='string'||w.url.length>1600||typeof w.publishedAt!=='string'||w.publishedAt.length>32)return;
  const key=createHash('sha256').update(JSON.stringify([title,w.url,w.publishedAt])).digest('hex');
  const r=confirmed.get(key);
  if(!r||r.source!==w.sourceUrl||r.mode!==w.mode||r.topic!==topic||
    w.publishedAt.slice(0,10)!==r.date||!r.evidence.startsWith('https://'))return;
  const {actor,status,subject,audience}=r.units;
  return 'actor = '+actor+'. status = '+status+'. subject = '+subject+(audience?'. audience = '+audience:'');
}
