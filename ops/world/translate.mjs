import {prefix,retryPrefix} from './terms.mjs';import {getLlama} from 'node-llama-cpp';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const rows=JSON.parse(fs.readFileSync(0,'utf8')), start=performance.now();
const n=Math.min(rows.length,5);
const llama=await getLlama({gpu:false,build:'never',maxThreads:1});
const model=await llama.loadModel({modelPath:'/opt/deafnavi-world/models/ht.gguf',gpuLayers:0,useMmap:true});
const ctx=await model.createContext({sequences:n,contextSize:512,batchSize:256,threads:1});
const boot=performance.now();
const prompt='Translate the following text into Japanese. Note that you should only output the translated result without any additional explanation:\n';
const left=model.tokenize('<｜hy_begin▁of▁sentence｜><｜hy_User｜>',true),right=model.tokenize('<｜hy_Assistant｜>',true);
if(left.length!==2||right.length!==1)throw Error('invalid formatter');
console.error('loaded',Math.round(boot-start),n,ctx.contextSize,rows.length);
let done=0,tokens=0;
async function worker(){
 const seq=ctx.getSequence();
 while(rows.length){
 const r=rows.shift(),t=performance.now(),o=[];
 const instruction=r.terms===true?retryPrefix(r.original):(prefix(r.original)??prompt);
 if(!instruction)throw Error('missing terminology');
 const input=[...left,...model.tokenize(instruction+r.original,false),...right];
 if(input.length>ctx.contextSize-28){ console.log(JSON.stringify({i:r.i,text:'',stop:'tooLong'}));continue; }
 const max=Math.min(205,ctx.contextSize-input.length-4);
 await seq.adaptStateToTokens(input,false);
 const rest=input.slice(seq.nextTokenIndex);
 if(!rest.length){await seq.clearHistory();rest.push(...input)}
 for await(const tok of seq.evaluate(rest,{temperature:0,seed:137,repeatPenalty:{lastTokens:32,penalty:1.05}})){
 o.push(tok);if(o.length>=max)break;
 }
 tokens+=o.length;
 const text=model.detokenize(o).trim();
 console.log(JSON.stringify({i:r.i,dict:!!prefix(r.original),hash:createHash('sha256').update(r.original).digest('hex'),text,stop:o.length===max?'maxTokens':'eogToken',ms:Math.round(performance.now()-t),len:o.length}));
 if(++done%24===0||done===1)console.error('progress',done,tokens,Math.round(performance.now()-boot));
 }
}
await Promise.all(Array.from({length:n},worker));
console.error('done',done,tokens,Math.round(performance.now()-boot),process.resourceUsage().maxRSS);
await llama.dispose();
