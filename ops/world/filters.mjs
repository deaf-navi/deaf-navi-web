import {measures} from '../../src/lib/world-measures.mjs';
import {alignedCondition,forModality} from '../../src/lib/world-conditions.mjs';
import {isWeakJapaneseTranslation} from '../../src/lib/world-translation.mjs';
const digits=s=>(s.normalize('NFKC').replace(/[٠-٩]/gu,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/gu,x=>String(x.charCodeAt(0)-1776)).replace(/(?<=\d)[,٬](?=\d{3}(?:\D|$))/g,'').match(/[0-9]+(?:\.[0-9]+)?/gu)??[]).sort().join('|');
const sign=/\b(?:sign languages?|signed language|asl|bsl|auslan|libras|língua de sinais|lengua de (?:señas|signos)|langue des signes|lingua dei segni|gebärdensprache)\b|수어|수화통역|手話|手語|手语|لغة الإشارة|لغة الإشاره|لغة الاشارة/iu;
const deaf=/\b(?:deaf|hard of hearing|hearing[- ](?:impaired|loss|impairment|disabilities)|sordos?|surdos?|sourds?|sordi)\b|농아|청각장애|聽障|聾人|الصم|ضعاف السمع/iu;
const signals=[
 ['negation',/\b(?:doesn't|will not|not|never|no|without|rejects?|rejected|refuses?|fails?|denies|won't|cancelled|cancels?|suspended|postponed|não|sin|sans|kein|nicht|pas)\b|未能|取消|中止|停止|반대|취소|연기|رفض|إلغاء|تأجيل/iu,/な[いくか]|無|ず|ぬ|否|拒|反対|見送|できま[せ]|中止|中断|取り消|取消|延期|停止|不|欠|失敗|困難|せん|禁止|廃止|断念/],
 ['planned',/\b(?:will|plans? to|proposes?|set to|to launch|to open|to offer|expected to|ofrecerá|vai oferecer)\b|即將|將於|예정|계획|ستطلق|سيتم/iu,/予定|計画|見通し|方針|見込|提案|検討|目指|意向|へ[。、！]?$/],
 ['alleged',/\b(?:alleged(?:ly)?|accused|suspect(?:ed)?|reportedly|claims?|possibly|could|may|might)\b|涉嫌|疑い|혐의|의혹|اتهام/iu,/疑|かも|可能性|恐れ|おそれ|報じ|とされ|とみられ|という|主張|訴え|容疑|告発|によると|か[？?]?$/],
 ['units',/\b(?:million|billion|trillion)\b|百万|万|億|만명|만 명|مليون/iu,/$a/]
];
export function flags(original,text,stop='eogToken'){
 const out=[];
 if(isWeakJapaneseTranslation(original,text))out.push('legacy');
 if(!['eogToken','stopGenerationTrigger'].includes(stop)||!/[ぁ-んァ-ヶ]/u.test(text)||text===original||text.length>180||text.length<5||/[\r\n<>]|^翻訳[：:]|^日本語訳|[\p{Script=Arabic}\p{Script=Hangul}\p{Script=Cyrillic}]|(?:[a-z]{3,} ){3}/iu.test(text))out.push('format');
 if(/(.{2,10})\1{2,}|(.)\2{5,}/u.test(text))out.push('repeat');
 if(/https?:|www\.|@|(?:\d[- ]?){8,}|聾唖|ろうあ者|唖者|つんぼ|おしんぼ|耳の不自由な障害者/iu.test(text+' '+original))out.push('contactOrTerm');
 const condition=alignedCondition(original,text);
 if(digits(original)!==digits(text)&&!condition.month&&!measures(original,text))out.push('number');
 if(sign.test(original)&&!/手話|ASL|BSL|Auslan|Libras/iu.test(text))out.push('sign');
 if(deaf.test(original)&&!/ろう|難聴|聴覚|耳が聞こ|耳の不自由|聾|デフ|聞こえ|手話|失聴|聴力|きこえ/.test(text))out.push('deaf');
 for(const [tag,src,dst] of signals)if(src.test(forModality(original,condition))&&!dst.test(text))out.push(tag);
 return out;
}
const roles=[
 [/\b(?:board|committee|commission|council)\b|委員會|위원회|comité|ausschuss/iu,/委員|会議|理事|議会|審議|評議|当局/],
 [/市政府|시청|prefeitura/iu,/市議会|議員|議長|校長/,'ban'],
 [/\b(?:universit(?:y|ies)|universidad|universidade|université)\b|جامعة|الجامعة|大學|대학/iu,/大学|大[・、がはのにでと]/],
 [/\b(?:interpreters?|interpretation|interpreting|intérpretes?|interpretación)\b|통역|手語翻譯/iu,/通訳|翻訳/],
];
export function role(r,k){const t=r[k].text;return !roles.some(([src,dst,op])=>src.test(r.original)&&(op?dst.test(t):!dst.test(t)))}
