// A local, high-precision second key. Do not export event features or use
// publication time as the event time. Unsupported subjects have no key.
export const fold=s=>String(s??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[^a-z0-9]+/g,' ').trim();

const steps=[
  ['withdrawn',/\b(?:cancel\w*|suspend\w*|postpon\w*|adiad\w*|revog\w*)\b/],
  ['proposal',/\b(?:propos\w*|plan\w*|propone\w*|proyect\w*|planeja\w*|estuda\w*)\b/],
  ['registration',/\b(?:enrol\w*|registra\w*|inscrip\w*|inscri\w*|matricul\w*)\b/],
  ['approved',/\b(?:approv\w*|aprov\w*|aprob\w*|aprueba\w*)\b/],
  ['future',/\b(?:will|terao|tera|vao|sera\w*|receberao|oferecera|incorporara|implementara|comenzara)\b/],
  ['completed',/\b(?:completed|ended|conclui\w*|finaliz\w*|concluy\w*)\b/],
  ['active',/\b(?:now|launch\w*|introduces|introduced|opens|provides|begin\w*|start\w*|rolls out|passam|passa|chega\w*|amplia\w*|lanca\w*|inicia\w*|incorpora\w*|utiliza\w*|llevan|disponivel|disponible|ofrece|oferece|comienza|comec\w*|estreia|abre|estende)\b/],
  ['announced',/\b(?:announc\w*|anuncia\w*)\b/]
];
export const phaseOf=t=>steps.find(([,re])=>re.test(t))?.[0];
const sign=/\b(?:libras|sign language|lengua de (?:senas|signos)|lingua (?:brasileira )?de sinais)\b/;
const training=/\b(?:training|courses?|cursos?|capacit\w+|taller\w*|oficinas?|formacao)\b/;

export function eventIdentity(a){
  const t=fold(a.originalTitle);
  if(!t||/\b(?:no|not|never|without|nao|sem|sin|nega|denies|desmiente|retifica\w*|correction)\b/.test(t))return;
  let kind,phase=phaseOf(t);
  if(/\bdeaf flag\b/.test(t)&&/\bsims 4\b/.test(t))kind='sims4-flag';
  if(sign.test(t)){
    if(/\b(?:san rafael|sanrafaelin\w+)\b/.test(t)&&/\binspectores\b/.test(t)&&
       /\b(?:municipales|estacionamiento)\b/.test(t)&&/\b(?:remeras|uniformes|camisetas)\b/.test(t)&&!training.test(t))
      kind='san-rafael-inspectors-uniform';
    if(/\b(?:minas gerais|minas|mineiros|mg)\b/.test(t)&&/\b853 (?:municipios|municipalities|cidades)\b/.test(t)&&
       /\b(?:central|interpret\w*|atendimento)\b/.test(t)&&!training.test(t))
      kind='minas-statewide-interpreting';
    if(/\b(?:sp|sao paulo)\b/.test(t)&&/\b(?:pm|policia militar)\b/.test(t)&&/\bbombeiros\b/.test(t)&&
       /\bviaturas\b/.test(t)&&/\binterpretes?\b/.test(t)&&!training.test(t))
      kind='sp-emergency-vehicles';
    if(/\be distribucion\b/.test(t)&&/\b(?:canales de atencion|customer service)\b/.test(t)&&
       /\b(?:sordas|deaf)\b/.test(t)&&!training.test(t)&&!/\b(?:in|en|andalucia|madrid|cataluna|aragon)\b/.test(t))
      kind='edistribucion-customer-service';
    // A repeatable programme needs an explicit municipal actor, service,
    // audience and edition, not just the same city or month.
    if(!kind&&training.test(t)){
      const city=/^(?:city of|municipalidad de|prefeitura de|ayuntamiento de) ([a-z]{3,}) (?:opens|launches|abre|inicia|ofrece|oferece|anuncia|lanca)\b/.exec(t);
      const audience=/\b(?:teachers|docentes|professores|inspectores|students|estudiantes|alunos)\b/.exec(t);
      const year=/\b20\d\d\b/.exec(t);
      const modality=/\b(?:online|virtual|presencial|in person)\b/.exec(t);
      const edition=/\b(?:first|second|third|primer[oa]?|segund[oa]|tercer[oa]?|primeir[oa]|terceir[oa]|basic|advanced|basico|avanzado|avancado)\b/.exec(t);
      if(city&&audience&&year&&modality&&edition)
        kind=[city[1],t.match(sign)[0],'training',audience[0],year[0],modality[0],edition[0]].join('/');
    }
  }
  if(!kind||!phase)return;
  const qualifiers=t.match(/\b(?:\d+|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|janeiro|fevereiro|marco|maio|junho|julho|setembro|outubro|novembro|dezembro|extension|prorroga|prazo|plazo|deadline|renewal|second|segunda|nuevo|novo)\b/g)??[];
  return {kind,phase,details:qualifiers.join('-')};
}

export function eventRelation(a,b,x=eventIdentity(a),y=eventIdentity(b)){
  if(!x||!y)return;
  return x.kind===y.kind&&x.phase===y.phase&&x.details===y.details&&
    Math.abs(Date.parse(a.publishedAt)-Date.parse(b.publishedAt))<=90*86400000;
}
export const sameEvent=(a,b)=>eventRelation(a,b)===true;

// Compare with individual anchors, never a chain of matches across years.
// Retain different stages even if the rest of the headline is identical.
export function eventIndex(rows){
  const groups=new Map();
  function match(a,remember=false,history=false){
    const x=eventIdentity(a);
    if(!x)return false;
    const others=groups.get(x.kind)??[];
    if(!history&&others.some(([b,y])=>eventRelation(a,b,x,y)))return true;
    if(remember){
      others.push([a,x]);
      groups.set(x.kind,others);
    }
    return false;
  }
  for(const a of rows)match(a,true,true);
  return {has:a=>match(a),add:a=>match(a,true)};
}
