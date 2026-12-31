import {eventIdentity,fold,phaseOf} from './world-events.mjs';
import {detailIssue} from './world-meaning.mjs';
import {journal} from './world-journals.mjs';
import {journalFactIssue,publicAction,actionUnits} from './world-action-facts.mjs';
import {clauses} from './world-context.mjs';
import {company,city,state,federation,institution} from './world-institutions.mjs';

// Additional vetoes only. The complete original and translation must still
// pass both privacy predictions, bidirectional entailment and directReview.
const critical=[
  ['coverage',/\b(?:all|every|todos os|todas as|todos los|todas las)\b/,/すべて|全て|全(?:国|市|自治体|域|校|\d)|全体|あらゆる/],
  ['cost',/\b(?:free|gratuito|gratuita|gratis|sem custo|sin costo)\b/,/無料|無償/],
  ['modality',/\b(?:online|virtual|en linea)\b/,/オンライン/],
  ['interpreter',/\b(?:interpreters?|interpretes?|interpreting|interpretation|interpretacion|interpretacao)\b/,/通訳/],
  ['training',/\b(?:courses?|training|trains(?= (?:\d+ )?(?:sign language )?(?:interpreters?|students?|teachers?)\b)|cursos?|capacitacion|capacitacao|workshops?|taller(?:es)?|oficinas?|classes)\b/,/講座|講習|研修|訓練|コース|トレーニング|養成|ワークショップ|教室/],
  ['registration',/\b(?:registration|inscripcion(?:es)?|inscricoes)\b/,/登録|申込|申し込|募集|受付開始/],
  ['braille',/\bbraille\b/,/点字/],
];
const denial=/\b(?:not|instead|without|never|nao|sem|sin|ningun|desmiente|denies|cancel\w*|suspend\w*|adiad\w*|postpon\w*)\b/;
const uncertain=/\b(?:will|plans?|proposal|proposes|planeja|previsto|propone|seran?|tera|terao|podra|podera|pretende|debera|devera|preve|incorporara)\b/;
const negJa=/ない|なかった|なく|せず|さず|にくい|ません|ではな|じゃな|でなく|代わり|取り消|撤回|中止|していな|延期|見送|否定|廃止/;
const futureJa=/予定|計画|今後|検討|方針|見込|将来|目指|これから|見通し|可能性|かもしれ|開始へ/;
const institutionalStage=/導入した|導入しました|導入済|導入してい|開始した|開始しました|始めた|始めました|提供中|提供してい|利用できるようにな|利用可能にな|拡大した|広がった|行き渡った|届いた|着用してい|着用を開始|使ってい/;

export function pairIssue(t,ja){
  const x=fold(t);
  if(denial.test(x)||negJa.test(ja))return 'polarity';
  if(uncertain.test(x)||futureJa.test(ja))return 'phase';
  if(x&&!/[\p{Script=Han}\p{Script=Hangul}]/u.test(t)){
    if((phaseOf(x)==='approved')!==/承認|可決|批准/.test(ja)||
       (phaseOf(x)==='completed')!==/終了した|完了した|修了した/.test(ja))return 'phase';
    if(/\b(?:city council|municipality|city|prefeitura) (?:opens|launches|adds|offers|provides|ofrece|oferece|inicia|abre)\b/.test(x)&&
       /(?:市議会|委員会|自治体|市)(?:が対象|を対象|に対し|に提供|向け|のために)/.test(ja))return 'direction';
    for(const [k,s,j] of critical){
      if(k==='interpreter'&&/^central de libras\b/.test(x))continue;
      const source=k==='training'?x.replace(/\bsign language class\b/g,'sign language classes'):
        k==='coverage'?x.replace(/\bevery (?=day\b|week\b|month\b|year\b)/g,''):x;
      if(s.test(source)!==j.test(ja))return k;
    }
  }
  return detailIssue(t,ja);
}

// Parse source and target independently. For service expansions the number
// must modify the beneficiary, not staff, cases or the provider. For courses
// the city/state and the kind of course must be explicit on both sides.
export function sourceFacts(a){
  const t=fold(a.originalTitle), e=eventIdentity(a);
  const actor= a.sourceUrl===state&&/\b(?:minas gerais|mineiros|governo de minas)\b/.test(t)?'mg':
    a.sourceUrl===city&&/\bsan rafael\b/.test(t)?'san-rafael':
    a.sourceUrl===company&&/^e distribucion /.test(t)?'edistribucion':
    a.sourceUrl===federation&&/^(?:wfd|world federation of the deaf) /.test(t)?'wfd':null;
  if(!actor||phaseOf(t)!=='active'||uncertain.test(t)||denial.test(t))return;
  if(actor==='mg'&&e?.kind==='minas-statewide-interpreting'&&
     /^central de libras (?:chega|estende atendimento) a todos os 853 municipios (?:mineiros|de minas gerais)(?: saiba como funciona o atendimento)?$/.test(t))
    return {actor,action:'extend',object:'libras-centre',recipient:'municipalities',scope:'all',count:853,
      guide:t.includes('saiba como funciona o atendimento')};
  if(actor==='san-rafael'&&e?.kind==='san-rafael-inspectors-uniform'&&
     /\binspectores municipales (?:ya )?utilizan (?:sus )?remeras con braille y lengua de senas\b/.test(t))
    return {actor,action:'wear',object:'braille-sign-shirts',recipient:'inspectors',streets:t.includes('en las calles')};
  if(actor==='edistribucion'&&e?.kind==='edistribucion-customer-service'&&
     /^e distribucion (?:ha incorporado|incorpora) la lengua de signos a sus canales de atencion (?:para facilitar la comunicacion con|para) (?:las )?personas sordas$/.test(t))
    return {actor,action:'introduce',object:'sign-service',recipient:'deaf-customers',purpose:t.includes('facilitar la comunicacion')};
  if(/^(?:san rafael|governo de minas gerais|e distribucion|wfd|world federation of the deaf) (?:inicia|comienza|launches|starts) (?:un |um |a )?(?:curso de (?:libras|lengua de senas|lengua de signos)|sign language course)$/.test(t))
    return {actor,action:'start',object:/\blibras\b/.test(t)?'libras-course':'sign-course'};
}

export function targetFacts(text){
  const t=text.normalize('NFKC').replace(/ /g,'');
  if(negJa.test(t)||futureJa.test(t)||!institutionalStage.test(t)||
     /一部|限定|のみ|だけ|未満|以上|以下|約\d|およそ|ほぼ|以外|逆に|予定|中断|反対|求め|必要|受けて|先行|試験的|に対して|によって|無関係|[〇一二三四五六七八九十百千]年/.test(t))return;
  const entities=[['mg',/ミナス(?:・)?ジェライス州/],['san-rafael',/サン・?ラファエル市?/],
    ['edistribucion',/e-distribución/i],['wfd',/世界ろう連盟|世界ろう者連盟|WFD/]];
  const actors=entities.filter(([,re])=>re.test(t));
  if(actors.length!==1)return;
  const [[actor,re]]=actors;
  if(t.match(new RegExp(re.source,'gi')).length!==1)return;
  if(actor==='mg'&&/ブラジル手話(?:通訳)?センター|Libras(?:通訳)?センター/.test(t)){
    if(!/ミナス・?ジェライス州(?:内)?(?:の)?全853(?:市町村|自治体)(?:に|で|へ|を対象に)/.test(t)||
       !/(?:通訳)?センター(?:の(?:サービス|対応|支援|利用|対象地域))?(?:が|は|を|のサービスを)/.test(t)||
       !/拡大した|広がった|行き渡った|届いた|利用(?:できるよう|可能)にな/.test(t)||
       /センター(?:に|へ)|(?:市町村|自治体)(?:が|は)|\d{1,4}人|広がったが|市町村から|自治体から|(?<!州)州外/.test(t))return;
    return {actor,action:'extend',object:'libras-centre',recipient:'municipalities',scope:'all',count:853,
      guide:/仕組み|利用方法|使い方|利用の流れ/.test(t)};
  }
  if(actor==='san-rafael'&&/市(?:の)?(?:検査官|監視員|監査官|取締員)(?:が|は)/.test(t)&&
     /(?:点字と手話|手話と点字).{0,15}(?:Tシャツ|シャツ)を着用(?:してい|し始めた)/.test(t))
    return {actor,action:'wear',object:'braille-sign-shirts',recipient:'inspectors',streets:/路上|街頭|通り/.test(t)};
  if(actor==='edistribucion'&&/^e-distribución(?:は|が)/i.test(t)&&
     /(?:ろう者|聴覚障害者)(?:と|に|向け)/.test(t)&&
     /(?:顧客対応|お客様|顧客サービス)(?:の)?(?:窓口|チャネル|チャンネル)に手話(?:対応|サービス)?を導入(?:した|済み|しました|している)[。!！]?$/.test(t))
    return {actor,action:'introduce',object:'sign-service',recipient:'deaf-customers',purpose:/コミュニケーション.{1,6}(?:円滑|容易)|意思疎通.{1,5}(?:円滑|容易)/.test(t)};
  if(new RegExp('^(?:'+re.source+')(?:政府)?(?:が|は)(?:ブラジル)?手話(?:の)?(?:講座|コース)を(?:開始した|始めた|開始しました)[。]?$').test(t))
    return {actor,action:'start',object:t.includes('ブラジル')?'libras-course':'sign-course'};
}

export function factIssue(a,ja){
  const sources=clauses(a.originalTitle),targets=clauses(ja);
  if(!sources.length||sources.length!==targets.length||sources.length>3)return 'unaligned';
  for(const [i,source] of sources.entries()){
    const target=targets[i],fact=publicAction(source,target);
    const units=actionUnits(source,target);
    if(units)return units;
    if(fact?.issue&&fact.issue!=='incomplete')return fact.issue;
    if(journal(a)){
      const problem=journalFactIssue(source,target);
      if(problem)return problem;
    }
  }
  if(journal(a)){
    // These desks use their own language-specific action and attribute
    // checks. Preserve generic polarity and phase vetoes on the full text.
    if(denial.test(fold(a.originalTitle))||negJa.test(ja))return 'polarity';
    if(uncertain.test(fold(a.originalTitle))||futureJa.test(ja))return 'phase';
    return detailIssue(a.originalTitle,ja)??null;
  }
  const issue=pairIssue(a.originalTitle,ja);
  if(issue||!institution(a))return issue;
  const source=sourceFacts(a);
  if(!source)return 'unsupported';
  const target=targetFacts(ja);
  if(!target)return 'direction';
  for(const key of new Set([...Object.keys(source),...Object.keys(target)]))
    if(source[key]!==target[key])return key;
  return null;
}
