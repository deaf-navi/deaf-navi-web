import {civilYear,gamesIssue,targetGames,ministry,measures} from './world-measures.mjs';
import {alignedCondition,forModality} from './world-conditions.mjs';
import {pairedCount,quotedLabel,quotesAgree} from './world-evidence.mjs';
import {contextAudit} from './world-context.mjs';
export {contextPolicy} from './world-context.mjs';
import {SOURCE_GROUPS} from './world-major-sources.mjs';
import {flags,role} from '../../ops/world/filters.mjs';
import {translationReviewReason,polishJapaneseWithSource} from './world-translation.mjs';

// Extra media must be in the independently maintained major-media catalogue.
// These lookups never trust the display name, a suffix match or queue history.
const media = new Set(SOURCE_GROUPS.flatMap(g=>g.sources.map(([host])=>host)));
export function catalogueSource(a) {
  if(!['major-media','major-media-fresh','regional-fresh','regional-multilingual'].includes(a.sourceMode))return false;
  let host;
  try{host=new URL(a.sourceUrl).hostname.replace(/^www\./,'');}catch{return false;}
  return media.has(host);
}

// OEM's regional editions share one publishing origin. Only fresh reporting
// on public sign-language education/access qualifies for the local checks.
// Do not extend the broad media catalogue, feeds or any external sharing list.
export function educationDesk(a){
  if(!['https://oem.com.mx','https://oem.com.mx/'].includes(a.sourceUrl)||
     !['regional-fresh','major-media-fresh'].includes(a.sourceMode)||
     !['accessibility','education'].includes(a.topic))return false;
  const t=a.originalTitle;
  return !textReason(t) && publicHeadline(t) &&
    /\blengua de señas\b/iu.test(t) &&
    /\b(?:enseñanza|educación|capacitación|cursos?|talleres?|aprendizaje|formación|clases|escuelas?|universidad)\b/iu.test(t) &&
    !/\b(?:sin|ni|niega|cancel\p{L}*|suspend\p{L}*|denuncia\p{L}*|podría|busca|propone|proyecta|debería|persona|estudiante|alumn[oa]|niñ[oa]|mujer|hombre|joven|víctima|maestr[ao]|docente|rector\p{L}*|director\p{L}*|alcald\p{L}*|diputad\p{L}*|enferm\p{L}*|diagnóstic\p{L}*|salud|sordera|clínic\p{L}*|médic\p{L}*|tratamiento\p{L}*)\b/iu.test(t);
}

export function deskTranslation(t,ja){
  // Preserve sign language variety, inclusion and institutional abbreviations.
  const tokens=s=>s.match(/(?<![A-Za-z])[A-Z]{2,}[A-Za-z]*(?![A-Za-z])/g)??[];
  return /\blengua de señas mexicana\b/iu.test(t)===/メキシコ(?:の)?手話/u.test(ja) &&
    /\binclusión\b/iu.test(t)===/包摂|インクルージョン/u.test(ja) &&
    tokens(t).join(' ')===tokens(ja).join(' ');
}

export function contextReason(original,ja,review){
  return contextAudit(original,ja,review).reason;
}

const format=/[\p{C}\p{N}<>|@#"“”‘’「」【】《》/\\%$+!?？]|(?:https?|www)\b|[a-z]\.[a-z]/iu;
const medical=/\b(?:health\w*|medic\w*|caregiver\w*|audiolog\w*|surger\w*|treat\w*|therap\w*|screening|clinic\w*|healing|cancer|disease\w*|tests?|doses?|drug\w*|vaccin\w*|deafness|diagnos\w*|pregnan\w*|implant\w*|chemo\w*|illness\w*|mental|tinnitus|syndrome|blood|genetic\w*|hiv|hearing (?:aids?|loss)|hospital\w*|patient\w*|pharma\w*|surdité|salud|tratamiento|saúde|médic\w*|paciente\w*)\b|診療|病|疾患|患者|療|手術|薬|検査|治療|医師|外来|通院|入院|服用|補聴|診断|症|予防|接種|人工内耳|ワクチン|がん|妊娠|感染|保健|耳鳴|聴力|失聴|発症|受診|精神|心理|健康|メンタル|确诊|医院|听力损失|의료|진단|치료|건강|환자|병원|질환/iu;
const privateText=/\b(?:private|personal|mr|mrs|ms|professor|dr|famil\w*|father|mother|parent|son|daughter|mom|dad|brother|sister|wife|husband|child|student|pupil|girl|boy|baby|teen\w*|minor|teacher|interview\w*|actor|man|woman|individual|player|athlete|his|her|she|he|i|my|me|our|surviv\w*|victim\w*|suspect\w*|arrest\w*|died|death|crime|murder\w*|accus\w*|missing|police|minister|mayor|director|chairman|president|profile|journey|story|named|address|contact|e-?mail|by|fami\w*|hijo|hija|niñ[oa]|menino|menina|professora?)\b|個人|家族|親子|母親|父親|さん|くん|ちゃん|先生|氏|選手(?!権|団)|会長|議員|市長|代表者|教師|教員|校長|社長|少年|少女|男性|女性|男児|女児|容疑|死亡|被害|被告|逮捕|行方不明|暴行|差別事件|容疑者|自宅|住所|連絡|メール|電話番号|取材|一人|ひとり|唯一|インタビュー|被捕|嫌疑|某|가족|아들|아버지|어머니|배우|사연|유일/iu;
const uncertain=/\b(?:no|not|never|without|may|might|can|could|would|should|will|if|den\w{1,4}|against|before|after|until|instead|nor|but|must|propose\w*|plan\w*|alleg\w*|cancel\w*|stop\w*|delay\w*|end[s]?|reject\w*|ban\w*|refus\w*|fail\w*|sin|não|pas|sans|ne|nunca|sem|ni|contra)\b|n't\b|\bto (?:open|introduce|offer|launch|add|provide|begin|start)\b|未|中止|取り消|取りやめ|延期|予定|検討|計画|方針|見通し|かも|拒否|疑い|停止|反対|中断|否決|廃止|終了|禁止|削減|謝罪|打ち切|打切|取り止|中断|とみられ|と見られ|模様|可能性|とされ|らしい|かもしれ|(?:し|でき|れ|ら|け|てい|く)ない|され[るた]|せず|ません|(?:か|へ)[。]?$|취소|예정|계획|부결|삭감|사과|요구|取消|否認|否定/iu;
export function textReason(text){
  if(typeof text!=='string'||!text||text.length>180||text.trim()!==text||text!==text.normalize('NFC'))return 'format';
  const quote=quotedLabel(text);
  if(quote===false)return 'format';
  const s=(quote?.plain??text).normalize('NFKC').replace(/(?<=\p{Script=Latin})’(?=\p{Script=Latin})/gu,"'");
  if(format.test(s)) return 'format';
  if(medical.test(s)) return 'medical';
  if(privateText.test(s)) return 'personal';
  if(uncertain.test(s)) return 'qualification';
  return null;
}

// Check critical attributes and known actors, never require token coverage.
// Novel words are handled by the independent contextual models.
const signals=[
  [/\b(?:japanese sign language|jsl)\b/iu,/日本手話|JSL/u],
  [/\b(?:american sign language|asl)\b/iu,/アメリカ手話|米国手話|ASL/u],
  [/\b(?:british sign language|bsl)\b/iu,/イギリス手話|英国手話|BSL/u],
  [/\b(?:legislation|ordinance|laws?|bills?|statute)\b|条例|조례/iu,/条例|法律|法案|立法|法令/u],
  [/\b(?:online|virtual|en línea)\b|온라인|線上/iu,/オンライン/],
  [/\b(?:free|gratuit[oa]?s?)\b|무료|免費/iu,/無料|無償/],
  [/\b(?:sign languages?|asl|bsl|auslan|libras|lengua de (?:señas|signos)|língua (?:brasileira )?de sinais|langue des signes|gebärdensprache)\b|수어|수화|手語|手语/iu,/手話|ASL|BSL|Libras|Auslan/iu],
  [/\b(?:subtitl(?:es?|ing)|captions?|captioning|legendas|subtítulos|sous-titres|untertitel)\b|자막|字幕/iu,/字幕|キャプション/],
  [/\b(?:deaflympics|deflympics)\b|데플림픽|聽障奧運/iu,targetGames],
];
const community=/\b(?:deaf|hard of hearing|hearing impaired|sord[oa]s?|surd[oa]s?|sourds?|sordi)\b|농인|농아|청각장애|聽障|聽損|聾|听障|聋/iu;
const domain=/ろう|難聴|聴覚|耳が聞こ|聾|デフ|聞こえ|きこえ/u;
const institutions=[
  [/\b(?:library|libraries|biblioteca[s]?|bibliothèque|bibliothek)\b|도서관|圖書館/iu,/図書館/],
  [/\b(?:universit(?:y|ies|é)|universidad|universidade)\b|대학|大學/iu,/大学/],
  [/\b(?:museum[s]?|art galler(?:y|ies)|museo|museu|musée)\b|박물관|博物館/iu,/博物館|美術館/],
  [/\b(?:school[s]?|escuela|escola)\b|학교|學校/iu,/学校/],
  [/\b(?:council|committee|assembly|board|legislature|parliament)\b|의회|議會/iu,/議会|委員会|評議会/],
  [/\b(?:association|asociación|associação|federation|federación|federação|fédération)\b|협회|協會/iu,/協会|連盟|団体/]
];
const publicTopic=/\b(?:city|cities|municipal\w*|public|government|national|assembl(?:y|ies)|board|legislat\w*|ordinances?|inclusion|rights|campaigns?|publications?|apps?|department|parliament|ministry|state|law|rights|accessibility|festival\w*|tournament\w*|championship\w*|deaflympics|teams?|sports?|games|program\w*|courses?|classes|workshops?|services?|students|interpreters?|communications?|access|universities|curriculum|training|performance[s]?|arts?|awareness|cultural|culture|leagues?|champions?|competition[s]?|concert[s]?|exhibition[s]?|digital|platform[s]?|software|project[s]?|transportation|policy|programming|conference\w*|events?|education|technology|community|initiative\w*|broadcast\w*|television|cinema\w*|theatre|theater|transport|schools?|institut\w*|programas?|cursos?|festival|comunidad|educación|comunidade|prefeitura|acessibilidade|accesibilidad|servicios?|serviços?|intérpretes?|inclusión|inclusão|educação|congreso|congresso|atendimento|formação|capacitação|oficinas?|talleres|campeonato[s]?)\b|\b(?:kurse?|sprachkurse?|veranstaltungen|bibliothek|cours|ateliers?|services|municipalité)\b|공공|시립|학교|대회|서비스|市立|公共|教育|服務|比賽/iu;

export function publicHeadline(original,captioned=false){
  return (captioned||community.test(original)||signals.slice(-3).some(([s])=>s.test(original))) &&
    (institutions.some(([s])=>s.test(original))||publicTopic.test(original)||/\b(?:canales de atención|central de libras)\b/i.test(original));
}

// Desk-specific actor and topic recognition is used only on the verified
// paired path. Keep the role and direction checks for every matched actor.
const journalActors=[
  /bibliothek|kirjasto|библиотек/iu,/universität|yliopisto|университет/iu,/museo|музе/iu,
  /schule|koulu|школ/iu,/stadtrat|kaupunginvaltuusto|городской совет/iu,
  /verband|verein|liitto|yhdistys|федераци|ассоциаци|общество/iu
];
function journalSubject(t){
  return journalActors.some(r=>r.test(t))||
    /(?:kurs|veranstaltung|festival|bildung|stadt|führung|субтитр|opastuk|opetus|kurss|kaupunki|palvelu|мероприят|фестивал|обучен|курс|экскурси|город|услуг)/iu.test(t);
}

export function directReview(original,ja,matchedNumber,journal=false){
  // The caller bound a single event year or municipal coverage count to
  // the publisher, URL, source and target. Keep full strings for semantics.
  const check=alignedCondition(original,ja);
  if(!quotesAgree(original,ja))return 'format';
  if(gamesIssue(original,ja))return 'meaning';
  if(journal&&(/^Минкультуры /u.test(original)||/^(?:文化省|ミンクルティル)[はが]/u.test(ja))&&ministry(original,ja)!=='文化省')return 'role';
  if(journal)matchedNumber??=civilYear(original,ja);
  matchedNumber??=check.number??pairedCount(original,ja);
  const rate=measures(original,ja)?.kind==='rate';
  const plain=s=>rate?s.normalize('NFKC').replace(/\d+%|[1-9](?=割)/gu,''):matchedNumber?s.replace(matchedNumber,''):s;
  const latin=matchedNumber||rate?plain(original).trimEnd():original, japanese=plain(ja);
  const concern=textReason(check.request?latin.replace(/\bby request\b/i,'on request'):forModality(latin,check))??textReason(japanese);
  if(concern)return concern;
  const cyrillic=journal&&/^[\p{Script=Cyrillic}\p{M} \p{P}]+$/u.test(latin);
  if(!cyrillic&&!/^[\p{Script=Latin}\p{Script=Han}\p{Script=Hangul}\p{M} \p{P}]+$/u.test(latin)||
     !/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々・ \p{Script=Latin}\p{P}]+$/u.test(japanese))return 'format';
  if(!publicHeadline(original,check.captioned)&&!(journal&&journalSubject(original)))return 'topic';
  // A colon is only a common section separator when retained on both sides;
  // never accept quoted speech, arbitrary URLs, or a changed label.
  if(/[:：]/u.test(original+ja)&&
     !([original,ja].every(s=>/^[^:：]{3,80}[:：][^:：]{4,}$/u.test(s))&&
       /\b(?:app|technology|software|accessibility|legislation|education|services?)\b/iu.test(original)&&
       /アプリ|技術|ソフト|アクセシビリティ|立法|教育|サービス/u.test(ja)))return 'format';
  if(/要求/.test(ja)&&!(/\b(?:demand[s]?|demanding|exigir|exigen)\b/iu.test(original)&&
      /\b(?:association|federation|federación|federação|fédération)\b/iu.test(original)&&/協会|連盟/.test(ja)))return 'qualification';
  if(community.test(original)&&!domain.test(ja))return 'meaning';
  const source=check.captioned?original.replace(/\bcaptioned\b/i,'captions'):original;
  if(signals.some(([s,j],i)=>{
    const additional=journal&&(i===4&&/онлайн|verkossa/iu.test(source)||
      i===5&&/kostenlos|бесплат|maksuto|maksutt/iu.test(source)||
      i===6&&/gebärdensprach|жестов\p{L}* язык|ржя|viittomakiel|(?<!\p{L})(?:ögs|dgs)(?!\p{L})/iu.test(source)||
      i===7&&/субтитр|tekstity/iu.test(source));
    return (s.test(source)||additional)!==j.test(ja);
  }))return 'meaning';
  const actors=institutions.filter(([s],i)=>s.test(original)||journal&&journalActors[i].test(original));
  if((actors.length>1&&!check.two)||institutions.some(([s,j],i)=>
     (s.test(original)||journal&&journalActors[i].test(original))!==j.test(ja)))return 'role';
  if(actors.length&&!check.two){
    const match=actors[0][1].exec(ja);
    const suffix=ja.slice(match.index+match[0].length);
    if(/^(?:を|に対し|向け)/u.test(suffix)||/^(?:が|は)/u.test(suffix)&&/\b(?:for|at|from|in) (?:the )?(?:library|university|museum|school)\b/i.test(original))return 'role';
  }
  if(translationReviewReason(original,ja)||flags(original,ja).length||
      !role({original,translated:{text:ja}},'translated')||polishJapaneseWithSource(original,ja)!==ja)return 'quality';
  return null;
}
