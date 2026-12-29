import {storyKey} from './world-queue.mjs';
import {articleDate} from '../../scripts/world-source-dates.mjs';

// Queue ordering only. A match cannot authorize a source or a transmission.
const subject=/\bdeaf\b|\bBSL\b|Auslan|langues des signes|chansigne|sourds|sordità|sordos|Gehörlos|işaret dili|الإشاري|للصم|الصم|sign language|captions?|subtitles?|deaflympics|deaf education|interpreters?|libras\b|langue des signes|lengua de señas|lingua dei segni|Gebärden|手語|手话|字幕|수어|수화|농아|청각장애|الإشارة/iu;
const institution=/college|airport|accessib|shortage|campaign|awareness|centre|community|visibility|interpreter|police|parliament|learning|funding|broadcast|team|players|recruit|teaching|dictionary|sportello|musique|préserver|formation|Gehörlose|Schule|Weihnachtsdorf|öğreniyor|eğitim|통역|안전|일자리|劇本|学校|導入|الخدمات|القاموس|التصوير|التدريب|قداس|برنامج|الوعاظ|تكوين|توفير|المدارس|التعليم|minist|government|council|municip|association|federation|university|education|schools?|public |commission|train|workshop|services?|launch|trial|plan|survey|championship|library|museum|programme|formação|ensino|prefeitura|educa|curso|sperimentazione|servizi|scuola|교육|모집|협약|협회|개발|설치|시청|학교|도입|導覽|課程|服務|學校/iu;
const risk=/arrest|injury|assault|killed|suspect|cancer|診断|医療|病院|治療|死亡|暴行|容疑|補聴器|難聴の原因|手術|被害|逮捕|family|mother|father|daughter|son\b|parents?|baby|victim|abuse|surgery|hospital|implant|therapy|patient|medical|clinical|health|@|https?:|醫療|醫院|家族|手術|병원|의료|환자|가족|사연/iu;
export function publicReviewGroups(articles,now=Date.now()) {
  const groups=new Map();
  for (const a of articles) {
    const text=a.originalTitle, age=now-Date.parse(a.publishedAt);
    // French possessive, in this phrase only. This string never goes to the
    // translation gate or changes the original used for the story key.
    const context=typeof text==='string'?text.replace(/rend son service client/gu,'rend le service client'):'';
    if (!(age>=0 && age<=45*86400000) || !text || text!==a.originalSummary ||
        /医療|補聴|health/i.test(a.topicLabel) || risk.test(context) ||
        !subject.test(text) || !institution.test(text)) continue;
    const date=articleDate(a);
    if (date==='conflict'||date==='batch') continue;
    // Cluster repeated headlines. Never transfer decisions across members.
    const label=text.normalize('NFC').toLowerCase().replace(/[\p{P}\p{Z}]/gu,'');
    if (!groups.has(label)) groups.set(label,{keys:[],verified:false,latest:0});
    const group=groups.get(label);
    group.keys.push(storyKey(a));
    group.verified ||= date==='feed'||date==='confirmed';
    group.latest=Math.max(group.latest,Date.parse(a.publishedAt));
  }
  return [...groups.values()].sort((a,b)=>Number(b.verified)-Number(a.verified)||b.latest-a.latest);
}
