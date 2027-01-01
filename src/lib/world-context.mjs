import {ministry} from './world-measures.mjs';
import {releaseHash} from './world-release.mjs';

import {entitySupport,quantityType,pairedRole,pairedCount} from './world-evidence.mjs';
import {publicNotice} from './world-notices.mjs';
import {publicAction} from './world-action-facts.mjs';

export const contextPolicy='context-4';
// Explicit clinical content remains ineligible even where contextual models
// favour a community topic. Test the entire original and Japanese draft.
export function clinicalText(t){
  return /(?:krankenhaus|ärzt|behandlung|therapie|implantat|diagnos|patienten|klinik|medizin|erkrankung|hörgerät|operationen|potila|tervey|sairaal|lääk|leikkaus|kuulolaite|kuntoutu|диагноз|пациент|лечени|врач|медицин|терапи|больниц|заболеван|имплант|слухов\p{L}* аппарат)|(?<!\p{L})(?:patients?|clinical|clinics?|healthcare|diabetes|medical|medications?|dosage|symptoms?|vaccin\w*|diagnos\w*|surgery|prescription|hearing (?:screening|tests?)|pacientes?|m[eé]dic[oa]s?|s[ií]ntomas?|doen[cç]as?|enfermedades?|tratamientos?|tratamentos?|medicamentos?|consultas? m[eé]dicas?|cirurgias?|rehabilitaci[oó]n|reabilita[cç][aã]o|sant[eé]|maladie|chirurgie)(?!\p{L})|患者|医療|服薬|投薬|処方|薬物|検診|健診|診察|症状|病歴|治療|診断|医薬品|糖尿病|血圧|難病|妊娠|手術|通院|予防接種|ワクチン|リハビリ|병원|진단|치료|환자|手术|診療|病史/iu.test(t.normalize('NFKC'));
}
const valid=(arr,n,min=0,max=10000)=>Array.isArray(arr)&&arr.length===n&&
  Array.from(arr).every(x=>Number.isInteger(x)&&x>=min&&x<=max);

export function clauses(text){
  return text.split(/｜| [—–] |[;；。！？!?]+|\.(?=\s|$)/u).map(s=>s.trim()).filter(Boolean);
}

function meaning([forward,conflict,back,reverseConflict]){
  if(forward+conflict>10001||back+reverseConflict>10001)return 'invalid';
  if(Math.max(conflict,reverseConflict)>800)return 'contradiction';
  if(forward<6000&&back<6000)return 'both';
  if(forward<6000)return 'addition-risk';
  if(back<6000)return 'omission-risk';
  return null;
}

// Diagnostics only. Preserve every alert, including unsupported spans.
// Do not retain any extracted names, text, character ranges or URLs here.
const categories=[
  ['institution',/bibliothek|library|museum|university|universität|kirjasto|библиотека|музей|университет|図書館|博物館|大学|市役所|市議会/giu],
  ['place',/berlin|vienna|wien|helsinki|moscow|москва|ベルリン|ウィーン|ヘルシンキ|モスクワ/giu],
  ['topic',/gebärdensprache|gehörlos|deaflympics|deaf|sign language|dgs|ögs|viittomakieli|kuuro|ржя|жестовый язык|субтитры|手話|ろう者|デフリンピック|字幕/giu],
];
function classifySpans(t,r,i){
  const spans=r.entities?.[i];
  if(!Array.isArray(spans)||spans.length>64||Array.from(t).length!==t.length)return null;
  const counts={institution:0,place:0,topic:0,other:0};
  for(const p of spans){
    let kind='other';
    if(Array.isArray(p)&&p.length===3&&p[2]==='name'&&Number.isInteger(p[0])&&Number.isInteger(p[1])&&
        p[0]>=0&&p[1]>p[0]&&p[1]<=t.length){
      for(const [key,re] of categories){
        if([...t.matchAll(re)].some(m=>m.index<=p[0]&&m.index+m[0].length>=p[1])){kind=key;break;}
      }
    }
    counts[kind]++;
  }
  return counts;
}

function side(r,i,original,ja){
  const s=r.scores.slice(i*4,i*4+4);
  const [health,person]=r.margins.slice(i*2,i*2+2);
  const [care,detail,community]=r.probes.slice(i*3,i*3+3);
  const contrast=r.topicContrast[i];
  const support=s[0]>=1500?entitySupport(original,ja,r,i):null;
  const entity=s[0]>=1500&&!support;
  const medical=health>=0||s[1]>=1200||(health>-150&&s[1]>=700&&s[1]>2*s[3]);
  const individual=person>=0||s[2]>=1500||(person>-150&&s[2]>=800&&s[2]>2*s[3]);
  const specific=Math.max(care,detail)>=6000;
  // An isolated flag is a reason for review, not a clinical finding.
  const clinical=medical||specific;
  const topic=!clinical?null:
    (specific||health>=0&&s[1]>=1200||contrast>=0?'medical-evidence':
      !entity&&!individual&&r.topicContrast.every(v=>v<0)&&Math.max(care,detail)<1200&&
      Math.max(community,s[3])>Math.max(care,detail)?'public-conflict':'uncertain');
  return {entity,individual,clinical,topic,quantity:quantityType(i?ja:original),support,
    spans:classifySpans(i?ja:original,r,i),raw:{entity:s[0]>=1500,individual,clinical}};
}

// A matched public service can explain a *single* ambiguous token group or
// a weak category margin. Never alter the stored inference or the original
// sentences. Undecoded entity spans, mixed alarms and clinical facts veto.
function serviceBoundary(sides,r,t,j){
  const fact=publicAction(t,j);
  if(!fact||fact.issue||clinicalText(t)||clinicalText(j)||
     !valid(r.expanded,4,-20000,20000)||r.expanded.some(n=>n>=0)||
     r.topicContrast.some(n=>n>=0)||sides.some(x=>x.individual||x.support)||
     !Array.isArray(r.entities)||r.entities.length!==2||
     sides.filter(s=>s.entity||s.clinical).length!==1)return;
  for(let i=0;i<2;i++){
    const spans=r.entities[i];
    if(!Array.isArray(spans)||spans.length>24||(!sides[i].entity&&spans.length)||
       Math.max(...r.probes.slice(i*3,i*3+2))>=1200||
       r.scores[i*4+1]>=700||r.margins[i*2]>=150||r.margins[i*2+1]>=0)return;
  }
  const i=sides.findIndex(s=>s.entity||s.clinical),s=sides[i];
  if(s.entity&&!s.clinical){
    // Only a common institutional noun as the actor. No proper name slot.
    const spans=r.entities[i];
    if(!spans.length||!spans.every(p=>Array.isArray(p)&&p.length===3&&p[2]==='name'&&
       Number.isInteger(p[0])&&Number.isInteger(p[1])&&p[0]>=fact.starts[i]&&p[0]<p[1]&&p[1]<=fact.ends[i]))return;
    s.entity=false;
    s.support='public-institution';
  }else if(s.clinical&&!s.entity&&r.margins[i*2]>=0){
    s.clinical=false;
    s.topic='verified-public-service';
  }
}

// Only an isolated, weak boundary signal is eligible for a second opinion.
// Require independent public evidence on BOTH sides and an exact public form.
function boundary(sides,r,t,j){
  if(!valid(r.expanded,4,-20000,20000)||r.topicContrast.some(v=>v>=0)||
     sides.some(s=>s.entity||s.individual||s.support)||sides.filter(s=>s.clinical).length!==1||
     clinicalText(t)||clinicalText(j)||!(publicNotice(t)===j||pairedRole(t,j)||pairedCount(t,j)))return;
  for(let i=0;i<2;i++){
    const [care,detail,publicScore]=r.probes.slice(i*3,i*3+3);
    if(Math.max(care,detail)>=1200||publicScore<=Math.max(care,detail)||
       r.expanded[i*2]>-150||r.expanded[i*2+1]>=0)return;
  }
  const i=sides.findIndex(s=>s.clinical);
  const h=r.margins[i*2], m=r.scores[i*4+1];
  if(h<0&&h>-150&&m>=700&&m<1200&&m>2*r.scores[i*4+3]){
    sides[i].clinical=false;
    sides[i].topic='verified-public-boundary';
  }
}

// Only the isolated worker can produce these values. A better retrieval
// rank cannot overrule a privacy veto, a contradictory clause or a number.
function verifiedMeaning(r,original,ja,full,findings){
  const x=r.alignment;
  if(x===undefined)return full;
  if(!x||x.version!=='labse-fp32-1'||x.id!==r.id||typeof x.e5!=='boolean'||
     !Number.isInteger(x.count)||x.count<2||x.count>600||x.rank!==1||
     !Number.isInteger(x.score)||Math.abs(x.score)>10000||
     !Number.isInteger(x.lead)||x.lead<=0||x.lead>20000||
     !valid(x.full,4)||!Array.isArray(x.parts)||x.parts.length!==r.parts.length||
     !Array.from(x.parts).every(v=>valid(v,4)))return 'unverified';
  const other=[x.full,...x.parts].map(meaning);
  if(other.includes('invalid')||other.includes('contradiction'))return 'conflict';
  if(full==='invalid'||full==='contradiction'||findings.some(Boolean))return full;
  if(!full&&x.e5)return null;
  // Extra evidence is needed to accept a change of source or a low
  // entailment score. Keep every number, not just the set of digits.
  const units=s=>s.normalize('NFKC').match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu)?.join('|')??'';
  if(other.some(Boolean)||x.score<6500||x.lead<500||units(original)!==units(ja))return full??'unconfirmed';
  return null;
}

// Compute both privacy decisions and every meaning check before choosing
// the blocking reason. This function is also used by the private audit.
function ministryBoundary(sides,r,t,j,a){
  if(a?.sourceMode!=='official-feed'||a.sourceUrl!=='https://voginfo.ru/'||a.originalTitle!==t||
     sides[0].raw.entity||!sides[1].entity||sides.some(x=>x.individual||x.clinical||x.support)||
     clinicalText(t)||clinicalText(j)||!valid(r.expanded,4,-20000,20000)||r.expanded.some(v=>v>=0)||
     r.margins.some(v=>v>=0)||r.topicContrast.some(v=>v>=0)||
     !Array.isArray(r.entities)||r.entities.length!==2||!Array.isArray(r.entities[0])||r.entities[0].length)return;
  const actor=ministry(t,j);
  const spans=r.entities[1];
  if(!actor||!Array.isArray(spans)||!spans.length||spans.length>actor.length||
     !spans.every((p,i)=>Array.isArray(p)&&p.length===3&&p[2]==='name'&&Number.isInteger(p[0])&&
       Number.isInteger(p[1])&&p[0]>=(i?spans[i-1][1]:0)&&p[0]<p[1]&&p[1]<=actor.length))return;
  sides[1].entity=false;
  sides[1].support='public-ministry';
}

export function contextAudit(original,ja,r,article){
  if(!r||typeof original!=='string'||typeof ja!=='string'||r.id!==releaseHash([contextPolicy,original,ja])||
     !valid(r.scores,12)||!valid(r.margins,4,-20000,20000)||!valid(r.probes,6)||
     !valid(r.topicContrast,2,-20000,20000)||!Array.isArray(r.parts))return {reason:'unchecked'};
  const a=clauses(original),b=clauses(ja);
  const aligned=a.length===b.length&&a.length>=1&&a.length<=3;
  if(r.parts.length!==(aligned&&a.length>1?a.length:0)||!Array.from(r.parts).every(row=>valid(row,4)))
    return {reason:'unchecked'};
  const sides=[side(r,0,original,ja),side(r,1,original,ja)];
  if(aligned&&a.length===1){
    boundary(sides,r,original,ja);
    serviceBoundary(sides,r,original,ja);
    ministryBoundary(sides,r,original,ja,article);
  }
  const findings=r.parts.map(meaning);
  const full=verifiedMeaning(r,original,ja,meaning(r.scores.slice(8)),findings);
  const part=aligned?findings.find(Boolean)??null:'unaligned';
  const privacy=sides.some(s=>s.entity)?'entity':sides.some(s=>s.individual)?'individual':
    sides.some(s=>s.clinical)?'clinical':null;
  const reason=privacy??(full?'entailment':part?'clauses':null);
  return {reason,sides,full,part,findings};
}
