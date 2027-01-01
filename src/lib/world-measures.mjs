// Exact, typed comparisons only. No text returned here is a replacement
// translation or input to a safety/meaning model.
const numbers=s=>s.match(/\p{N}+/gu)??[];
const norm=s=>s.normalize('NFKC').replace(/[٠-٩]/gu,c=>String(c.charCodeAt(0)-1632));
const bounds=/[約约近逾超余餘]|以上|以下|至少|未満|近く|およそ|ほぼ|少なくとも|より(?:多|少)|最大|(?:[一二三四五六七八九]成|\d割)[多弱強半]|[+±<>≥≤]/u;
// 不足 can describe a shortage. Classify it as a bound when it
// modifies a number, never infer an exact quantity from "less than".
function shortage(t){
  return /不足\s*(?:[一二三四五六七八九十0-9]|百分之)|(?:[%割成])\s*不足/u.test(t);
}
const era=/年度|年間|年生|年末|年初|生まれ|誕生|年後|年前|年齢|令和|平成|昭和|明治|大正|歳|才|世紀|周年|[〇一二三四五六七八九十百千]+年|学年/u;
const calendar=[
  [/(?:^|\s)(?:на|за) ((?:19|20)\d\d) год(?=$|[ .,])/iu,/((?:19|20)\d\d)年の/u],
  [/(?:^|\s)(?:в ((?:19|20)\d\d) году|(?:im Jahr|in) ((?:19|20)\d\d))(?=$|[ .,])/iu,/((?:19|20)\d\d)年に/u]
];
export function civilYear(t,j){
  if(numbers(t).length!==1||numbers(j).length!==1||era.test(j)||
     /возраст|рожд|выпускник|лет(?:\s|$)|years? old|born|fiscal|school year|учебн|сезон|schuljahr/iu.test(t))return;
  for(const [src,dst]of calendar){
    const a=t.match(src),b=j.match(dst);
    if(a&&b&&(a[1]??a[2])===b[1])return b[1];
  }
}

// Keep the order and the representation of EACH rate. A Chinese 成 maps
// to the same number of Japanese 割, never to that many percentage points.
function rates(s,zh){
  const matches=[];
  const rule=zh?/(?<![.\d,])(\d{1,3})%|(?<![零〇一二三四五六七八九十百千\d])([一二三四五六七八九])成(?![立功果長就熟本為績零〇一二三四五六七八九十百千\d])/gu:
    /(?<![.\d,])(\d{1,3})%|(?<![.\d,])([1-9])割(?![合引増減\d一二三四五六七八九十])/gu;
  const rest=s.replace(rule,(_,p,r)=>{
    matches.push(p!==undefined?'pct'+p:'tenth'+(zh?'〇一二三四五六七八九'.indexOf(r):r));
    return '';
  });
  if(numbers(rest).length||/[%成割]|[零〇一二三四五六七八九十百千][人名年回件]/u.test(rest)||
     !matches.some(x=>x.startsWith('tenth'))||
     matches.length>2||matches.some(v=>v.startsWith('pct')&&+v.slice(3)>100))return;
  return matches.join('/');
}
export function measures(source,target){
  const t=norm(source),j=norm(target);
  if(!/\p{N}/u.test(t+j))return;
  const year=civilYear(t,j);
  if(year)return {kind:'year',year};
  if(/[一二三四五六七八九]成/u.test(t)&&/[1-9]割/u.test(j)&&!bounds.test(t+j)&&!shortage(t)&&!shortage(j)&&
     t.includes('不足')===j.includes('不足')){
    const a=rates(t,true);
    if(a&&a===rates(j,false))return {kind:'rate'};
  }
  if(/[\u0600-\u06ff]/u.test(t)){
    const s=t.replace(/[\u064B-\u065F\u0670\u0640]/gu,'').replace(/[إأآ]/gu,'ا');
    const first=/(?:^|\s)(?:الترم|الفصل)(?: الدراسي)? الاول(?=$|\s)/gu;
    const ord=s.match(first)??[];
    const term=j.match(/第[1一]学期/gu)??[];
    const years=numbers(s);
    if(!years.length||years.length>2||!years.every(v=>/^(?:19|20)\d\d$/u.test(v))||
       !ord.length||ord.length!==1||term.length!==1||/ラウンド|回戦|第[二三四五六七八九十]|[歳才]|年生|年度末|年間|令和|平成/u.test(j)||
       /الثاني|الثالث|عمر|سنوات|مواليد/u.test(s)||
       numbers(j.replace(/第[1一]学期/u,'')).join('/')!==years.join('/'))return;
    if(years.length===2){
      const range=/\d{4}\s*[_/–—〜~\-]\s*\d{4}/u;
      if(+years[1]!==+years[0]+1||!range.test(s)||!range.test(j)||!/\d{4}年度/u.test(j))return;
    }else if(!/\d{4}年(?!度|間|後|前)/u.test(j)||!/(?:عام|سنة|الفصل الدراسي الاول|الترم الاول)\s+\d{4}\b/u.test(s))return;
    return {kind:'term'};
  }
}

const games=/(?<![a-z])deaflympics(?![a-z])/iu;
export const targetGames=/デフ(?:オ)?リンピック|(?<![a-z])deaflympics(?![a-z])/iu;
export function gamesIssue(t,j){
  const src=games.test(t)||/\bdeflympics\b|데플림픽|聽障奧運/iu.test(t);
  const dst=targetGames.test(j);
  if(src!==dst)return 'games';
  if(!src)return;
  const g=/デフ(?:オ)?リンピック|(?<![a-z])deaflympics(?![a-z])/giu;
  if((j.match(g)??[]).length!==1||(t.match(/deaflympics/giu)??[]).length>1)return 'games';
  if(/(?:paralympics?|(?<![a-z])olympics?|(?<!デフ)オリンピック|パラリンピック)/iu.test(t+' '+j))return 'games';
  for(const [a,b]of [
    [/winter|зимн|talvi|冬季|동계/iu,/冬季|冬の|winter/iu],
    [/summer|sommer|летн|kesä|夏季|하계/iu,/夏季|夏の|summer/iu],
    [/youth|junior|jugend/iu,/ユース|ジュニア|youth|junior/iu],
    [/qualif|квалиф|予選/iu,/予選|出場権/iu],
    [/basketball|баскетбол/iu,/バスケ/iu],
    [/futsal|футзал/iu,/フットサル/iu],
    [/soccer|football|fußball|футбол/iu,/サッカー/iu],
    [/table tennis|tischtennis/iu,/卓球/iu]
  ])if(a.test(t)!==b.test(j))return 'games';
}

// A ministry is a public actor only in this bilingual role. Preserve the
// publisher, recipient, medium, tense and the relation to the year. A
// phonetic spelling may explain a detector span but is not display copy.
export function ministry(t,j){
  const year=civilYear(t,j);
  if(!year||!/^Минкультуры представило ВОГ (?:график|расписание|каталог|список)(?: выхода| показа)? фильмов с (?:русскими )?субтитрами на \d{4} год\.?$/u.test(t))return;
  const actor=/^(文化省|ミンクルティル)[はが]/u.exec(j)?.[1];
  if(!actor||!/VOG[にへ](?!の)/u.test(j)||!/映画/u.test(j)||!/字幕/u.test(j)||
     !/(?:^[^はが]+[はが]VOG[にへ].+を|をVOG[にへ])提示し(?:た|ました)。?$/u.test(j)||
     /русскими/u.test(t)!==/ロシア語/u.test(j)||
     /выхода/u.test(t)!==/公開/u.test(j)||/показа/u.test(t)!==/上映/u.test(j)||
     /график|расписание/u.test(t)!==/スケジュール|日程|予定表/u.test(j)||
     /каталог|список/u.test(t)!==/カタログ|一覧|リスト/u.test(j)||
     (j.match(/VOG/gu)??[]).length!==1)return;
  // Reject any unexplained person, extra actor, qualifier or other content.
  const rest=j.slice(actor.length+1).replace(/VOG[にへ]/u,'').replace(/を提示し(?:た|ました)。?$/u,'')
    .replace(year+'年の','').replace(/ロシア語|字幕(?:付き|付|版)?|映画|公開|上映|スケジュール|日程|予定表|カタログ|一覧|リスト|の|、/gu,'');
  if(rest)return;
  return actor;
}
