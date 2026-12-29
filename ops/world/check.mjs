import {flags,role} from './filters.mjs';
import {readFileSync} from 'node:fs';
const rows=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(rows.map(({original,text,stop})=>{
  const warnings=flags(original,text,stop);
  if(!role({original,translated:{text}},'translated')) warnings.push('role');
  if(/\bden(?:ies|ied|y)\b/iu.test(original))warnings.push('denial');
  return warnings;
})));
