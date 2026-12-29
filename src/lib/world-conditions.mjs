// Narrow exceptions for a fully aligned pair only. These checks cannot
// establish source trust, override a privacy flag or replace entailment.
const actors=new Map([
  ['city','市'],['city council','市議会'],['museum','博物館'],['museums','博物館'],
  ['cultural institutions','文化施設'],['theatre','劇場'],['library','図書館'],
  ['libraries','図書館'],['public library','公共図書館'],['university','大学'],
  ['universities','大学'],['school','学校'],['schools','学校']
]);
const months='january february march april may june july august september october november december'.split(' ');
const number='([1-9][0-9]?)';
const hours=new RegExp('^(?:offers?|provides?) '+number+' hours of sign language training$');
const count=new RegExp('^(?:offers?|provides?|presents?) more than '+number+' captioned (videos|films)$');
const course=/^(?:offers?|provides?) sign language (?:classes|courses) to (?:the )?([a-z ]+)$/;
const dated=/^(?:(?:opens?|launches?) sign language (?:courses|classes)|(?:offers?|provides?) sign language tours) in ([a-z]+)$/;
const request=/^(?:offers?|provides?) sign language tours by request$/;
const institutions=/^(?:libraries|library|universit(?:y|ies)|museums?|schools?)$/;
function parse(t){
  const s=t.toLowerCase().replace(/\.$/,'').replace(/^the /,'');
  for(const [name,actor] of actors){
    if(!s.startsWith(name+' '))continue;
    const action=s.slice(name.length+1);
    const to=course.exec(action)?.[1];
    if(to&&institutions.test(name)&&institutions.test(to)&&actors.get(to)!==actor)
      return {actor,to:actors.get(to)};
    if(request.test(action))return {actor,request:true};
    const duration=hours.exec(action);
    if(duration)return {actor,hours:duration[1]};
    const videos=count.exec(action);
    if(videos&&/^presents? /.test(action)===(videos[2]==='films'))
      return {actor,quantity:videos[1],media:videos[2]};
    const calendar=dated.exec(action);
    if(calendar&&months.includes(calendar[1]))
      return {actor,month:String(months.indexOf(calendar[1])+1),tour:action.includes(' tours ')};
  }
}

// Discovery can put these topics through local translation but cannot
// confer publication eligibility. The target is checked on both hosts.
export const conditionCandidate=t=>!!parse(t);
export function alignedCondition(t,j){
  const src=parse(t);
  if(!src||typeof j!=='string'||!j.startsWith(src.actor))return {};
  const suffix=j.slice(src.actor.length).replace(/。$/,'');
  if(!/^[がは]/.test(suffix))return {};
  const body=suffix.slice(1);
  if(src.to&&body.startsWith(src.to)&&/^向けに手話(?:教室|講座)を(?:提供する|開催する|実施する|開く)$/.test(body.slice(src.to.length)))
    return {two:true};
  if(src.request&&/^(?:依頼|希望|要請)に応じて手話ツアーを(?:提供|実施|開催)(?:する)?$/.test(body))
    return {request:true};
  if(src.hours&&/^(\d+)時間の手話研修を(?:提供|実施)(?:する)?$/.exec(body)?.[1]===src.hours)
    return {number:src.hours};
  if(src.quantity){
    const pattern=src.media==='videos'?/^(\d+)本(?:超の|を超える)字幕付き動画を提供(?:する)?$/:
      /^(\d+)本(?:超の|を超える)字幕付き映画を上映(?:する)?$/;
    if(pattern.exec(body)?.[1]===src.quantity)return {number:src.quantity,captioned:true};
  }
  if(src.month){
    const pattern=src.tour?/^(\d+)月に手話ツアーを(?:提供|実施|開催)(?:する)?$/:
      /^(\d+)月に手話(?:講座|教室)を(?:開講|開始)(?:する)?$/;
    if(pattern.exec(body)?.[1]===src.month)return {number:src.month,month:true};
  }
  return {};
}

// "May" is an uncertainty marker everywhere except this complete, dated
// institutional announcement with an independently matched Japanese month.
export const forModality=(s,condition)=>condition.month?s.replace(/ in may(?=\.?$)/i,''):s;

// Count occurrences within the same sentence. Ambiguous or compound
// schedules need review even when both sentences contain a time word.
const frequency=[
  [/\b(?:daily|every day|each day|todos los d[ií]as|todos os dias|diariamente|tous les jours|quotidien(?:ne)?s?|täglich|jeden tag|ogni giorno)\b/giu,/毎日|日々|連日/gu],
  [/\b(?:weekly|every week|each week|semanalmente|semanal(?:es)?|cada semana|todas las semanas|todas as semanas|chaque semaine|hebdomadaires?|wöchentlich|jede woche|ogni settimana)\b/giu,/毎週|週ごと|週に一度|週(?:に)?[一1]回/gu],
  [/\b(?:monthly|every month|each month|mensual(?:es)?|mensualmente|mensal(?:mente)?|cada (?:mes|m[eê]s)|chaque mois|mensuel(?:le)?s?|monatlich|jeden monat|ogni mese)\b/giu,/毎月|月ごと|月に一度|月(?:に)?[一1]回/gu],
  [/\b(?:yearly|annual(?:ly)?|each year|every year|anualmente|chaque an(?:née)?|jährlich|jedes jahr|ogni anno)\b/giu,/毎年|年次|恒例|年間賞|年に一度|年(?:に)?[一1]回/gu],
];
const scope=[
  [/\b(?:next year|el pr[oó]ximo a[nñ]o|no pr[oó]ximo ano)\b/giu,/来年|翌年/gu],
  [/\b(?:next month|el pr[oó]ximo mes|no pr[oó]ximo m[eê]s)\b/giu,/来月|翌月/gu],
  [/\b(?:first(?:-ever)?|primera vez|primeira vez)\b/giu,/初めて|初(?:の|開催|登場|導入|公開)/gu],
  [/\b(?:nationwide|across the country|nationally)\b/giu,/全国(?:に|で|へ|的)/gu],
  [/\b(?:all at once|simultaneously)\b/giu,/一斉|同時に/gu],
  [/\b(?:live|real[ -]time|en vivo|ao vivo|en directo)\b/giu,/生字幕|リアルタイム|ライブ|生放送/gu],
  [/\b(?:English|Ingl[eéê]s)\b/giu,/英語/gu],
  [/\b(?:French|franc[eéê]s)\b/giu,/フランス語/gu],
  [/\b(?:north|northern)\b/giu,/北(?:駅|館|部|側)/gu],
  [/\b(?:south|southern)\b/giu,/南(?:駅|館|部|側)/gu],
  [/\b(?:east|eastern)\b/giu,/東(?:駅|館|部|側)/gu],
  [/\b(?:west|western)\b/giu,/西(?:駅|館|部|側)/gu],
];
export function scheduleIssue(t,j){
  if(/\b(?:bi-?(?:weekly|monthly|annual(?:ly)?)|semi-?annual(?:ly)?|fortnightly|every other|twice|once (?:a|per)|per (?:day|week|month|year)|quarterly|quinzenal|quincenal)\b|隔[週月日年]|四半期|[一二三四五六七八九十\d]+(?:日|週|か月|年)ごと|[日週月年](?:に)?(?:[二三四五六七八九十]+|[2-9]|\d{2,})回/iu.test(t+' '+j))return 'frequency';
  if(!/[a-z]/i.test(t))return null;
  const differs=([a,b])=>(t.match(a)?.length??0)!==(j.match(b)?.length??0);
  if(frequency.some(differs)||frequency.reduce((n,[a])=>n+(t.match(a)?.length??0),0)>1)return 'frequency';
  return scope.some(differs)?'qualifier':null;
}
