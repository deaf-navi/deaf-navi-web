import {concepts} from './world-concepts.mjs';
import {SOURCE_GROUPS} from './world-major-sources.mjs';
import {LANGUAGES} from './world-local-lexicon.mjs';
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

// A bilingual coverage check, independent of sentence templates. Reject unknown
// tokens on BOTH sides (including model additions); never publish a substring.
const glue={
  source:'a,an,the,of,with,for,and,at,in,on,as,en,de,la,le,les,des,del,el,los,las,un,une,una,y,et,e,do,da,dos,das,o,com,con,pour,para,au,aux,em,à,à la,na,에서,의,을,를,가,이,와,과,에,的',
  target:'が,は,の,を,に,へ,で,と,や,および,及び,向け,ため,から,まで,による,における,にて,も,する,した,している,します,しました,される,された,し,いる,たち,に対する,対象,向けに,において,つき,付き',
};
const index={},basic={};
// Reuse the language-specific term banks but never their sentence readers.
// Only add a new pair if both sides identify a single public concept.
const bank=[...concepts];
const vocab=Object.values(LANGUAGES).flat();
const known=new Map(bank.flatMap(c=>c.source.map(s=>[s,c.key])));
const glosses=new Map(bank.flatMap(c=>c.target.map(s=>[s,c.key])));
for(const lang of vocab){
  for(const category of ['sign','nations','places','names','bodies','sites','compounds','objects','topics']){
    for(const [phrase,gloss] of lang[category]??[]){
      const s=phrase.toLowerCase(),ja=gloss.split('/')[0];
      if(!ja||ja.length<2||s.length<2||!/[ぁ-んァ-ン一-龥]/u.test(ja)||known.has(s))continue;
      const key=glosses.get(ja)??'term:'+ja;
      bank.push({key,source:[s],target:glosses.has(ja)?[]:[ja]});
      known.set(s,key);glosses.set(ja,key);
    }
  }
}
for(const side of ['source','target']){
  const map=index[side]=new Map();
  const primary=basic[side]=new Map();
  for(const entry of [...bank,{key:'_', [side]:glue[side].split(',')}]){
    for(const word of new Set(entry[side])){
      const s=word.toLowerCase();
      if(!map.has(s[0]))map.set(s[0],[]);
      map.get(s[0]).push({s,key:entry.key});
      if(entry.key==='_'||concepts.includes(entry)){
        if(!primary.has(s[0]))primary.set(s[0],[]);
        primary.get(s[0]).push({s,key:entry.key});
      }
    }
  }
  for(const row of [...primary.values(),...map.values()])row.sort((a,b)=>b.s.length-a.s.length);
}
const context=new Set('sign asl bsl libras irishsign deaf hard deafschool caption deaflympics wfd'.split(' '));
const actors=new Set('library university museum city council association federation wfd school deafschool students driver children'.split(' '));
const identifier=/[\p{C}\p{N}<>|@#"“”‘’「」【】《》/\\:：%$+!?？]/u;
const risk=/\b(?:no|not|never|without|may|might|can|could|would|should|will|if|to|denies|increase|decrease|against|before|after|until|instead|from|by|since|nor|but|must|propose\w*|plan\w*|alleg\w*|cancel\w*|stop\w*|patient\w*|famil\w*|health|medical|aid|aids|personal|hearing loss|implant|therapy|diagnos\w*|cancer|hospital|teacher|minister|president|child|student|speaker|police|alcohol|disease|screening|surdité|sin|não|pas|sans|ne|nunca|sem|ni|contra)\b|未|中止|取り消|取りやめ|延期|予定|かも|拒否|疑い|停止|反対|病院|疾患|患者|手術|薬|検査|治療|医療|補聴|診断|個人|家族|母親|父親|さん|容疑|校長|会長|代表|死亡|被害|被告|逮捕|中断|취소|예정|계획|取消|否認/iu;

function scan(text,side,expected){
  return parse(text,side,basic,expected)??parse(text,side,index,expected);
}
function parse(text,side,dictionary,expected){
  if(typeof text!=='string'||!text||text.length>180||text!==text.normalize('NFC')||
     text.trim()!==text||identifier.test(text)||risk.test(text))return;
  let rest=text.toLowerCase().replace(/[。.]$/u,'').replace(/(?<=\p{L})-(?=\p{L})/gu,' ');
  const keys=[],parts=[];
  while(rest){
    const punct=/^[ ,、，]+/u.exec(rest);
    if(punct){rest=rest.slice(punct[0].length);continue;}
    const options=dictionary[side].get(rest[0])?.filter(({s})=>rest.startsWith(s)&&
      !(side==='source' && /\p{Script=Latin}$/u.test(s) && /^[\p{L}\p{M}]/u.test(rest.slice(s.length))));
    const first=options?.[0];
    const token=expected&&first?options.find(x=>x.s===first.s&&expected.includes(x.key))??first:first;
    if(!token)return;
    parts.push(token);
    if(token.key!=='_')keys.push(token.key);
    rest=rest.slice(token.s.length);
  }
  if(!keys.some(k=>context.has(k))||keys.length<2||parts.length>36)return;
  return {keys,parts};
}
export function publicVocabulary(original){
  return Boolean(scan(original,'source'));
}

function actorsAgree(src,dst){
  const participants=src.keys.filter(key=>actors.has(key));
  const actions=src.keys.filter(key=>key.startsWith('!'));
  if(actions.length>2)return false;
  if(actions.length===2){
    // Distinct clauses must preserve the relationship, not just the two verbs.
    const second=src.keys.indexOf(actions[1]);
    if(actions[0]===actions[1])return false;
    if(src.keys.includes('concurrent')){
      if(src.keys.indexOf('concurrent')>second||dst.keys.indexOf(actions[1])>dst.keys.indexOf('concurrent')||
         dst.keys.indexOf('concurrent')>dst.keys.indexOf(actions[0]))return false;
    }else if(actions[1]!=='!demand'||dst.keys.indexOf(actions[0])>dst.keys.indexOf(actions[1]))return false;
  }
  // Multiple institutional actors or passive reassignments require an editor.
  if(participants.length>1)return false;
  if(!actions.length)return !dst.parts.some(p=>['する','した','された','している','される'].includes(p.s));
  if(!participants.length)return true;
  const key=participants[0];
  const before=src.keys.indexOf(key)<src.keys.indexOf(actions[0]);
  const i=dst.parts.findIndex(p=>p.key===key);
  const marker=dst.parts[i+1]?.s;
  if(before && !['が','は','による','で'].includes(marker))return false;
  if(before && dst.parts.some(p=>['される','された'].includes(p.s)))return false;
  if(!before && ['が','は','による'].includes(marker))return false;
  if(before && dst.keys.indexOf(key)>dst.keys.indexOf(actions[0]))return false;
  return true;
}

export function directReview(original,ja){
  const src=scan(original,'source');
  if(!src)return 'vocabulary';
  const dst=scan(ja,'target',src.keys);
  if(!dst)return 'target';
  if(src.keys.includes('!make')&&src.keys.includes('accessible')&&ja.endsWith('しやすくする'))
    dst.keys.push('!make');
  if(src.keys.slice().sort().join(' ')!==dst.keys.slice().sort().join(' '))return 'meaning';
  if(!actorsAgree(src,dst)||translationReviewReason(original,ja)||flags(original,ja).length||
      !role({original,translated:{text:ja}},'translated')||polishJapaneseWithSource(original,ja)!==ja)return 'quality';
  return null;
}
