import {articleDate} from '../../scripts/world-source-dates.mjs';
import {worldPublicFacts} from '../../scripts/world-public-facts.mjs';
import {storyKey,horizons} from './world-queue.mjs';

// Internal prompts for a human reviewer, never authorizations. No captures,
// free text or links from the report are returned to the worker or the logs.
const actions={
 '要望':/\b(?:calls? for|urges?|seek[s]?|presses for|advocates? for|demands?|requests?)\b|訴求|呼籲|촉구|요구|要請/iu,
 '予定':/\b(?:plans? to|set to|will|to be offered|to offer|to launch|to introduce|to provide|to expand|to host|to open|proposes?|anuncia|vai oferecer|ofrecerá|ofrecerán|pr[ée]voit|va proposer|in arrivo|plant|proposera|offrirà)\b|將|拟|예정|계획|ستطلق|سيتم|تعتزم|تخطط/iu,
 '開始・導入':/\b(?:launch(?:ed|es|ing)?|open(?:s|ed)?|introduces?|introduced|debuts?|adopts?|adds?|rolls? out|unveils?|starts?|startet|avvia|abre|abren|lança|lanza|inicia|inaugura|começa|lance|cria|instala|implementa|introduz|adota|activa|incorpora|attiva|eröffnet|başlattı)\b|啟動|推出|開設|首推|導入|登場|도입|실시|개설|출시|시행|개소|افتتاح|تطلق|يدشن|تدشن|انطلاق|تفتتح|يفتتح|أطلق|اطلاق|إطلاق|يطلق|تنطلق|تبدأ|إدراج/iu,
 '提供・対応':/\b(?:offers?|provides?|available|gets?|brings?|delivers?|installs?|offers?|ofrece|oferece|garante|garantiu|brinda|ofrecen|bietet|propose|proposent|offre|fornisce|dispone|implanta|pone en marcha|presenta|realiza|presta)\b|提供|開放|지원|운영|제공|서비스 개시|تتيح|يتيح|يتاح|يوفر|توفر|توفير|تقدم|يقدم|خدمات تقدم/iu,
 '拡大・改善':/\b(?:expands?|expanded|boosts?|increases?|strengthens?|extends?|improves?|upgrades?|enhances?|amplia|reforça|amplía|impulsa|fortalece|ausbau|renforce)\b|擴大|推廣|提升|확대|강화|تعزز|توسع|يزيد|يُعزز/iu,
 '開催・実施':/\b(?:hosts?|held|runs?|celebrates?|organises?|organizes?|stages?|conducts?|marks?|raises?|promotes?|announces?|celebra|promove|organiza|realizou|feiert|organise|organizza)\b|展開|舉辦|舉行|개최|진행|체결|실시|يعقد|تنظم|نظمت|ينظم|تستضيف|افتتح|تحتفل|تقييم|تقيم|ينطلق/iu,
 '開発・制作':/\b(?:creates?|develops?|developed|builds?|designs?|designs?|criou|desarrolla|desenvolve|crea|entwickelt)\b|研發|開發|개발|제작|تطوير|ابتكار|يطور|طورت/iu,
 '認定・採択':/\b(?:approves?|recognizes?|recognises?|officially recognized|passes?|ratifies|ratifica|aprueba|aprobó|aprova|aprovou|riconosce|reconoce|reconhece)\b|通過|採択|가결|인정|يعتمد|اعتماد|تقر|يوافق/iu,
};
const targets={
 '講座・研修':/\b(?:training|courses?|classes|workshops?|lessons?|cursos?|oficinas?|formação|capacitação|aulas?|curso[s]?|formaci[oó]n|taller(?:es)?|seminarios?|corso|corsi|formation|ateliers?|kurs\w*|schulung|eğitim\w*)\b|培訓|工作坊|課程|研習|講座|강좌|교육|연수|دورة|التدريب|تدريب|ورشة|ورش عمل/iu,
 '選挙・投票支援':/\b(?:elections?|voting|voters?|polling stations?|eleitores|eleiç[ãõ]o|electores|elecciones|comicios)\b|選舉|投票|투표|선거|انتخابات|ناخب/iu,
 '通訳・翻訳サービス':/\b(?:interpreters?|interpreting|interpretation|translat(?:or|ion)s?|int[ée]rpretes?|interpr[èe]tes?|interpreti|dolmetscher|intermediação)\b|手語翻譯|手語傳譯|수어통역|통역사|ترجمة|مترجم/iu,
 '字幕・手話放送':/\b(?:subtitles?|subtitled|captioning|captions?|captioned|legendas?|subtítulos?|untertitel|broadcasts?|newscasts?|televised|telecast|livestreams?|sous-titres)\b|字幕|直播|轉播|자막|방송|بث مباشر|نشرة الأخبار/iu,
 '就業・助成':/\b(?:jobs?|employment|recruitment|funding|funds|grants?|scholarships?|finance|emprego|empregos|trabalho|empleo|becas?|borse di studio|lavoro|emploi)\b|就業|招聘|일자리|취업|채용|장학금|التوظيف|فرص عمل|سوق العمل|منح دراسية/iu,
 '法制度・公用語':/\b(?:bill|legislation|laws?|official language|official sign language|language rights|recognition|lei|ley|legge|loi|gesetz)\b|立法|法案|公用語|법안|قانون|لغة رسمية/iu,
 '広報・啓発活動':/\b(?:awareness|campaigns?|conferences?|town hall|outreach|campaigning|sensibiliza\w*|campanha|campaña|convegno)\b|宣導|論壇|캠페인|인식개선|تو[ع]ية|مؤتمر|ندوة|حملة/iu,
 '情報技術・手話辞典':/\b(?:apps?|website|software|glasses|platforms?|portal|devices?|dictionar(?:y|ies)|plataforma|aplicativo|dicionário|diccionario|aplicación|dictionnaire|dizionario)\b|平台|字典|辭典|詞典|앱|사전|플랫폼|تطبيق|منصة|قاموس|نظارة|نظارات/iu,
 '文化・競技イベント':/\b(?:festivals?|concerts?|exhibition|tournament|championships?|cup|deaflympics?|competitions?|sports day|field day|exposição|exposición|campeonato|torneo|mostra|concerto)\b|大賽|運動會|展覽|대회|축제|전시회|مهرجان|بطولة|مسابقة|معرض|كأس/iu,
};
const context=/\b(?:deaf|sign language|[ab]sl|deaflympics|libras|sign languages|hard of hearing|sordos|surdos)\b|字幕|手話|手語|手语|聽障|수어|농아|청각장애|الصم|الإشارة|língua de sinais|lengua de (?:señas|signos)|langue des signes|lingua dei segni|gebärden|işaret dili/iu;
const hold=/\b(?:medical|health|hospital|clinic|illness|wheelchair|family|mum|dad|son|father|mother|daughter|parents?|patient|victim|abuse|crime|kill\w*|diagnos\w*|surgery|implants?|suicid\w*|his|her|he|she|my|student|without|no|not|never|deny|denied|cancel\w*|delay\w*|postpone\w*|withdraw\w*|false|if|may|might|but|sin|não|non|sans|pas|kein|nicht)\b|医療|治療|病|醫|被害|家族|中止|取消|延期|賛否|反対|否認|의료|취소|반대|المرض|العلاج|إلغاء|[?？؟@<>]|\p{C}|https?:|\d{6}/iu;
const keys=(table,text)=>Object.keys(table).filter(key=>table[key].test(text));
export function factReviewCards(pending,unresolved,now=Date.now()){
  const cards=[];
  for(const [index,{article:a}] of pending.entries()){
    const text=a.originalTitle,age=now-Date.parse(a.publishedAt);
    if(typeof text!=='string'||text.length>200||text!==a.originalSummary||
       !Object.hasOwn(horizons,a.sourceMode)||!(age>=0&&age<=Math.min(45,horizons[a.sourceMode])*86400000)||
       unresolved.has(storyKey(a))||/医療|補聴|health/i.test(a.topicLabel)||!context.test(text)||hold.test(text))continue;
    let host;
    try{host=new URL(a.sourceUrl).hostname.replace(/^www\./,'');}catch{continue;}
    if(['theguardian.com','thestar.com.my','peopo.org'].includes(host))continue;
    const date=articleDate(a);
    if(date==='conflict'||date==='batch')continue;
    const verbs=keys(actions,text),subjects=keys(targets,text);
    if(!verbs.length||!subjects.length)continue;
    const check=worldPublicFacts({original_title:text,original_summary:text,topic:a.topicLabel,
      world:{sourceUrl:a.sourceUrl,url:a.id,mode:a.sourceMode,publishedAt:a.publishedAt}},now);
    if(check.reason==='sensitive')continue;
    cards.push({position:index+1,date,verbs,subjects,requires:check.reason==='source'?'publisher':
      check.claim?'official-feed':'fact-check',ambiguous:verbs.length!==1||subjects.length!==1});
  }
  return cards;
}
