// Private processing only. Inputs may include names and clinical details.
// Emit only independently grounded public events composed of constants. A
// pattern may select a value from a fixed vocabulary, never copy a capture.
const localSources = new Map([
  ['sanrafael.gov.ar', 'San Rafael'],
  ['santarem.pa.gov.br', 'Santarem'],
  ['gurupi.to.gov.br', 'Gurupi'],
]);
export const isMunicipalSource = host => localSources.has(host);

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

// Validate the whole record, even when dropping a separate byline or course
// label. None of the original strings are returned as the external payload.
export function extractEvent(item, host, parseNotice) {
  const {text,reason}=eventText(item.original_title,item.original_summary,host);
  if (!text) return {reason:reason??'review'};
  const facts=isMunicipalSource(host)?civic(host,text):
    (englishEvent(text) || publicProgramme(text) || parseNotice(text));
  return facts ? {facts} : {reason:'review'};
}
