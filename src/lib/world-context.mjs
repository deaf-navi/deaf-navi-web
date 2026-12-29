import {releaseHash} from './world-release.mjs';

export const contextPolicy='context-3';
// Explicit clinical content remains ineligible even where contextual models
// favour a community topic. Test the entire original and Japanese draft.
export function clinicalText(t){
  return /(?<!\p{L})(?:patients?|clinical|clinics?|healthcare|diabetes|medical|medications?|dosage|symptoms?|vaccin\w*|diagnos\w*|surgery|prescription|hearing (?:screening|tests?)|pacientes?|m[eé]dic[oa]s?|s[ií]ntomas?|doen[cç]as?|enfermedades?|tratamientos?|tratamentos?|medicamentos?|consultas? m[eé]dicas?|cirurgias?|rehabilitaci[oó]n|reabilita[cç][aã]o|sant[eé]|maladie|chirurgie)(?!\p{L})|患者|医療|服薬|投薬|処方|薬物|検診|健診|診察|症状|病歴|治療|診断|医薬品|糖尿病|血圧|難病|妊娠|手術|通院|予防接種|ワクチン|リハビリ|병원|진단|치료|환자|手术|診療|病史/iu.test(t.normalize('NFKC'));
}
const valid=(arr,n,min=0,max=10000)=>Array.isArray(arr)&&arr.length===n&&
  Array.from(arr).every(x=>Number.isInteger(x)&&x>=min&&x<=max);

export function clauses(text){
  return text.split(/[;；。！？!?]+|\.(?=\s|$)/u).map(s=>s.trim()).filter(Boolean);
}

function meaning([forward,conflict,back,reverseConflict]){
  if(forward+conflict>10001||back+reverseConflict>10001)return 'invalid';
  if(Math.max(conflict,reverseConflict)>800)return 'contradiction';
  if(forward<6000&&back<6000)return 'both';
  if(forward<6000)return 'addition-risk';
  if(back<6000)return 'omission-risk';
  return null;
}

function side(r,i){
  const s=r.scores.slice(i*4,i*4+4);
  const [health,person]=r.margins.slice(i*2,i*2+2);
  const [care,detail,community]=r.probes.slice(i*3,i*3+3);
  const contrast=r.topicContrast[i];
  // Keep all original guards, including marginal evidence near the boundary.
  const entity=s[0]>=1500;
  const medical=health>=0||s[1]>=1200||(health>-150&&s[1]>=700&&s[1]>2*s[3]);
  const individual=person>=0||s[2]>=1500||(person>-150&&s[2]>=800&&s[2]>2*s[3]);
  const specific=Math.max(care,detail)>=6000;
  // An isolated flag is a reason for review, not a clinical finding.
  // A positive community score can NEVER override any one of the vetoes.
  const clinical=medical||specific;
  const topic=!clinical?null:
    (specific||health>=0&&s[1]>=1200||contrast>=0?'medical-evidence':
      !entity&&!individual&&r.topicContrast.every(v=>v<0)&&Math.max(care,detail)<1200&&
      Math.max(community,s[3])>Math.max(care,detail)?'public-conflict':'uncertain');
  return {entity,individual,clinical,topic};
}

// Compute both privacy decisions and every meaning check before choosing
// the blocking reason. This function is also used by the private audit.
export function contextAudit(original,ja,r){
  if(!r||typeof original!=='string'||typeof ja!=='string'||r.id!==releaseHash([contextPolicy,original,ja])||
     !valid(r.scores,12)||!valid(r.margins,4,-20000,20000)||!valid(r.probes,6)||
     !valid(r.topicContrast,2,-20000,20000)||!Array.isArray(r.parts))return {reason:'unchecked'};
  const a=clauses(original),b=clauses(ja);
  const aligned=a.length===b.length&&a.length>=1&&a.length<=3;
  if(r.parts.length!==(aligned&&a.length>1?a.length:0)||!Array.from(r.parts).every(row=>valid(row,4)))
    return {reason:'unchecked'};
  const sides=[side(r,0),side(r,1)];
  const full=meaning(r.scores.slice(8));
  const findings=r.parts.map(meaning);
  const part=aligned?findings.find(Boolean)??null:'unaligned';
  const privacy=sides.some(s=>s.entity)?'entity':sides.some(s=>s.individual)?'individual':
    sides.some(s=>s.clinical)?'clinical':null;
  const reason=privacy??(full?'entailment':part?'clauses':null);
  return {reason,sides,full,part,findings};
}
