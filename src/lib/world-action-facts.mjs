import {civilYear,gamesIssue,targetGames} from './world-measures.mjs';
// Independent source/target frames. No dictionaries are learned from the
// queue. Each public frame must consume a whole sentence on each side.
const actors=[
  ['museum','museum|museo|museu|музей','博物館'],
  ['library','library|bibliothek|kirjasto|biblioteca|библиотека','図書館'],
  ['university','university|universität|yliopisto|universidad|universidade|университет','大学'],
  ['city','city(?! council)|stadt|kaupunki|город','市(?!議会|役所)'],
  ['council','city council|stadtrat|kaupunginvaltuusto|городской совет','市議会'],
  ['office','city hall|ayuntamiento|prefeitura|rathaus|мэрия','市役所'],
];
const actions=[
  ['offer','offers|provides|bietet|tarjoaa|ofrece|oferece|предлагает','提供する|提供|実施する|実施'],
  ['start','starts|launches|opens|startet|eröffnet|aloittaa|inicia|abre|открывает|запускает','開始する|開始|開講する|開講|始める'],
  ['started','launched|opened|started|eröffnete|startete|aloitti|inició|iniciou|открыла?|запустила?','開始した|開講した|始めた'],
  ['announce','announces|anuncia|ilmoittaa|объявляет','発表する|発表|公表する|公表'],
];
const services=[
  ['tour','guided tours in sign language|sign language tours|führungen in gebärdensprache|viittomakielisiä opastuksia|экскурсии на жестовом языке|visitas guiadas en lengua de signos','手話(?:による|の)?(?:ガイドツアー|ガイド付きツアー)'],
  ['course','sign language (?:classes|courses?)|gebärdensprachkurse?|kurse in gebärdensprache|viittomakielen kursseja|курсы жестового языка|cursos? de lengua de (?:signos|señas)','手話(?:の)?(?:講座|教室|コース)'],
  ['rsl','russian sign language courses?|курсы русского жестового языка','ロシア手話(?:の)?(?:講座|教室|コース)'],
  ['libras','cursos? de libras','ブラジル手話(?:の)?(?:講座|教室|コース)'],
  ['interpreting','sign language interpreting|gebärdensprachdolmetschen|viittomakielen tulkkausta|перевод на жестовый язык','手話通訳(?:サービス)?'],
];
const patterns=(table,col)=>table.map(row=>[row[0],new RegExp('^(?:'+row[col]+')'+(col===1?'(?= |$)':table===actions?'$':''),'iu')]);
const source=[actors,actions,services].map(t=>patterns(t,1));
const target=[actors,services,actions].map(t=>patterns(t,2));

function frame(text,ja){
  if(typeof text!=='string'||text.length>180||text!==text.trim()||text!==text.normalize('NFC')||
     /[\p{C}\p{N}\p{Zl}\p{Zp}]/u.test(text))return;
  let rest=text.replace(ja?/。$/u:/\.$/u,'');
  if(!ja)rest=rest.replace(/^(?:the|das|die|der|el|la|a|o) /iu,'');
  function take(list){
    for(const [key,re]of list){
      const m=re.exec(rest);
      if(!m)continue;
      rest=rest.slice(m[0].length);
      if(!ja)rest=rest.replace(/^ /,'');
      return key;
    }
  }
  const parts=ja?target:source;
  const start=text.length-rest.length-(text.endsWith(ja?'。':'.')?1:0);
  const actor=take(parts[0]);
  if(!actor)return;
  const end=text.length-rest.length-(text.endsWith(ja?'。':'.')?1:0)-(ja?0:1);
  if(ja){
    if(!/^[はが]/u.test(rest))return;
    rest=rest.slice(1);
  }
  const verb=ja?null:take(parts[1]);
  const german=!ja&&/ bietet /iu.test(text);
  const free=ja?/^無料の/u:/^(?:free|kostenlose|maksuttomia|бесплатные) /iu;
  const cost=free.test(rest);
  rest=rest.replace(free,'');
  const object=take(parts[ja?1:2]);
  if(!object)return;
  if(ja){
    if(!rest.startsWith('を'))return;
    rest=rest.slice(1);
  }
  const action=ja?take(parts[2]):verb;
  if(!action||rest!==(german?'an':''))return;
  return {actor,action,object,cost,start,end};
}

export function publicAction(t,j){
  const left=frame(t,false),right=frame(j,true);
  if(!left&&!right)return null;
  if(!left||!right)return {issue:'incomplete'};
  // A course offered by an institution can be rendered 開講. The past
  // tense or an announcement still has to match its own stage.
  if(left.action==='offer'&&left.object==='course'&&right.action==='start'&&/を開講(?:する)?。?$/u.test(j))
    right.action='offer';
  for(const key of ['actor','action','object','cost']){
    if(left[key]!==right[key])return {issue:key};
  }
  return {issue:null,actor:left.actor,action:left.action,object:left.object,cost:left.cost,
    starts:[left.start,right.start],ends:[left.end,right.end]};
}

// Split only when the next subject is explicit. The ordinary verifier
// covers other prose. A detected public-service pair must be fully bound.
const separator=new RegExp('(?:,? (?:and|und|y|e|ja|и) |, )(?=(?:(?:the|das|der|die|el|la|a|o) )?(?:'+
  actors.map(x=>x[1]).join('|')+') )','iu');
const jaSeparator=new RegExp('[、,](?=(?:'+actors.map(x=>x[2]).join('|')+')[がは])','u');
export function actionUnits(t,j){
  const a=t.split(separator),b=j.split(jaSeparator);
  if(a.length===1&&b.length===1)return;
  const src=a.map(x=>frame(x,false)),dst=b.map(x=>frame(x,true));
  if(![...src,...dst].some(Boolean))return;
  if(a.length!==b.length||a.length>3)return 'unaligned';
  for(const [i,x]of a.entries()){
    const pair=publicAction(x,b[i]);
    if(!pair||pair.issue)return pair?.issue??'incomplete';
  }
  return null;
}

// Recognised subjects and predicates in open headlines are vetoes, never
// substitutes for entailment. A recipient cannot become the actor.
function roleIssue(t,j){
  const terms=(rows,side)=>rows.filter(row=>new RegExp(side===1?
    '(?:^| )(?:(?:'+row[1]+'))(?= |$)':row[2],'iu').test(side===1?t:j));
  const left=terms(actors,1),right=terms(actors,2);
  if(left.length>1||right.length>1||left[0]?.[0]!==right[0]?.[0])return 'actor';
  const verb=terms(actions,1);
  if(!verb.length)return;
  if(verb.length!==1||!left.length)return 'incomplete';
  const actor=left[0];
  if(!new RegExp('^(?:(?:the|das|der|die|el|la|a|o) )?(?:'+actor[1]+') (?:'+verb[0][1]+') ','iu').test(t)||
     !new RegExp('^(?:'+actor[2]+')[はが]','u').test(j))return 'direction';
  if(!new RegExp('を(?:'+verb[0][2]+')。?$','u').test(j))return 'action';
  if(/(?:^| )(?:for|für|von|durch|кому|для|от|kanssa|para)(?: |$)/iu.test(t)||
     /のため|向け|に対し|を対象|によって|により/u.test(j))return 'recipient';
}

// Partial matches can veto a translation. They never clear a privacy flag.
// Unlike comparing bags of digits/keywords, keep facts attached to the
// participant and predicate in the corresponding clause.
const changes=[
  ['polarity',/(?:^| )(?:kein\p{L}*|nicht|ohne|abgesagt|abgelehnt|abgeschafft|отмен\p{L}*|без|не|нет|ei|eivät|peru\p{L}*)(?: |$)/iu],
  ['phase',/(?:^| )(?:soll\p{L}*|plant|erwägt|geplant|vorgeschlagen|будет|планиру\p{L}*|предлож\p{L}*|план|aikoo|suunnit\p{L}*)(?: |$)/iu],
  ['condition',/(?:^| )(?:falls|wenn|nur|außer|только|кроме|если|vain|jos|paitsi)(?: |$)/iu],
];
const attributes=[
  ['games',/deaflympics?/iu,targetGames],
  ['language',/sign language|gebärdensprach|жестов\p{L}* язык|ржя|viittomakiel|(?<!\p{L})(?:ögs|dgs)(?!\p{L})/iu,/手話/u],
  ['community',/\bdeaf\b|deaflympics?|gehörlos|schwerhör|глух|слабослыш|kuuro/iu,/ろう|聴覚|難聴|聾|デフ|聞こえ|deaflympics/iu],
  ['training',/\b(?:courses?|classes)\b|kurse?|kurssi|kursse|курсы|курсов/iu,/講座|コース|教室|研修|講習/u],
  ['interpreter',/interpreting|interpreters?|dolmetsch|перевод на жестовый язык|переводчик|сурдоперевод|tulkkaus|tulkkausta|tulkki/iu,/通訳/u],
  ['tour',/führungen|экскурси|opastuk/iu,/ガイド|ツアー|案内|見学/u],
  ['captions',/subtitles?|captions?|untertitel|субтитр|tekstity/iu,/字幕/u],
  ['cost',/\b(?:free|gratis)\b|kostenlos|бесплат|maksuto|maksutt/iu,/無料|無償/u],
  ['fee',/kostenpflicht|(?<!бес)платн|maksull/iu,/有料/u],
  ['mode',/online|онлайн|verkossa/iu,/オンライン/u],
  ['registration',/anmeldung|регистрац|ilmoittautu/iu,/登録|申込|申し込|受付/u],
  ['schedule',/wöchentlich|еженедель|viikoittain/iu,/毎週|週ごと/u],
  ['schedule',/täglich|ежеднев|päivittäin/iu,/毎日|日ごと/u],
  ['country',/deutsche[rsn]? gebärdensprache|(?<!\p{L})dgs(?!\p{L})/iu,/ドイツ手話/u],
  ['country',/österreichische[rsn]? gebärdensprache|(?<!\p{L})ögs(?!\p{L})/iu,/オーストリア手話/u],
  ['country',/русско\p{L}* жестов|ржя/iu,/ロシア手話/u],
  ['country',/suomalai\p{L}* viittoma/iu,/フィンランド手話/u],
];
// An explicitly dated or counted service keeps both its value and unit.
// This evidence never exempts numbers from the independent privacy filter.
function details(t,ja){
  const values=[];
  const date=ja?/^(\d{4})年(\d{1,2})月(\d{1,2})日(?:に|から)/u:/^(?:on |am |в )?(\d{4})-(\d\d)-(\d\d) /iu;
  const service=ja?/^(.{1,14}[がは])(\d{1,3})回の/u:/^(.{1,34} )(\d{1,3}) (?:sessions? of|einheiten|занятий) /iu;
  let rest=t;
  const m=date.exec(rest);
  if(m){
    const d=[m[1],...m.slice(2).map(v=>v.padStart(2,'0'))].join('-');
    if(!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)return;
    if(m[0].endsWith('から'))return;
    values.push('day',d);
    rest=rest.slice(m[0].length);
    if(ja)rest=rest.replace(/^、/u,'');
    else rest=rest.replace(/^(?:the|das|die|der) /iu,'');
  }
  const q=service.exec(rest);
  if(q){
    values.push('sessions',q[2]);
    rest=q[1]+rest.slice(q[0].length);
  }
  return {values,rest};
}
function quantified(t,j){
  const a=details(t,false),b=details(j,true);
  if(!a||!b)return 'date';
  if(a.values.join('/')!==b.values.join('/'))return 'quantity';
  if(!a.values.length||/\p{N}/u.test(a.rest+b.rest))return 'quantity';
  return publicAction(a.rest,b.rest)?.issue===null?null:'incomplete';
}

export function journalFactIssue(t,j){
  if(typeof j!=='string'||!j)return 'missing';
  const units=actionUnits(t,j);
  if(units!==undefined)return units;
  const whole=publicAction(t,j);
  if(whole)return whole.issue;
  const source=t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  for(const [tag,re]of changes)if(re.test(source))return tag;
  if(gamesIssue(t,j))return 'games';
  // A verified calendar year explains only the digits. Continue all vetoes.
  if(/\p{N}/u.test(t+j)&&!civilYear(t,j))return quantified(t,j);
  if(/予定|検討|今後|発表へ|中止|取り消|見送|ない|延期|限定|のみ|を除く/u.test(j))return 'qualification';
  const issue=roleIssue(source,j);
  if(issue)return issue;
  for(const [tag,s,d]of attributes)if(s.test(source)!==d.test(j))return tag;
  return null;
}
