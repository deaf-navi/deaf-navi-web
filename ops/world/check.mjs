import {headlineShape,targetParts} from '../../src/lib/world-headline.mjs';
import {flags,role} from './filters.mjs';
import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync(0,'utf8'));
if(!Array.isArray(rows)){
  const {projectNotice}=await import('../../src/lib/world-auto.mjs');
  if(!Array.isArray(rows.notices)||rows.notices.length>5||!Number.isSafeInteger(rows.now))throw Error('batch');
  const titles=rows.notices.map(a=>projectNotice(a,rows.now).article?.title??null);
  process.stdout.write(JSON.stringify(titles));
}else {
console.log(JSON.stringify(rows.map(({original,text,stop,origin})=>{
  const layout=origin&&headlineShape({...origin,originalTitle:original});
  const isDate=layout?.stamp&&text.startsWith(layout.stamp+' ')&&(layout.reason==='programme'||targetParts(layout,text));
  const warnings=isDate?flags(original.slice(9),text.slice(9),stop):flags(original,text,stop);
  if(layout?.reason==='programme')warnings.push('programme');
  if(!role({original,translated:{text}},'translated')) warnings.push('role');
  if(/\bden(?:ies|ied|y)\b/iu.test(original))warnings.push('denial');
  return warnings;
})));
}
