const dict=[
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
