import {measures,gamesIssue} from './world-measures.mjs';
import {scheduleIssue} from './world-conditions.mjs';
import {clauses} from './world-context.mjs';
import {fold} from './world-events.mjs';

// These vetoes complement the full, bidirectional model check. A shared
// topic, identical digits or the presence of both actors is not enough.
const roles=[
  [/\b(?:museums?|museos?|museus?)\b/,/博物館|美術館/],
  [/\b(?:schools?|escuelas?|escolas?|colegios?)\b/,/学校|(?<=\d)校/],
  [/\b(?:library|libraries|bibliotecas?)\b/,/図書館/],
  [/\b(?:universit(?:y|ies)|universidades?)\b/,/大学/],
  [/\b(?:teachers?|docentes?|professores|profesor(?:es)?)\b/,/教員|教師|先生/],
  [/\b(?:students?|estudiantes?|alunos?|alumnos?)\b/,/学生|生徒|児童/],
  [/\b(?:parents?|padres|pais)\b/,/保護者|親/],
];
const attributes=[
  ['level',/\b(?:beginner\w*|introductory|basic|basico|basica|inicial|principiantes)\b/,/初級|入門|基礎|基本|初心者|初めて/],
  ['level',/\b(?:advanced|avanzad[oa]|avancad[oa])\b/,/上級|応用|高度/],
  ['request',/\b(?:on request|upon request|by request|previa solicitud|bajo demanda|sob demanda)\b/,/希望|要請|依頼|リクエスト|申し出/],
  ['limit',/\b(?:only|solely|exclusively|unicamente|solamente|apenas|somente)\b/,/のみ|限定|だけ|に限り/],
  ['exception',/\b(?:except|excluding|excepto|salvo|exceto)\b/,/除く|除き|以外/],
  ['price',/\b(?:paid|for a fee|de pago|com custo)\b/,/有料|料金が必要/],
  ['scope',/\b(?:partial|some|alguns|algunos|algumas|algunas)\b/,/一部|いくつか/],
  ['mode',/\b(?:in person|presencial|presenciais|presenciales)\b/,/対面/],
  ['condition',/\b(?:if|unless|provided that|conditional on|siempre que|desde que)\b/,/場合|条件|限り|なければ/],
  ['duty',/\b(?:must|required to|mandatory|obligatori[oa]|deben|deve[m]?)\b/,/義務|必須|しなければ|必要がある/],
  ['evening',/\b(?:evenings?|noches?|noites?)\b/,/夜|夕方|夕刻|晩/],
  ['morning',/\b(?:mornings?|mananas?|manhas?)\b/,/朝|午前/],
  ['cost',/\b(?:free|gratuit[oa]s?|gratis|sem custo|sin costo|kostenlos\w*|maksuto\w*|maksutt\w*)\b/,/無料|無償/],
];
const days=[
  ['monday|lunes|segunda feira','月'],['tuesday|martes|terca feira','火'],
  ['wednesday|miercoles|quarta feira','水'],['thursday|jueves|quinta feira','木'],
  ['friday|viernes|sexta feira','金'],['saturdays?|sabados?','土'],['sundays?|domingos?','日']
].map(([src,day])=>[new RegExp('\\b(?:'+src+')\\b'),new RegExp(day+'曜')]);
const months=['january|enero|janeiro','february|febrero|fevereiro','march|marzo|marco','april|abril',
  'may|mayo|maio','june|junio|junho','july|julio|julho','august|agosto','september|septiembre|setembro',
  'october|octubre|outubro','november|noviembre|novembro','december|diciembre|dezembro']
  .map((name,i)=>[new RegExp('\\b(?:in|on|by|en|em|de|desde|until) (?:'+name+')\\b'),new RegExp('(?<!\\d)'+(i+1)+'月')]);
const units=[
  ['people','people|participants?|participantes?|(?:sign language )?interpreters?|students?|personas?|pessoas?|interpretes?|estudiantes?|alunos?','名|人'],
  ['school','schools?|escuelas?|escolas?|colegios?','校'],
  ['town','cities|municipalities|municipios|ciudades|cidades','市町村|自治体|都市'],
  ['time','hours?|horas?','時間'],
  ['day','days?|dias?','日間'],
  ['classes','(?:sign language )?(?:classes|workshops?)|talleres|oficinas','回'],
  ['distance','miles?|millas?|milhas?','マイル'],
  ['distance','km|kilometers?|kilometros?','キロメートル|km'],
  ['money','dollars?|dolares','ドル']
].map(([name,source,target])=>[name,new RegExp('(\\d+) (?:'+source+')\\b','g'),new RegExp('(\\d+)(?:'+target+')','g')]);

function quantityIssue(x,y){
  if(!/\d/.test(x+y))return;
  const digits=s=>s.match(/\d+/g)??[];
  const assigned=[];
  for(const [,source,target] of units){
    const a=[...x.matchAll(source)].map(m=>m[1]).sort();
    const b=[...y.matchAll(target)].map(m=>m[1]).sort();
    if(a.join('/')!==b.join('/'))return 'unit';
    assigned.push(...a);
  }
  // Only accept a reordered quantity when every number has an explicit,
  // unique matching unit. Never reassociate two amounts with the same unit.
  if(digits(x).join('/')!==digits(y).join('/')&&
     (assigned.length!==digits(x).length||assigned.length!==digits(y).length||
      units.some(([,re])=>[...x.matchAll(re)].length>1)))return 'quantity';
  for(const [src,ja] of [
    [/\b(?:at least|al menos|pelo menos)\b/,/以上|少なくとも/],
    [/\b(?:at most|up to|no more than|hasta|ate)\b/,/以下|最大|まで/],
    [/\b(?:(?<!no )more than|mas de|mais de)\b/,/超|より多/],
    [/\b(?:less than|fewer than|menos de)\b/,/未満|より少/],
    [/\b(?:about|approximately|alrededor de|cerca de)\s+\d/,/約\d|およそ/],
  ])if(src.test(x)!==ja.test(y))return 'bound';
}

function clauseIssue(source,target){
  if(gamesIssue(source,target))return 'games';
  const schedule=scheduleIssue(source,target);
  if(schedule)return schedule;
  let x=fold(source);
  let y=target.normalize('NFKC').replace(/\s+/g,'');
  if(!x||/[\p{Script=Han}\p{Script=Hangul}]/u.test(source)){
    if(measures(source,target))return;
    if((source.normalize('NFKC').match(/\d+/g)??[]).join('/')!==(y.match(/\d+/g)??[]).join('/'))return 'quantity';
    return;
  }
  if(/\b(?:lengua|ayuntamiento|ciudad)\b/.test(x))
    x=x.replace(/\b(dos|tres|cuatro|cinco) (?=talleres|clases|horas|personas|dias|escuelas)/g,
      (_,word)=>({dos:2,tres:3,cuatro:4,cinco:5})[word]+' ');
  // Attach role to the preposition and particle, not to token order alone.
  for(const [src,ja] of roles){
    const s=src.exec(x),j=ja.exec(y);
    if(s&&!j)return 'participant';
    if(!s||!j)continue;
    const before=x.slice(0,s.index),after=x.slice(s.index+s[0].length);
    const tail=y.slice(j.index+j[0].length);
    if(!(before==='a '&&/^ (?:oferece|inicia|abre)\b/.test(after))&&/\b(?:to|for|para|a) (?:the |los |las |os |as )?$/.test(before)&&/^(?:が|は|から)/.test(tail))return 'direction';
    if(/^ (?:offers?|provides?|gives?|launches?|opens?|adds?|teaches?|ofrece|oferece|inicia|abre)\b/.test(after)&&
       /^(?:に|向け|へ|を対象|が対象|のため)/.test(tail))return 'direction';
  }
  for(const [k,s,j] of attributes)if(s.test(x)!==j.test(y))return k;
  if(days.some(([s,j])=>s.test(x)!==j.test(y)))return 'weekday';
  if(/\bby (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/.test(x)&&!/曜(?:日)?まで/.test(y))return 'deadline';
  for(const [m,j] of months)if(m.test(x)){
    if(!j.test(y))return 'month';
    y=y.replace(j,'月');
  }
  if(/\b(?:won|wins|winner|campeon|campeao)\b/.test(x)&&/準優勝|敗退|敗北|負け/.test(y))return 'result';
  if(/\b(?:adds?|opens?|provides?|launches?|introduces?|gives?|expands?|inicia|adiciona|incorpora)\b/.test(x)&&
      /終了|閉幕|廃止|中止|撤回|削除|縮小|見送り|取りやめ|取り消し|制限/.test(y))return 'phase';
  if(/\b(?:announces?|announced|anuncia)\b/.test(x)&&
      /(?:開始|開催|実施|導入)(?:した|しました|済み)/.test(y)&&!/発表|公表|告知/.test(y))return 'phase';
  if(/\b(?:now|currently|already|ahora|actualmente|agora|atualmente)\b/.test(x)&&/今後|予定|将来|これから/.test(y))return 'phase';
  if(/\b(?:sign language|lengua de (?:senas|signos)|libras)\b/.test(x)&&
      !/手話|Libras|ASL|BSL|Auslan/i.test(y))return 'language';
  if(/\b(?:captions?|subtitles?|subtitulos|legendas)\b/.test(x)&&!/字幕|キャプション/.test(y))return 'captions';
  if(/\b(?:videos?|films?|peliculas?|filmes?)\b/.test(x)&&!/動画|映像|映画|ビデオ|フィルム/.test(y))return 'medium';
  if(measures(source,target)?.kind==='term')return;
  return quantityIssue(x,y);
}

export function detailIssue(source,target){
  const a=clauses(source),b=clauses(target);
  if(!a.length||a.length!==b.length||a.length>3)return 'unaligned';
  for(let i=0;i<a.length;i++){
    const issue=clauseIssue(a[i],b[i]);
    if(issue)return issue;
  }
  return null;
}
