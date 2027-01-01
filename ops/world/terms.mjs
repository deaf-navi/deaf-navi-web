const dict=[
 [/^Минкультуры(?= представило ВОГ )/u,'文化省'],
 [/(?<!\p{L})ВОГ(?!\p{L})/u,'VOG'],
 [/\bDeaflympics\b/iu,'デフリンピック'],
 [/(?:الفصل الدراسي|الترم) الأول/u,'第1学期'],
 [/\bCentral de Libras\b/iu,'ブラジル手話通訳センター'],
 [/\bcanales de atención\b/iu,'顧客対応窓口'],
 [/\bpersonas sordas\b/iu,'ろう者'],
 [/\bDeaf Flag\b/iu,'デフフラッグ'],
 [/\bsign language interpreters?\b/iu,'手話通訳者'],
 [/\bsign language\b/iu,'手話'],
 [/(?:^|(?<=\s))수어\s?통역사/u,'手話通訳者'],
 [/수어\s?통역/u,'手話通訳'],
 [/(?<![가-힣])수어(?=$|[^\p{L}]|로|를|의|가|는|와|교육)/u,'手話'],
 [/لغة الإشارة/u,'手話'],
 [/lengua de (?:señas|signos)\b/iu,'手話'],
 [/\blíngua de sinais\b/iu,'手話'],
 [/手語翻譯員/u,'手話通訳者'],[/手語/u,'手話'],
 [/\bLibras\b/u,'ブラジル手話'],
 [/\bG[eE]bärdensprache\b/iu,'手話'],[/langue des signes/iu,'手話'],[/lingua dei segni/iu,'手話'],
 [/\bhard of hearing\b/iu,'難聴者'],
 [/\bdeaf people\b/iu,'ろう者'],
 [/청각장애인/u,'聴覚障害者'],[/聽障者/u,'聴覚障害者']
];
export function terms(s){
 const t=[];
 for(const [re,ja] of dict){
 const src=s.match(re)?.[0];
 if(!src||t.some(([a])=>a.includes(src)))continue;
 if(src==='Libras'&&(!/curso|capacita|aula|educa|surd|intérpret|acessibi|aprend|oficina|traduz|inclus|ensino|tradução/iu.test(s)||/esterlin|peso|[0-9]\s*Libras/u.test(s)))continue;
 t.push([src,ja]);if(t.length>=3)break;
 }
 return t;
}
export function prefix(s){
 const t=terms(s);if(!t.length)return;
 return 'Reference the following translations:\n'+t.map(([a,b])=>a+' translates to '+b).join('\n')+'\n\nTranslate the following text into Japanese. Note that you must ONLY output the translated result without any additional explanation:\n';
}

// One deterministic second rendering. Do not accept free text instructions
// or substitute phrases into a finished draft.
export function retryPrefix(s){
 const refs=[];
 if(/\bCentral de Libras\b/iu.test(s))refs.push(['Central de Libras','ブラジル手話通訳センター'],['municípios mineiros','ミナスジェライス州の自治体']);
 if(/^e-distribución /i.test(s))refs.push(['e-distribución','e-distribución'],...terms(s));
 if(/^School pupils\b/u.test(s))refs.push(['School pupils','学校の生徒']);
 if(/\bDeaf Action\b/u.test(s))refs.push(['Deaf Action','Deaf Action']);
 if(/\bintérpretes de Libras\b/iu.test(s))refs.push(['intérpretes de Libras','ブラジル手話通訳者']);
 if(/\bsign language\b/i.test(s))refs.push(['sign language','手話']);
 if(/\bDeaf\b/i.test(s.replace('Deaf Action','')))refs.push(['Deaf','ろう者']);
 if(!refs.length)refs.push(...terms(s));
 if(!refs.length)return;
 for(const k of new Set(s.match(/\b[A-Z]{2,10}\b/g)??[]))refs.push([k,k]);
 if(refs.length>6)return;
 return 'Reference the following translations:\n'+refs.map(([a,b])=>a+' translates to '+b).join('\n')+
   '\n\nTranslate this complete news headline into Japanese. Preserve who does what to whom, places, organization names, abbreviations, and tense. Output only the translation:\n';
}
