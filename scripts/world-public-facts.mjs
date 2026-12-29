import {civicClaim} from './world-civic-evidence.mjs';
import {extractEvent,isMunicipalSource,isRestrictedPublisher,matchesRestrictedSource} from './world-fact-units.mjs';
import {officialClaim,mentionsAssociation} from './world-official-feed.mjs';
import {reviewedNotice} from './world-reviewed-notices.mjs';
import {sourceDate} from './world-source-dates.mjs';
import {servicePublisher,permittedService} from './world-public-services.mjs';
// Validate provenance before parsing any event. New civic sources are
// restricted to municipal facts, never general articles or official feeds.
const official = new Set([
  'deaf.org.nz','nad.org','hearingloss.org','bda.org.uk','deafaction.org',
  'hearinghealthfoundation.org','deafnessforum.org.au','deafblindinternational.org',
  'deafblind.org.uk','rnid.org.uk',
]);
const publishers = new Set([
  ...official, 'ablenews.co.kr','koreadisablednews.com','korearailroad.kr','news1.kr',
  'seoul.co.kr','go.seoul.co.kr','newscj.com','korea.kr','barrierfreenews.com',
  'bbc.com','bbc.co.uk','rte.ie','theguardian.com','independent.co.uk','itv.com',
  'abc.net.au','sbs.com.au','rnz.co.nz','stuff.co.nz','nzherald.co.nz','news.com.au',
  'cbc.ca','ctvnews.ca','npr.org','apnews.com','reuters.com','pbs.org','cnn.com',
  'abcnews.go.com','cbsnews.com','nbcnews.com','channelnewsasia.com','straitstimes.com',
  'timesofindia.indiatimes.com','indianexpress.com','thehindu.com','nation.africa',
  'monitor.co.ug','guardian.ng','egyptindependent.com','news24.com','aljazeera.com',
  'news.pts.org.tw','cna.com.tw','english.news.cn','scmp.com','nhk.or.jp',
  'elpais.com','rtve.es','infobae.com','efe.com','gob.mx','gov.br','agenciabrasil.ebc.com.br',
  'oglobo.globo.com','g1.globo.com','franceinfo.fr','radiofrance.com','lemonde.fr',
  'dw.com','tagesschau.de','ansa.it','rai.it','youm7.com','almasryalyoum.com',
  'nilepost.co.ug','newsghana.com.gh','sky.com','news.sky.com','japantimes.co.jp','koreaherald.com',
  'france24.com','channel4.com','usatoday.com','aljazeera.net','newindianexpress.com',
  'deaflympics.com','wfdeaf.org','eud.eu','who.int','un.org','unesco.org','paralympic.org',
  'gov.uk','canada.ca','australia.gov.au','gov.ie','gov.hk','gov.sg',
  'apple.com','microsoft.com','blog.google','about.netflix.com','zoom.com','support.google.com',
]);
const topics = new Set(['アクセシビリティ・情報保障','権利・制度','教育','技術・AI','文化・社会','デフスポーツ','災害・安全','一般']);
const windows = {'official-feed':45,'major-media-fresh':45,'regional-fresh':45,
  'regional-multilingual':120,'major-media':365};

function validSource(world, now, topic, reviewed) {
  if (!world || !Object.hasOwn(windows,world.mode)) return false;
  const age = now - Date.parse(world.publishedAt);
  if (!(age >= 0 && age <= windows[world.mode]*86400000)) return false;
  try {
    const source = new URL(world.sourceUrl);
    const host = source.hostname.replace(/^www\./,'');
    if (source.protocol !== 'https:' || source.port || source.username || source.password
        || source.pathname !== '/' || source.search || source.hash) return false;
    // An exact digest does not add the source to the general grammar.
    if (reviewed) {
      const url=new URL(world.url);
      if (world.mode==='official-feed') return official.has(host) && url.origin===source.origin;
      if (host==='youm7.com' && world.mode==='regional-fresh')
        return /^https:\/\/news\.google\.com\/rss\/articles\/[A-Za-z0-9_-]{801,1500}\?oc=5$/.test(world.url);
      return /^https:\/\/news\.google\.com\/rss\/articles\/[A-Za-z0-9_-]{12,800}\?oc=5$/.test(world.url);
    }
    if (servicePublisher(host)) {
      if (!permittedService(world,topic)) return false;
    } else if (isRestrictedPublisher(host)) {
      if (!matchesRestrictedSource(host,world,topic)) return false;
    } else if (isMunicipalSource(host)) {
      if (world.mode!=='regional-fresh' ||
          source.hostname!==(host==='sanrafael.gov.ar'?'www.'+host:host)) return false;
    } else if (!publishers.has(host)) return false;
    const url = new URL(world.url);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash) return false;
    if (world.mode === 'official-feed') return official.has(host) && url.origin === source.origin && url.pathname !== '/';
    return url.hostname === 'news.google.com' && /^\/(?:rss\/)?articles\/[A-Za-z0-9_-]{12,800}$/.test(url.pathname);
  } catch { return false; }
}

// Each row describes a semantic role, the only possible output, then the
// corresponding expressions used by public broadcasters and associations.
// Word boundaries are checked for space-delimited languages. CJK phrases
// can be adjacent. Longest match wins. No unrecognised text is skipped.
const rows = [
  ['actor','Daegu Metro','대구지하철|대구도시철도|대구교통공사|daegu metro'],
  ['actor','Seoul Metro','서울교통공사|서울지하철|seoul metro'],
  ['actor','Busan Metro','부산교통공사|부산지하철|busan metro'],
  ['actor','Korea Railroad Corporation','한국철도공사|코레일|korail'],
  ['actor','Hwaseong City','화성특례시|화성시'],
  ['actor','public transport','public transport|public transportation|transporte público|交通機関|公共交通|대중교통'],
  ['actor','metro','metro|subway|지하철|도시철도|捷運|地鐵|地铁|地下鉄'],
  ['actor','railway','railway|railways|철도|鐵路|铁路|鉄道'],
  ['actor','airport','airport|aeropuerto|aeroporto|aéroport|flughafen|공항|機場|机场|空港'],
  ['actor','public broadcaster','public broadcaster|public broadcasting|공영방송|公共放送'],
  ['actor','Tonga Deaf Association','tonga deaf association'],
  ['actor','Rotary Club of Sonde','rotary club of sonde'],
  ['actor','BHU','bhu'], ['actor','Sky Sports and Guinness','sky sports and guinness'],
  ['actor','World Federation of the Deaf','world federation of the deaf|wfd'],
  ['actor','National Association of the Deaf','national association of the deaf|nad'],
  ['actor','British Deaf Association','british deaf association|bda'],
  ['actor','Deaf Aotearoa','deaf aotearoa'], ['actor','Deaf Action','deaf action'],
  ['actor','Deafblind UK','deafblind uk'], ['actor','RNID','rnid'],
  ['actor','Deafblind International','deafblind international'],
  ['actor','United Nations','united nations|nations unies|naciones unidas|国連|聯合國|联合国|유엔'],
  ['actor','UNESCO','unesco|유네스코|ユネスコ'],
  ['actor','Microsoft','microsoft'], ['actor','Apple','apple'], ['actor','Netflix','netflix'],
  ['actor','Google','google'], ['actor','Zoom','zoom'], ['actor','YouTube','youtube'],
  ['actor','railway station','railway station|train station|鉄道駅|車站|기차역'],
  ['actor','public schools','public schools|escuelas públicas|escolas públicas|公立学校|공립학교'],
  ['actor','department of education','department of education|education department|secretaria municipal de educação'],
  ['actor','BBC','bbc'], ['actor','RTÉ','rté'], ['actor','NHK','nhk'],
  ['actor','government','government|gobierno|governo|gouvernement|regierung|정부|政府|الحكومة'],
  ['actor','city council','city council|ayuntamiento|prefeitura|municipal council|시의회|市議會|市議会'],
  ['actor','city','city|ciudad|cidade|ville|stadt|도시|市'],
  ['actor','national parliament','parliament|parlamento|parlement|국회|國會|国会'],
  ['actor','ministry of education','ministry of education|education ministry|ministerio de educación|ministério da educação|교육부|教育部'],
  ['actor','museum','museum|museo|museu|musée|박물관|博物館|博物馆'],
  ['actor','public library','public library|biblioteca pública|공공도서관|公共圖書館|公共図書館'],
  ['actor','city library','city library|municipal library|biblioteca municipal|市立図書館|市立圖書館|시립도서관'],
  ['actor','national museum','national museum|museo nacional|museu nacional|國立博物館|国立博物館|국립박물관'],
  ['actor','national theatre','national theatre|national theater|국립극장|國家劇院|国立劇場'],
  ['actor','library','library|biblioteca|bibliothèque|도서관|圖書館|图书馆|図書館'],
  ['actor','university','university|universidad|universidade|université|universität|대학교|대학|大學|大学'],
  ['actor','school','school|escuela|escola|école|schule|학교|學校|学校'],
  ['actor','schools','schools|escuelas|escolas|écoles|schulen'],
  ['actor','theatre','theater|theatre|teatro|théâtre|극장|劇場|剧场'],
  ['actor','cinema','cinema|cine|cinéma|영화관|電影院|映画館'],
  ['actor','festival','festival|축제|文化祭'],
  ['actor','sports federation','sports federation|federação esportiva|federación deportiva|體育總會|체육회'],
  ['actor','Deaf sports federation','deaf sports federation'],
  ['actor','Deaf sports association','deaf sports association'],
  ['actor','police','police|policía|polícia|경찰|警察'],
  ['actor','emergency services','emergency services|servicios de emergencia|serviços de emergência|緊急服務'],
  ['actor','Egypt','egypt|مصر'], ['actor','India','india'], ['actor','Kenya','kenya'],
  ['actor','Uganda','uganda'], ['actor','Ghana','ghana'], ['actor','Nigeria','nigeria'],
  ['actor','South Africa','south africa'], ['actor','Ireland','ireland'],
  ['actor','Australia','australia'], ['actor','New Zealand','new zealand'],
  ['actor','Taiwan','taiwan|台灣|臺灣'], ['actor','Hong Kong','hong kong|香港'],
  ['action','launch','launch|launches|launched|launching|rolls out|introduces|introduce|introduced|inaugura|lanza|lança|lance|führt ein|도입|출시|시행|推出|導入|引入|上线|上線|啟用|تطلق'],
  ['action','installation','installs|install|installed|instala|부착|설치|設置|设置|安裝|安装'],
  ['action','distribution','distributes|distribute|distribuye|distribui|배포|配布|發放'],
  ['action','release','releases|release|publishes|publica|publie|공개|발표|發布|发布|公開'],
  ['action','provision','offers|offer|offering|provides|provide|providing|ofrece|oferece|propose|bietet|제공|提供|전개|تقدم'],
  ['action','addition','adds|add|added|adding|añade|incorpora|ajoute|추가|新增|增設|追加'],
  ['action','expansion','expands|expand|expanded|expanding|amplía|amplia|étend|확대|拡大|擴大|扩大'],
  ['action','announcement','announces|announce|announced|anuncia|annonce|발표하다|宣布|発表|تعلن'],
  ['action','new policy requiring','mandates|requires|require|obliga|의무화|義務化'],
  ['action','recognition','recognises|recognizes|recognize|recognise|reconoce|reconhece|reconnaît|인정|承認'],
  ['action','approval','approves|passes|aprueba|aprova|approuve|승인|통과|批准|通過'],
  ['action','opening','opens|open|inaugurates|abre|ouvre|개설|개관|開設|开设'],
  ['action','support','supports|support|지원|支援|支持'],
  ['action','hosting','hosts|host|holds|organiza|realiza|organise|개최|舉辦|举办|開催'],
  ['action','development','develops|develop|개발|開發|开发|開発'],
  ['action','plans','plans|planning|planifica|계획|計畫|予定'],
  ['action','start','starts|begins|start|begin|inicia|시작|開始|开始'],
  ['action','planned hosting','to host|will host|plans to host'],
  ['action','planned provision','to offer|will offer|to provide|will provide|plans to offer'],
  ['action','planned introduction','to introduce|will introduce|to roll out|will roll out'],
  ['action','planned expansion','to expand|will expand|plans to expand'],
  ['action','planned installation','to install|will install'],
  ['action','planned addition','to add|will add|plans to add'],
  ['action','planned opening','to open|will open'],
  ['action','registration opens','opens registration|opens enrollment|opens enrolment|abre inscrições|abre inscripciones|접수 시작|募集開始'],
  ['action','improvement','improves|enhances|upgrades|strengthens|mejora|melhora|améliore|강화|개선|改善'],
  ['action','adoption','adopts|adopt|adopta|adota|채택|採用'],
  ['action','promotion','promotes|promueve|promove|촉진|促進'],
  ['access','sign language','sign language|sign-language|수어|수화|手語|手语|手話|lengua de señas|lengua de signos|língua de sinais|langue des signes|gebärdensprache|lingua dei segni|لغة الإشارة|لغة الاشارة|ภาษามือ'],
  ['access','Korean Sign Language','한국수어|한국 수어|korean sign language'],
  ['access','Tongan Sign Language','tongan sign language'],
  ['access','Indian Sign Language','indian sign language'],
  ['access','Taiwan Sign Language','taiwan sign language|臺灣手語|台灣手語'],
  ['access','French Sign Language','french sign language|langue des signes française|lsf'],
  ['access','Italian Sign Language','italian sign language|lingua dei segni italiana'],
  ['access','Japanese Sign Language','japanese sign language|日本手話'],
  ['access','South African Sign Language','south african sign language|sasl'],
  ['access','American Sign Language','american sign language|asl'],
  ['access','British Sign Language','british sign language|bsl'],
  ['access','Irish Sign Language','irish sign language'],
  ['access','New Zealand Sign Language','new zealand sign language|nzsl'],
  ['access','Australian Sign Language','auslan|australian sign language'],
  ['access','Brazilian Sign Language','libras|língua brasileira de sinais'],
  ['access','closed captions','closed captions|closed captioning|closed-captioning|자막방송|隱藏字幕'],
  ['access','captions','captions|captioning|subtitles|subtítulos|legendas|sous-titres|untertitel|sottotitoli|자막|字幕'],
  ['access','accessibility','accessibility|accesibilidad|acessibilidade|accessibilité|barrierefreiheit|접근성|無障礙|无障碍|アクセシビリティ'],
  ['access','Deaflympics','deaflympics|데플림픽|聽奧|デフリンピック'],
  ['audience','deaf people','deaf people|deaf community|the deaf|personas sordas|pessoas surdas|personnes sourdes|청각장애인|농인|聽障者|聽障人士|听障人士|ろう者|聴覚障害者|الصم'],
  ['audience','deaf students','deaf students|estudiantes sordos|alunos surdos|청각장애학생|聽障學生'],
  ['audience','people who are hard of hearing','hard of hearing|hard-of-hearing|난청인|難聴者'],
  ['audience','students','students|estudiantes|alunos|étudiants|학생|學生|学生'],
  ['audience','teachers','teachers|docentes|professores|enseignants|교사|教師|教員'],
  ['service','tours','tours|guided tours|tour|guided tour|visitas guiadas|visites guidées|führungen|투어|ツアー'],
  ['service','books','books|livros|libros|livres|도서|圖書|書籍'],
  ['service','digital dictionary','digital dictionary|diccionario digital|dicionário digital|電子辞書'],
  ['service','hotline','hotline|helpline|línea de ayuda|상담전화|専用窓口'],
  ['service','video relay service','video relay service|vrs|영상중계서비스|電話リレーサービス'],
  ['service','public events','public events|eventos públicos|市民イベント'],
  ['service','emergency alerts','emergency alerts|재난 경보|緊急速報'],
  ['service','exhibition','exhibition|exposición|exposição|전시회|展覽|展示'],
  ['service','conference','conference|conference programme|conferencia|conferência|conférence|회의|会議'],
  ['service','webinar','webinar|webinário|ウェビナー'],
  ['service','competition','competition|tournament|championship|championships|大會|大会|대회'],
  ['service','feature','feature|features|기능|機能'],
  ['service','broadcasts','broadcasts|broadcasting|coverage|중계|방송|放送|轉播'],
  ['service','training programme','training programme|training program|programa de formação|programa de formación'],
  ['service','curriculum','curriculum|school curriculum|currículo|教育課程|교육과정'],
  ['service','resources','resources|materials|learning materials|교재|教材'],
  ['service','website','website|site oficial|網頁|網站|ウェブサイト|홈페이지'],
  ['service','route map','route map|line map|노선도|路線圖|线路图|路線図'],
  ['service','guide','guide|guides|guidance|guía|guia|안내|導覽|导览|ガイド'],
  ['service','video','video|vídeo|vidéo|영상|影片|動画|视频'],
  ['service','interpretation','interpretation|interpreting|interpretación|interpretação|interprétation|통역|翻譯|翻译|通訳|傳譯'],
  ['service','interpreters','interpreters|intérpretes|interprètes|통역사|通訳者'],
  ['service','translation','translation|traducción|tradução|traduction|번역|翻訳'],
  ['service','service','service|services|servicio|servicios|serviço|serviços|서비스|服務|服务|サービス'],
  ['service','training','training|formación|formação|교육|培訓|培训|研修'],
  ['service','course','course|courses|curso|cursos|cours|kurs|강좌|과정|課程|课程|講座'],
  ['service','classes','classes|clases|aulas|수업|教室'],
  ['service','dictionary','dictionary|diccionario|dicionário|dictionnaire|사전|辭典|词典|辞典|قاموس'],
  ['service','education','education|educación|educação|éducation|教育'],
  ['service','law','law|bill|legislation|ley|lei|loi|gesetz|법안|法律|法案'],
  ['service','news','news|noticias|notícias|actualités|뉴스|新聞|新闻|ニュース'],
  ['service','workshop','workshop|taller|oficina|atelier|워크숍|工作坊|講習会'],
  ['service','programme','programme|program|programs|programmes|programa|프로그램|節目|节目|番組'],
  ['service','access','access|acceso|acesso|accès|이용'],
  ['service','emergency evacuation','emergency evacuation|재난 대피|緊急避難'],
  ['service','app','app|application|aplicación|aplicativo|앱|アプリ'],
  ['service','information','information|información|informação|정보|資訊|信息|情報'],
  ['detail','QR code','qr code|qr codes|qr|qr코드|二維碼|二维码|qrコード'],
  ['detail','AI','ai|artificial intelligence|人工智慧|人工智能|인공지능'],
  ['detail','national','national|nacional|전국|全國|全国|وطني'],
  ['detail','first','first|primer|primera|primeiro|primeira|premier|première|최초|首個|初の'],
  ['detail','five days','five-day|five days'],
  ['detail','automatic','automatic|automated|automática|automático|자동|自動'],
  ['detail','multilingual','multilingual|多言語|多語|다국어'],
  ['detail','bilingual','bilingual|bilingüe|bilíngue|雙語|二言語|이중언어'],
  ['detail','official','official|oficial|officiel|공식|公式'],
  ['detail','local','local|지역|地域'], ['detail','public','public|público|pública|공공|公共'],
  ['detail','free of charge','free|free of charge|gratis|gratuito|gratuita|gratuits|무료|免費|免费|無料'],
  ['detail','live','live|real-time|real time|en vivo|ao vivo|실시간|即時|实时|リアルタイム'],
  ['detail','online','online|en línea|온라인|線上|在线|オンライン'],
  ['detail','new','new|nuevo|nueva|novo|nova|nouveau|nouvelle|신규|全新|新しい|جديد'],
  ['action','planned launch','to launch|will launch|plans to launch'],
  ['detail','planned','will|예정|將|将|سوف'],
  ['detail','to promote inclusion','to aid inclusion|to promote inclusion|para la inclusión|포용을 위해'],
  ['link','','a|an|the|and|for|of|in|with|at|on|y|e|de|del|con|en|para|el|la|las|los|do|da|em|com|aos|à|o|as|des|du|le|les|pour|et|avec|und|für|der|die|das|mit|in der|per|di|il|con|및|위한|위해|을|를|와|과|으로|로|에|서|의|대상|이|가|을 위한|를 위한|為|为|向|と|に|の|を|で|が|へ|は|とともに|في|لـ|من|عن'],
];

const byInitial = new Map();
for (const [role,value,phrases] of rows) {
  for (const phrase of new Set(phrases.split('|'))) {
    if (!byInitial.has(phrase[0])) byInitial.set(phrase[0],[]);
    byInitial.get(phrase[0]).push({phrase,role,value});
  }
}
for (const list of byInitial.values()) list.sort((a,b)=>b.phrase.length-a.phrase.length);

function parseNotice(text) {
  if (text.length > 160 || text !== text.trim() || text !== text.normalize('NFC')
    || /[^\p{L}\p{M} ,，、·‘’「」'“”\-。.!]/u.test(text)) return null;
  let rest=text.toLowerCase().replace(/[。.!]$/u,'');
  const fields = {actor:[],action:[],access:[],service:[],audience:[],detail:[]};
  let count=0;
  while (rest) {
    rest=rest.replace(/^[ ,，、·‘’「」'“”]+/u,'');
    if (!rest) break;
    if (++count > 28) return null;
    const token=byInitial.get(rest[0])?.find(({phrase})=>rest.startsWith(phrase)
      && !(/[\p{Script=Latin}\p{Script=Arabic}]$/u.test(phrase)
        && /^[\p{Script=Latin}\p{Script=Arabic}]/u.test(rest.slice(phrase.length))));
    if (!token) return null;
    rest=rest.slice(token.phrase.length);
    if (token.role !== 'link') {
      if (!fields.actor.length && token.role !== 'actor' && token.role !== 'detail') return null;
      if (fields[token.role].includes(token.value)) return null;
      fields[token.role].push(token.value);
    }
  }
  if (fields.actor.length!==1 || fields.action.length!==1 || !fields.access.length
      || fields.access.length>2 || fields.audience.length>2 || fields.service.length>3
      || fields.detail.length>3 || (!fields.service.length && !fields.audience.length
        && !['captions','closed captions','Deaflympics'].includes(fields.access[0]))) return null;
  return Object.entries(fields).filter(([,values])=>values.length)
    .map(([role,values])=>role+' = '+values.join(' + ')).join('. ');
}

// A one-off fact digest does not authorize release of the source text.
export function generalPublisher(world,now,topic) {
  if(!topics.has(topic)||!validSource(world,now,topic,false))return false;
  const host=new URL(world.sourceUrl).hostname.replace(/^www\./,'');
  return publishers.has(host) && !servicePublisher(host) && !isRestrictedPublisher(host) && !isMunicipalSource(host);
}
export function worldPublicFacts(item,now,{whole=false}={}) {
  // This path can only request evidence. The caller cannot authorize a
  // translation without a matching record from the fixed source.
  const originHost=validSource(item.world,now,item.topic,false)
    ? new URL(item.world.sourceUrl).hostname.replace(/^www\./,'') : null;
  const registered=publishers.has(originHost);
  const civic=civicClaim(item,now,registered);
  if(civic){
    const date=sourceDate(item.world,item.original_title);
    if(date==='conflict'||date==='batch')return {reason:'source'};
    // A municipality's own already-approved release does not need a
    // second copy of itself. A different route must provide new proof.
    if(originHost && isMunicipalSource(originHost)){
      const direct=extractEvent(item,originHost,parseNotice,date);
      if(direct.facts)return direct;
    }
    return {reason:'review',claim:civic};
  }
  const reviewed=!whole && reviewedNotice(item);
  if (!topics.has(item.topic) || !validSource(item.world,now,item.topic,reviewed)) return {reason:'source'};
  const host=new URL(item.world.sourceUrl).hostname.replace(/^www\./,'');
  const date=sourceDate(item.world,item.original_title);
  if (date==='conflict' || date==='batch' || (servicePublisher(host) && date!=='confirmed'))
    return {reason:'source'};
  if (reviewed) return {facts:reviewed};
  const parsed=extractEvent(item,host,parseNotice,date);
  if(!mentionsAssociation(item.original_title)||parsed.reason==='sensitive'||servicePublisher(host)||isMunicipalSource(host)||isRestrictedPublisher(host)||
    ['theguardian.com','thestar.com.my','peopo.org'].includes(host))return parsed;
  // The claim is internal and has no authority until compared with a live bulletin.
  const claim=officialClaim(item,now);
  // Two previously reviewed non-service types have their own complete
  // match in extractEvent. They have no corresponding programme in the feed.
  if(!claim && parsed.facts && (parsed.facts.startsWith('organisation = Deafblind International Outdoor Network. document = annual activity week report.') ||
    parsed.facts.startsWith('actor = Deafblind UK. action = secured a grant of GBP ')))return parsed;
  if(!claim)return {reason:'review'};
  // Older direct-feed facts may still be rendered privately. The sharing
  // decision always requires a fresh proof if this claim is present.
  return item.world.mode==='official-feed' ? {...parsed,claim,reason:'review'} : {reason:'review',claim};
}
