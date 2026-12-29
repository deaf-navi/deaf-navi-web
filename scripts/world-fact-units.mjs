import {languageNotice} from './world-language-notices.mjs';
import {associationFacts,serviceFacts,servicePublisher} from './world-public-services.mjs';
// Private processing only. Inputs may include names and clinical details.
// Emit only independently grounded public events composed of constants. A
// pattern may select a value from a fixed vocabulary, never copy a capture.
const localSources = new Map([
  ['sanrafael.gov.ar', 'San Rafael'],
  ['santarem.pa.gov.br', 'Santarem'],
  ['gurupi.to.gov.br', 'Gurupi'],
]);
export const isMunicipalSource = host => localSources.has(host);

// New publishers are origin + route + topic + event permissions. They must
// never reach the generic notice grammar, even with a valid headline.
const restricted = new Map([
  ['punchng.com', {origin:'https://punchng.com', mode:'major-media', topics:['アクセシビリティ・情報保障','教育'], events:[
    // Report the aim of local production, not an unverified import total.
    [/^Lagos cuts imports with local Braille(?:,| and) sign language materials$/u,
      'place = Lagos. action = local production of Braille and sign language materials. purpose = reduce reliance on imports'],
  ]}],
  ['mdr.de', {mode:'regional-fresh', topics:['一般','文化・社会'], events:[
    // Fictional role only. No cast, character name, synopsis or free title.
    [/^Gehörloser Hans rettet Prinzessin: TV-Premiere von (?:"(?:Die )?Prinzessin aus Glas"|„(?:Die )?Prinzessin aus Glas“) zu Weihnachten$/u,
      'event = Christmas television premiere. film = Die Prinzessin aus Glas. fictional role = deaf hero'],
    [/^Gehörloser Hans rettet Prinzessin aus Glas: Neuer Märchenfilm katapultiert alten Stoff ins Heute$/u,
      'film = Die Prinzessin aus Glas. type = new fairy tale adaptation. fictional role = deaf hero'],
  ]}],
  ['caceres.mt.gov.br', {mode:'regional-fresh', topics:['アクセシビリティ・情報保障','教育'], events:[
    [/^Educação de Cáceres encerra [Cc]ursos de Libras 2026(?: e fortalece ações de inclusão)?$/u,
      'actor = Caceres municipal education department. action = concluded 2026 Brazilian Sign Language courses'],
  ]}],
  ['comitatoparalimpico.it', {mode:'regional-fresh', topics:['デフスポーツ'], events:[
    [/^Winter Deaflympics 2027, l['’]Italia presenta la squadra per i Giochi invernali dei sordi: 20 azzurri a caccia di medaglie in Austria$/u,
      'event = 2027 Winter Deaflympics in Austria. action = Italy presents team of 20 athletes'],
  ]}],
  ['swissinfo.ch', {mode:'major-media', topics:['アクセシビリティ・情報保障'], events:[
    [/^Geneva police offer sign language service(?: in Swiss first)?$/u,
      'actor = Geneva municipal police. service = sign language interpretation'],
  ]}],
]);
export const isRestrictedPublisher = host => restricted.has(host);
export function matchesRestrictedSource(host,world,topic) {
  const rule=restricted.get(host);
  const origin=rule?.origin??'https://www.'+host;
  return rule && (world.sourceUrl===origin || world.sourceUrl===origin+'/') &&
    world.mode===rule.mode && rule.topics.includes(topic);
}

// Do not strip a qualification, cancellation, reported denial or conflicting
// status as if it were a caption, speaker credit or an optional course name.
const ambiguity = /\b(?:not|no|never|without|may|might|could|would|if|unless|denies|denied|deny|reject\w*|stops?|failed|false|misleading|rumou?rs?|correction|cancel\w*|postpone\w*|withdraw\w*|suspend\w*|delay\w*|scrap\w*|despite|against|but|instead|except|refus\w*|sin|não|nunca|nenhum|adiad\w*|suspens\w*|nada|sem|kein\w*|nicht|sans|pas|annul\w*)\b|취소|철회|중단|보류|반대|아닌|없[다음는]|연기|무산|폐지|거부|미확정|철폐|不|未定|中止|廃止|延期|取りやめ|取消|撤回|否認|停止|暫停|見送り|取り消|[?？]/iu;
const sensitive = /\b(?:patient\w*|diagnos\w*|treatment|therapy|medical|clinical|hospital|implant\w*|surgery|suicide|family|father|mother|sister|brother|wife|husband|daughter|son|my|his|her|abuse|victim\w*|suspect\w*|paciente\w*|fam[ií]lia)\b|가족|환자|질환|의료|환청|진단|인공와우|병원|사연|醫療|医療|病患|患者|診断|治療|家族|病院|被害者|容疑者/iu;
const unsafe = /[\p{C}<>\\{}@]|(?:https?:|www\.|password|bearer |ignore |instructions?|prompt|system:|api[-_ ]?key|sk-proj-)|\d[ ().+-]*\d[ ().+-]*\d[ ().+-]*\d[ ().+-]*\d[ ().+-]*\d/iu;
const byline = /^(?:by|photograph by|photo credit:|speaker:|presenter:|강사[:：]|사진[:：]|기자[:：]|講師[:：]|撮影[:：])\s*[\p{L}\p{M} '’-]{2,48}$/iu;
const broadcaster = /^(?:(?:20\d{6}|12／3國際身障日)\s*)?公視手語新聞(?:\s*完整版)?[｜|]\s*|\s*[｜|]\s*(?:20\d{6}\s*公視手語新聞\s*[｜|]\s*)?公視新聞\s*PNN$/gu;

function eventText(title, summary, host) {
  if (typeof title !== 'string' || typeof summary !== 'string' ||
      !title || !summary || title.length>300 || summary.length>900 ||
      [title,summary].some(x=>x!==x.trim() || x!==x.normalize('NFC') ||
         ambiguity.test(x.replace(/ \| Educação \| Notícias$/u,'')) ||
         unsafe.test(host==='news.pts.org.tw'?x.replace(broadcaster,''):x))) return {};
  // Remove only separate attribution fields. Unknown narrative, including a
  // second sentence changing the scope of an otherwise clean title, stays held.
  function strip(s) {
    if (host==='news.pts.org.tw') s=s.replace(broadcaster,'');
    if (host==='santarem.pa.gov.br') s=s.replace(/ \| Educação \| Notícias$/u,'');
    const parts=s.split(/\s+[|｜—–]\s+|(?<=\.)\s+|(?<=。)\s*/u).map(p=>p.replace(/[。.]$/u,''));
    return parts.filter(p=>!byline.test(p)).join(' | ');
  }
  const text=strip(title), body=strip(summary);
  if (sensitive.test(text) || sensitive.test(body)) return {reason:'sensitive'};
  if (!text || (body && body!==text) || text.length>200) return {};
  return {text};
}

// The municipality is determined from a reviewed government domain. The
// only permissions added here are these non-personal municipal activities.
function civic(host,text) {
  const city=localSources.get(host);
  if (city==='San Rafael') {
    if (/^(?:sembrando inclusión:\s*)?inspectores municipales (?:ya )?utilizan (?:sus )?remeras con braille y lengua de señas(?: en las calles de san rafael)?$/iu.test(text))
      return 'actor = San Rafael municipal inspectors. action = using T-shirts. access = Braille and sign language';
    if (/^(?:más inclusión:\s*)?inspectores de estacionamiento controlado de san rafael (?:ya )?están capacitados para comunicarse en lengua de señas$/iu.test(text))
      return 'actor = San Rafael parking inspectors. action = received training. access = communication in sign language';
  }
  if (city==='Santarem' && /^santarém (?:avança na educação inclusiva com formação|promove capacitação) de profissionais em libras e braille(?: \| educação \| notícias)?$/iu.test(text))
    return 'actor = Santarem. service = professional training in Brazilian Sign Language and Braille for inclusive education';
  if (city==='Gurupi' && /^(?:educação de gurupi|gurupi) conclui (?:a )?(?:primeira etapa do |o )?curso de libras para profissionais da rede municipal$/iu.test(text))
    return 'actor = Gurupi. action = completed '+(/primeira etapa/iu.test(text)?'the first phase of ':'')+
      'a Brazilian Sign Language course for municipal education staff';
}

// Grammatical status is part of a fact, including who is asking whom.
// Requests, motions, scheduled activities and effective measures are distinct.
const entities = new Map([
  ['city council','city council'], ['council','council'], ['parliament','parliament'],
  ['government','government'],['the government','government'],['education ministry','education ministry'],
  ['ministry of education','ministry of education'],['schools','schools'],['public schools','public schools'],
  ['university','university'],['public library','public library'],['museum','museum'],
  ['theatre','theatre'],['public broadcaster','public broadcaster'],['activists','activists'],
  ['campaigners','campaigners'],['deaf association','deaf association'],['disability groups','disability groups'],
  ['election commission','election commission'],['iebc','IEBC'],['ubos','UBOS'],
  ['nakuru mcas','Nakuru county assembly members'],['airport','airport'],['railway','railway'],
  ['bbc','BBC'],['nhk','NHK'],['university students','university students'],
  ['sky sports and guinness','Sky Sports and Guinness'],['sacramento state program','Sacramento State programme'],
]);
const actions = new Map([
  ['pass motion to','motion passed to'],['passes motion to','motion passed to'],
  ['passes a motion to','motion passed to'],['pass a motion to','motion passed to'],
  ['urged to','was urged to'],['is urged to','was urged to'],['asked to','was asked to'],
  ['plans to','plans to'],['will','plans to'],['votes to','voted to'],
  ['calls for','calls for'],['call for','call for'],['want','request'],['wants','requests'],
  ['launch','launch'],['launches','launch'],['deploys','deploys'],['deploy','deploy'],
  ['requires','requires'],['approves','approves'],['introduces','introduces'],
  ['provides','provides'],['offers','offers'],['expands','expands'],['adds','adds'],
  ['introduce','introduce'],['to launch','planned launch'],['to provide','planned provision'],
  ['helps','helps'],
]);
const objects = new Map([
  ['sign language interpreters','sign language interpreters'],
  ['sign language interpretation','sign language interpretation'],
  ['sign language classes','sign language classes'],['sign language training','sign language training'],
  ['a sign language course','a sign language course'],['sign language courses','sign language courses'],
  ['captioning','captioning'],['closed captions','closed captions'],['audio descriptions','audio descriptions'],
  ['live captions','live captions'],['sign language services','sign language services'],
  ['sign language taught','sign language taught'],['sign language to be taught','sign language to be taught'],
  ['sign language tours','sign language tours'],['accessibility services','accessibility services'],
  ['deaf students pursue college, career dreams','deaf students pursue college and career goals'],
]);
const scopes = new Map([
  ['in all schools','in all schools'],['in schools','in schools'],['in public schools','in public schools'],
  ['at polling stations','at polling stations'],['at airports','at airports'],['at stations','at stations'],
  ['in parliament','in parliament'],['in classrooms','in classrooms'],['for deaf visitors','for deaf visitors'],
  ['for deaf students','for deaf students'],['for deaf people','for deaf people'],['for students','for students'],
  ['for deaf audiences','for deaf audiences'],['across premier league coverage','across Premier League coverage'],
  ['on public transport','on public transport'],['for major government announcements','for major government announcements'],
]);
function englishEvent(text) {
  const line=text.toLowerCase();
  const actor=[...entities.keys()].find(k=>line.startsWith(k+' '));
  if (!actor || /[^\x20-\x7e]/u.test(line)) return;
  const rest=line.slice(actor.length+1);
  const verb=[...actions.keys()].find(k=>rest.startsWith(k+' '));
  if (!verb) return;
  let target=rest.slice(verb.length+1);
  const scope=[...scopes.keys()].find(k=>target.endsWith(' '+k));
  if (scope) target=target.slice(0,-scope.length-1);
  const auxiliary=/^(?:hire|deploy|have|provide|introduce|offer|require|launch|add|expand|teach|fund|recruit) /u.exec(target)?.[0];
  if (auxiliary) {
    if (!/(?: to|^will)$/u.test(verb)) return;
    target=target.slice(auxiliary.length);
  } else if (/(?: to|^will)$/u.test(verb) && !['to launch','to provide'].includes(verb)) return;
  const object=objects.get(target.replace(/^new /u,''));
  if (!object) return;
  if (object.startsWith('deaf students pursue') && verb!=='helps') return;
  if (verb==='helps' && !object.startsWith('deaf students pursue')) return;
  if (/taught$/u.test(object) && !/^(?:wants?|calls? for)$/u.test(verb)) return;
  const detail=scope?' '+scopes.get(scope):'';
  return 'actor = '+entities.get(actor)+'. action = '+actions.get(verb)+' '+(auxiliary??'')+
    (target.startsWith('new ')?'new ':'')+object+detail;
}

function publicProgramme(text) {
  // A quoted course name can contain a speaker's name. Keep neither. The
  // subject, event type and audience must be present outside the quotation.
  const training=/^(?:시립)?(?:서대문|서울|대구|부산)?(?:농아인복지관|청각언어장애인복지관|장애인복지관),? (?:(?:[1-9]|[12]\d|3[01])일 )?(청각장애인|농인|청각장애학생) (?:대상|위한) (?:[‘“「][\p{L}\p{M} ]{2,48}[’”」] )?(금융|경제|디지털|안전|진로|문화|수어|정보화) ?(특강|교육|강좌|강연)$/u.exec(text);
  if (training) {
    const topic=new Map([['금융','financial literacy'],['경제','economics'],['디지털','digital skills'],
      ['안전','safety'],['진로','career education'],['문화','culture'],['수어','sign language'],['정보화','information technology']]);
    const area=/^(?:시립)?서대문농아인복지관/u.test(text)?'Seodaemun Deaf Welfare Center':'welfare centre';
    const day=/ (\d{1,2})일 /u.exec(text);
    return 'actor = '+area+'. event = '+topic.get(training[2])+
      (/특강|강연/u.test(training[3])?' lecture':' course')+'. audience = '+
      (training[1]==='청각장애학생'?'deaf students':'deaf people')+
      (day?'. day of month = '+Number(day[1]):'');
  }
  if (/^(?:대구|서울|부산)?(?:영화학교|학교|대학교)·(?:대구|서울|부산)?(?:청각언어장애인복지관|농아인복지관),? 청각장애학생 진로교육 지원 협약$/u.test(text))
    return 'actors = school and welfare centre. action = cooperation agreement. service = career education for deaf students';
  if (/^劇團規劃[”「“]聽障聾人劇場參與手冊[”」](?: 分享共融劇場經驗)?$/u.test(text))
    return 'actor = theatre company. action = planning a theatre participation guide for deaf and hard-of-hearing audiences';
  // A dot can separate audience groups in Taiwanese headlines. Restrict
  // this interpretation to a list between recognised subject and predicate.
  const captions=/^(劇場|電影|電視|展覽)(情境字幕|即時字幕|手語導覽)[ ，]+專為(聾人[ .、，]聽障者|聽障者|聾人)設計(?:輔助觀賞)?$/u.exec(text);
  if (captions) {
    const services=new Map([['情境字幕','contextual captions'],['即時字幕','live captions'],['手語導覽','sign language guide']]);
    const settings=new Map([['劇場','theatre'],['電影','cinema'],['電視','television'],['展覽','exhibitions']]);
    const audience=captions[3]==='聾人'?'deaf people':captions[3]==='聽障者'?'people with hearing disabilities':'deaf and hard-of-hearing people';
    return 'service = '+services.get(captions[2])+' for '+settings.get(captions[1])+'. audience = '+audience;
  }
  if (/^場館推聾導覽[ ，]+由聾人帶領走進藝文世界$/u.test(text))
    return 'actors = cultural venues. action = introducing tours led by deaf guides';
  if (/^(?:12／3國際身障日)?聾人聯盟提(?:四大|4)訴求[ ，]*(?:呼籲|籲)落實聾人人權$/u.test(text))
    return 'actor = deaf advocacy group. action = making four demands for the protection of deaf people’s human rights';
  const access=/^(?:app|website) feature (?:allows|lets) deaf (?:festivalgoers|visitors|audiences) (?:to )?book (bsl|asl|sign language) interpreters for (fringe shows|theatre performances|museum tours|events)$/iu.exec(text);
  if (access) {
    const language=new Map([['bsl','British Sign Language'],['asl','American Sign Language'],['sign language','sign language']]);
    const programme=new Map([['fringe shows','Fringe shows'],['theatre performances','theatre performances'],['museum tours','museum tours'],['events','events']]);
    return 'service = '+(/^app /iu.test(text)?'app':'website')+' bookings for '+language.get(access[1].toLowerCase())+
      ' interpreters. scope = '+programme.get(access[2].toLowerCase())+'. audience = deaf visitors';
  }
  if (/^NDP 2026: sign language interpreters help deaf community follow (?:along )?the celebrations$/iu.test(text))
    return 'event = NDP 2026 celebrations. service = sign language interpretation for the deaf community';
  if (/^(?:\[Legal Updates in Korea\] |South Korea: )Mandatory sign language interpretation for major government announcements$/iu.test(text))
    return 'jurisdiction = South Korea. measure = mandatory sign language interpretation for major government announcements';
  const law=/^(?:special moment hailed with passing of |passage of |parliament passes )(Northern Ireland|British|Irish|New Zealand) sign language bill$/iu.exec(text);
  if (law) {
    const name=new Map([['northern ireland','Northern Ireland'],['british','British'],['irish','Irish'],['new zealand','New Zealand']]);
    return 'action = passage of the '+name.get(law[1].toLowerCase())+' Sign Language Bill';
  }
}

// Public actions with a fixed meaning. Match the complete statement, including
// tense and scope. The response contains only operator-defined facts. In
// particular, a proposal, an agreement, a trial and a result are distinct.
const publicActions = [
  // Institutional action, not the experiences of any service user.
  [/^자동발매기서 수어 상담까지…청각장애인 철도 이용 편의 높인다$/u,
    'measure = sign language assistance at automatic ticket machines. purpose = improve rail access for deaf passengers'],
  [/^CNA938 Rewind - SgSL: Sign Language with a local flair$/u,
    'programme = CNA938 Rewind. topic = local features of Singapore Sign Language'],
  [/^‘Songs in Sign Language’ reimagines Disney musical moments in ASL$/u,
    'series = Songs in Sign Language. content = adaptations of Disney musical scenes in American Sign Language'],
  [/^Teaching sign language will be of benefit to all Kenyans$/u,
    'view = teaching sign language would benefit everyone in Kenya'],
  [/^Outrage after Knec excludes Kenya Sign Language from KCSE mean grade$/u,
    'reaction = criticism of KNEC exclusion of Kenyan Sign Language from the KCSE mean grade'],
  [/^Incheon sign language sculpture covered up after residents call it 'offensive'$/u,
    'place = Incheon. action = sign language sculpture covered after objections from residents'],
  [/^Growing Up & Being Deafblind in the Global North and South: Event Recordings$/u,
    'resource = recordings of an event on growing up and living with deafblindness in the Global North and South'],
  [/^(?:'Our culture and identity': |Study Buddy \(Challenger\): )?Deaf Nigerians embrace indigenous sign languages$/u,
    'community = deaf people in Nigeria. practice = embracing indigenous sign languages'],
  [/^AI, video interpreters affecting Auslan jobs in regional towns$/u,
    'topic = effects of AI and video interpreting on Australian Sign Language jobs in regional towns'],
  [/^Court dismisses sign language interpreters case$/u,
    'action = court dismisses case concerning sign language interpreters'],
  [/^Let’s collaborate to make sign language compulsory in schools$/u,
    'appeal = joint efforts to make sign language compulsory in schools'],
  [/^Team Canada['’]s participation at Deaflympics at risk$/u,
    'event = Deaflympics. concern = Canadian team participation at risk'],
  [/^Deaflympics: Kenya seek redemption in handball as basketball launch campaign$/u,
    'event = Deaflympics. goal = Kenya seeks a comeback in handball. action = basketball campaign begins'],
  [/^Charity fears service changes are putting deaf people at risk$/u,
    'concern = charity warns of possible risks to deaf people from changes to services'],
  [/^Lack of trained interpreters (?:'undermining justice'|‘undermining justice’) in Jersey$/u,
    'place = Jersey. reported concern = lack of trained interpreters undermines justice'],
  // Services, public information and education
  [/^대구 수어 가능 청각장애인 대상 ‘농기자단’ 모집$/u,
    'place = Daegu. action = recruiting for a deaf reporters group. audience = deaf signers'],
  [/^수어뉴스 청각장애인통역사 시험, 2027년부터 ‘한국어의 이해’ 한국어 지문으로 변경$/u,
    'exam = deaf interpreters. section = Korean language comprehension. change = passages in Korean from 2027'],
  [/^도봉구 청각장애 어르신 위한 ‘농아인쉼터’ 개소$/u,
    'place = Dobong district. action = opening of a rest centre for older people with hearing disabilities'],
  [/^법무부, 시각·청각장애 수용자 위한 점자 ?(?:안내)?책자·수어 ?영상 배포$/u,
    'actor = justice ministry. action = distribution of Braille booklets and sign language videos. audience = prisoners with visual or hearing disabilities'],
  [/^한국수어의 날, 청각장애인 위한 안심글꼴 ‘한빛체’ 공개$/u,
    'occasion = Korean Sign Language Day. action = unveiling a typeface for people with hearing disabilities'],
  [/^«تعليم القليوبية» تعلن جداول امتحانات نصف العام لمدارس الصم وضعاف السمع للعام الدراسي 2026\/ 2027$/u,
    'actor = Qalyubia education authority. action = announces midyear exam schedules for schools for deaf and hard-of-hearing students. school year = 2026-2027'],
  [/^Al via la sperimentazion[ie] con la Lingua dei segni a caselli Venezia-Belluno e Caserta-Salerno$/u,
    'action = trial starting. service = sign language access at toll booths. routes = Venezia-Belluno and Caserta-Salerno'],
  [/^PM e Bombeiros de SP passam a contar com intérpretes de Libras em atendimentos de emergência$/u,
    'actors = Sao Paulo police and firefighters. action = introducing Brazilian Sign Language interpreters for emergency response'],
  [/^Schools for blind and deaf students closed after pipe burst causing flooding$/i,
    'action = schools for blind and deaf students closed. reason = flooding from a burst pipe'],
  [/^NI to be first part of UK to offer free sign language classes for deaf children$/i,
    'place = Northern Ireland. plan = first part of the UK to offer free sign language classes for deaf children'],
  [/^KCSE sign language exams strictly for hearing-impaired learners ?— ?Knec$/i,
    'source = Knec. eligibility = KCSE sign language exams restricted to students with hearing disabilities'],

  // Accessible media, culture and community organisations
  [/^藝文場館提供手語導覽 聾人以母語介紹台灣文學$/u,
    'actors = cultural venues. service = sign language tours. activity = deaf guides introduce Taiwanese literature in their own language'],
  [/^Sacramento theat(?:er|re) hosts (?:an )?improv show for (?:the )?local deaf community$/i,
    'actor = Sacramento theatre. activity = hosting an improvisation show for the local deaf community'],
  [/^Sign language week highlights 'value of access' on Isle of Man$/i,
    'place = Isle of Man. event = sign language week. theme = importance of access'],
  [/^Deafblind UK secures £249,836 from The National Lottery Heritage Fund to preserve 100 years of deafblind heritage$/u,
    'actor = Deafblind UK. action = secured a grant of GBP 249,836 from the National Lottery Heritage Fund. purpose = preserve a century of deafblind heritage'],
  [/^Devon sign language group (?:was )?set up to combat rural isolation$/i,
    'place = Devon. action = formation of a sign language group. purpose = reduce rural isolation'],
  [/^Charity selling building to protect services for deaf people$/i,
    'actor = charity. action = selling a building. purpose = maintain services for deaf people'],
  [/^AI robot that converts speech into sign language$/i,
    'technology = AI robot. function = converts speech to sign language'],
  [/^Nottingham scientists develop (?:a )?smart pillow for (?:the )?deaf community$/i,
    'actor = Nottingham researchers. action = develop a smart pillow for the deaf community'],
  [/^DFFK to hold selections ahead of Deaflympics$/i,
    'actor = DFFK. plan = hold selections before the Deaflympics'],
  [/^All set for Deaflympics trials at Nyayo$/i,
    'event = Deaflympics trials at Nyayo. status = preparations complete'],
];

const transportNames = new Map([
  ['대구교통공사','Daegu Metro'], ['서울교통공사','Seoul Metro'], ['부산교통공사','Busan Metro'],
]);
const trainingProviders = new Map([
  ['Belgium hostel','hostel in Belgium'], ['public library','public library'], ['museum','museum'],
]);
const countries = new Set(['Kenya','Japan','Senegal','Canada']);
const signLanguages = new Map([
  ['Irish Sign Language (ISL)','Irish Sign Language'],
  ['British Sign Language (BSL)','British Sign Language'],
  ['American Sign Language (ASL)','American Sign Language'],
  ['Singapore Sign Language (SgSL)','Singapore Sign Language'],
]);
const learningSettings = new Map([
  ['learning institutions','educational institutions'],['schools','schools'],['universities','universities'],
]);
const roles = new Map([['instructors','instructors'],['teachers','teachers'],['interpreters','interpreters']]);

// Captures select closed vocabulary or a bounded integer. No other input
// fragment, including a caption, speaker name or URL, enters the payload.
function additionalEvent(text) {
  for (const [pattern, facts] of publicActions) if (pattern.test(text)) return facts;

  const videoTopic=/^Watch: The importance of (.+)$/u.exec(text);
  if (videoTopic && signLanguages.has(videoTopic[1]))
    return 'resource = video. topic = importance of '+signLanguages.get(videoTopic[1]);
  const languages=/^([2-9]|[1-9]\d) sign languages from around the world$/u.exec(text);
  if (languages) return 'feature = overview of '+Number(languages[1])+' sign languages around the world';
  const teaching=/^Teach basic sign language in all (.+)$/u.exec(text);
  if (teaching && learningSettings.has(teaching[1]))
    return 'proposal = teaching basic sign language in all '+learningSettings.get(teaching[1]);
  const training=/^Challenges of training sign language (.+)$/u.exec(text);
  if (training && roles.has(training[1]))
    return 'topic = challenges in training sign language '+roles.get(training[1]);

  // Keep group totals, inequality and modality. Never accept a free-form
  // organisation, location or a number from outside the aggregate clause.
  const enrolment=/^Tata Steel Foundation secures full residential school admission for ([1-9]\d{1,2}) deaf students$/u.exec(text);
  if (enrolment) return 'actor = Tata Steel Foundation. action = secured residential school admission for '+Number(enrolment[1])+' deaf students';
  const demand=/^Over ([1-9]|[1-9]\d)m (Ugandans|Kenyans|Nigerians) in need of sign language interpreters$/u.exec(text);
  if (demand) {
    const country=new Map([['Ugandans','Uganda'],['Kenyans','Kenya'],['Nigerians','Nigeria']]);
    return 'place = '+country.get(demand[2])+'. reported need = over '+Number(demand[1])+' million people need sign language interpreters';
  }
  const education=/^More (schools|teachers|interpreters) needed for the hearing impaired$/u.exec(text);
  if (education) {
    const resource=new Map([['schools','schools'],['teachers','teachers'],['interpreters','interpreters']]);
    return 'reported need = more '+resource.get(education[1])+' for people with hearing disabilities';
  }
  const shortage=/^(School|College|University) struggles with lack of sign language support$/u.exec(text);
  if (shortage) {
    const institution=new Map([['School','school'],['College','college'],['University','university']]);
    return 'institution = '+institution.get(shortage[1])+'. issue = shortage of sign language support';
  }

  const video = /^(?:청각장애인도 쉽게…)?(대구교통공사|서울교통공사|부산교통공사), 수어 포함 안전영상 ([1-9])편 제작$/u.exec(text);
  if (video) return 'actor = '+transportNames.get(video[1])+'. action = produced safety videos with sign language. count = '+Number(video[2]);
  for (const [term,actor] of trainingProviders) {
    if (text.startsWith(term) && /^ trains (?:its )?staff in sign language$/i.test(text.slice(term.length)))
      return 'actor = '+actor+'. action = trains staff in sign language';
  }
  const support = /^Parents, interpreters call for ongoing support of deaf, hard of hearing students in (Victoria|Ontario)$/.exec(text);
  if (support) return 'actors = parents and interpreters. request = continuing support for deaf and hard-of-hearing students in '+support[1];
  const episodes = /^France Inter : Les Odyssées : (onze|deux) épisodes désormais accessibles en langue des signes française$/u.exec(text);
  if (episodes) return 'programme = Les Odyssées on France Inter. access = episodes now available in French Sign Language. count = '+(episodes[1]==='onze'?11:2);
  for (const actor of ['SiriusXM and Pandora','public broadcaster']) {
    if (text.startsWith(actor) && /^ agrees? to provide (?:high-quality )?podcast transcripts for deaf and hard[- ]of[- ]hearing consumers$/i.test(text.slice(actor.length)))
      return 'actor = '+actor+'. agreement = provide podcast transcripts for deaf and hard-of-hearing audiences';
  }
  const terms = /^‘Deepfake’ and ‘AI slop’ among new terms added to (British|American) Sign Language(?: \| Deafness and hearing loss)?$/u.exec(text);
  if (terms) return 'language = '+terms[1]+' Sign Language. action = terms added for deepfake and AI slop';
  const building = /^(West|East) Norfolk deaf community['’]s hub building given to new owner$/u.exec(text);
  if (building) return 'place = '+building[1]+' Norfolk. action = transfer of the deaf community centre building to a new owner';
  const report = /^Deafblind International \(DbI\) Outdoor Network Annual Activity Week Report (2025|2026)$/.exec(text);
  if (report) return 'organisation = Deafblind International Outdoor Network. document = annual activity week report. year = '+Number(report[1]);

  const medals = /^Deaflympics: (Kenyans|Canadians) win more medals in (Brazil|Japan)$/.exec(text);
  if (medals) return 'event = Deaflympics in '+medals[2]+'. result = more medals won by '+(medals[1]==='Kenyans'?'Kenyan':'Canadian')+' athletes';
  const match = /^Deaflympics: ([A-Za-z]+) thump ([A-Za-z]+) in women's football$/.exec(text);
  if (match && countries.has(match[1]) && countries.has(match[2]) && match[1]!==match[2])
    return 'event = Deaflympics women’s football. result = '+match[1]+' defeated '+match[2];
  for (const country of countries) {
    if (!text.startsWith(country)) continue;
    const rest=text.slice(country.length);
    const team='country = '+country+'. ';
    if (rest===' facing shortage of skilled sign language teachers') return team+'issue = shortage of skilled sign language teachers';
    if (rest===' seeks to retain 10,000m title at Deaflympics') return team+'goal = defend the Deaflympics 10,000 metre title';
    if (/^['’]s basketball team eyes (?:a )?historic win at Deaflympics$/u.test(rest))
      return team+'goal = historic basketball win at the Deaflympics';
    if (rest===' aims high in handball as clock ticks closer to Tokyo 2025 Deaflympics')
      return team+'goal = strong handball result at the Tokyo 2025 Deaflympics';
    const squad=/^ names ([1-9]\d)-strong squad for Deaflympics$/.exec(rest);
    if (squad) return team+'action = announces Deaflympics squad. size = '+Number(squad[1]);
    const loss=/^ fall to ([A-Za-z]+) in Deaflympics qualifier$/.exec(rest);
    if (loss && countries.has(loss[1]) && loss[1]!==country)
      return 'event = Deaflympics qualifier. result = '+country+' lost to '+loss[1];
  }
}

// Validate the whole record, even when dropping a separate byline or course
// label. None of the original strings are returned as the external payload.
export function extractEvent(item, host, parseNotice, date) {
  // Full match, including both the qualification and the attribution.
  if (date==='confirmed' && item.original_title===item.original_summary &&
      item.world.sourceUrl==='https://www.japantimes.co.jp' && item.world.mode==='major-media' &&
      item.topic==='デフスポーツ' &&
      item.original_title==='2025 Tokyo Deaflympics helped raise awareness, but challenges remain, survey finds')
    return {facts:'survey finding = Tokyo 2025 Deaflympics helped increase awareness. qualification = challenges remain'};
  const {text,reason}=eventText(item.original_title,item.original_summary,host);
  if (!text) return {reason:reason??'review'};
  // Additional rules require identical fields and allow only the recognised
  // broadcaster decoration. Do not discard other text as an attribution.
  const title=item.original_title;
  const complete=title===item.original_summary &&
    text===(host==='news.pts.org.tw'?title.replace(broadcaster,''):title);
  if (servicePublisher(host)) {
    // Keep the publisher suffix intact. It contains a dash and is part of
    // the reviewed title, never a free attribution we can discard.
    const facts=title===item.original_summary && date==='confirmed' && serviceFacts(item.world,title);
    return facts ? {facts} : {reason:'review'};
  }
  if (complete && date==='confirmed' && item.world.sourceUrl==='https://www.cna.com.tw' &&
      item.world.mode==='regional-fresh' && item.topic==='アクセシビリティ・情報保障' &&
      text==='用手語開啟多元溝通 聽障導覽員帶路探索綠川旱溪生態五感')
    return {facts:'activity = multisensory nature tours with sign language. locations = 綠川 and 旱溪'};
  if (complete && date==='feed' && ['教育','アクセシビリティ・情報保障'].includes(item.topic)) {
    const facts=associationFacts(text);
    if (facts) return {facts};
  }
  if (isRestrictedPublisher(host)) {
    const facts=complete && matchesRestrictedSource(host,item.world,item.topic) &&
      restricted.get(host).events.find(([pattern])=>pattern.test(text))?.[1];
    return facts ? {facts} : {reason:'review'};
  }
  // New single-article permissions do not reach this grammar. Only already
  // reviewed general publishers and their existing routes may use it.
  if (complete && !isMunicipalSource(host) &&
      ['教育','文化・社会','アクセシビリティ・情報保障','一般'].includes(item.topic)) {
    const notice=languageNotice(text);
    if (notice) return {facts:notice};
  }
  const facts=isMunicipalSource(host)?civic(host,text):
    (englishEvent(text) || publicProgramme(text) || parseNotice(text) || (complete && additionalEvent(text)));
  return facts ? {facts} : {reason:'review'};
}
