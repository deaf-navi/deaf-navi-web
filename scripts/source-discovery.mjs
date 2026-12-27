import {join} from 'node:path';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fetchThumbnailResource} from '../src/lib/thumbnail-fetch.mjs';
import {publicUrl} from '../src/lib/thumbnail-metadata.mjs';
import {cleanHtml,decodeEntities} from '../src/lib/text.mjs';
import {evidenceHash} from './curation-review-contract.mjs';
const nonVenueLink=(url,title)=>/\/(?:donat(?:e|ion)|fundrais|checkout|cart|gift-?card|privacy|terms|careers|jobs|newsletter|login|register)(?:[/.\-_]|$)/i.test(new URL(url).pathname)
  ||/^(?:donate|support (?:us|the caf[eé])|buy (?:a )?gift card|subscribe)\b/i.test(title);

// Bounded candidate discovery only. Link text is not evidence for publication or sharing.
export function discoverLinks(html,source,knownUrls=[]){
  // Compare percent escapes case-insensitively without changing stored URLs or IDs.
  const urlKey=value=>String(value).replace(/%[0-9a-f]{2}/gi,escape=>escape.toUpperCase());
  const base=new URL(source.url),known=new Set([...knownUrls].map(urlKey)),out=new Map();
  const directory=source.topicScope==='regional-member-directory';
  const clean=html.replace(/<!--[\s\S]*?(?:-->|$)/g,' ').replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  for(const match of clean.matchAll(/<a\b[^>]*\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))[^>]*>([\s\S]*?)<\/a>/gi)){
    try{
      const url=new URL(decodeEntities(match[1]??match[2]??match[3]),base);url.hash='';
      if(url.protocol!=='https:'||(!directory&&url.origin!==base.origin)||url.username||url.password||url.href===base.href||known.has(urlKey(url.href))
        ||url.href.length>1000||/\/admin\b|\/login\b|\/search\b|\.(?:jpg|png|webp|gif|zip)$/i.test(url.pathname)
        ||[...url.searchParams.keys()].some(k=>!/^(?:id|p|page|year|month|n)$/.test(k)))continue;
      let title=cleanHtml(match[4].replace(/<[^>]*>/g,' ')).trim();
      const eventSource=!directory&&!['lodging','overseas-cafe'].includes(source.topicScope);
      if(eventSource&&(!title||/^(?:詳しくはこちら|詳細|詳細はこちら|もっと見る)$/.test(title))){
        const label=match[0].split('>',1)[0].match(/\saria-label\s*=\s*(?:"([^"]+)"|'([^']+)')/i)
          ??match[4].match(/<img\b[^>]*\salt\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
        if(label)title=cleanHtml(label[1]??label[2]).trim();
      }
      if(directory){
        // Store a regional association lead without visiting or sharing its external URL.
        if(url.origin===base.origin||!publicUrl(url.href)||url.port||url.search||title.length>100
          ||!/(?:北海道|東京都|京都府|大阪府|.{2,3}県)/u.test(title)
          ||!/(?:ろう|聴覚|聴力|聴障)/u.test(title)||!/(?:協会|連盟|福祉会)/u.test(title))continue;
        out.set(url.href,{id:'source-lead-'+evidenceHash(url.href).slice(0,24),sourceId:source.id,sourceUrl:source.url,
          url:url.href,title,status:'unverified-source',publicationApproved:false,reviewedAt:null});
        continue;
      }
      // Opt-in path restriction keeps a specialist site's service/navigation links out.
      if(source.restrictCandidatePaths===true&&!(Array.isArray(source.candidatePathPrefixes)
        &&source.candidatePathPrefixes.some(p=>typeof p==='string'&&p.startsWith('/')&&url.pathname.startsWith(p))))continue;
      if(source.topicScope==='overseas-cafe'&&nonVenueLink(url.href,title))continue;
      // In museum listings, e.g. 「紙で船をつくろう」 and 「視覚障害」 alone
      // are not a hearing-related topic. Keep the broader matching for specialist feeds.
      const subject=eventSource&&source.hearingTopicOnly===true
        ? /手話|筆談|ろう(?:者|あ|児|学校|文化|教育|通訳)|盲ろう|難聴|聴覚障|中途失聴|要約筆記|文字通訳|字幕|情報保障|ヒアリングループ/
        : /手話|筆談|ろう|難聴|盲ろう|聴覚|中途失聴|要約筆記|文字通訳|字幕|情報保障|ヒアリングループ/;
      const conversation=eventSource&&/(?:しゅわ(?:べり|カフェ|サロン)|手話(?:de|で)(?:話そう|話す|お話|おはなし|しゃべろう)|手話クラブ|サイレント喫茶|筆談交流|手話交流|手話サークル.{0,16}(?:見学|体験|開催))/.test(title.normalize('NFKC'));
      const relevant=subject.test(title);
      const activity=/(?:手話教室|開催|公演|交流|カフェ|講座|講演|上映|募集|イベント|喫茶|観劇|舞台|例会|集い|つどい|研修|説明会|体験会|企画|支援|サポート|手話べり|おしゃべり|読書会|サロン|お茶会|茶話会|ツアー|ギャラリートーク|展覧会|展示|鑑賞会|演奏会|ワークショップ|見学会|〆切)/.test(title);
      // A previously read named cafe series may omit "sign" in its headline.
      // Exact configured names and paths only; this does not verify a new date.
      const namedCafe=source.discoveryGroup==='cafe'&&Array.isArray(source.cafeTitleTerms)
        &&Array.isArray(source.candidatePathPrefixes)&&source.candidatePathPrefixes.some(p=>p.startsWith('/')&&url.pathname.startsWith(p))
        &&source.cafeTitleTerms.some(term=>typeof term==='string'&&term.length>=4&&title.includes(term));
      // A deliberately configured specialist section may contain generic titles.
      // This only discovers a link: the official body still decides relevance.
      const specialist=source.topicScope==='hearing-specialist'&&Array.isArray(source.candidatePathPrefixes)
        &&source.candidatePathPrefixes.some(prefix=>prefix.startsWith('/')&&url.pathname.startsWith(prefix))&&activity;
      const lodging=source.topicScope==='lodging'&&/(?:ゲストハウス|民泊|民宿|宿泊|旅館|ホステル|ペンション)/.test(title)
        &&(relevant||source.specialistVerified===true);
      const overseas=source.topicScope==='overseas-cafe'&&(/(?:deaf|signing|sign language|gebaerden|gebärden|sourd|sord|手語|手话|手話|수어)/iu.test(title)&&/(?:caf[eé]|coffee|tea|store|restaurant|bar|カフェ|咖啡|카페)/iu.test(title)||source.operatorVerified===true&&/(?:caf[eé]|coffee|tea ?house|store|location|branch)/iu.test(title));
      const shortEvent=conversation||eventSource&&/(?:手話(?:カフェ|サロン|喫茶|べり|交流会)|筆談カフェ|字幕上映)/.test(title);
      if((title.length<8&&!shortEvent)||title.length>180||!(source.topicScope==='overseas-cafe'?overseas:source.topicScope==='lodging'?lodging:conversation||relevant&&activity||specialist||namedCafe))continue;
      out.set(url.href,{id:'discovery-'+evidenceHash(url.href).slice(0,24),sourceId:source.id,sourceUrl:source.url,url:url.href,title,
        status:'unverified-candidate',publicationApproved:false,reviewedAt:null});
      if(!eventSource&&out.size>=24)break;
    }catch{/* Malformed links never become candidates. */}
  }
  return [...out.values()];
}
export function selectDiscoverySources(sources,checks={},attempted=[],limit=null){
  const used=new Set(attempted.map(x=>x.sourceId)),remaining=limit===null?Infinity:Math.max(0,limit-attempted.length);
  const ordered=sources.filter(x=>!used.has(x.id)).map((source,index)=>({source,index}))
    .sort((a,b)=>(checks[a.source.id]?.url===a.source.url?checks[a.source.id].attemptedAt:'').localeCompare(
      checks[b.source.id]?.url===b.source.url?checks[b.source.id].attemptedAt:'')||a.index-b.index).map(x=>x.source);
  const cafe=ordered.filter(x=>x.discoveryGroup==='cafe'),other=ordered.filter(x=>x.discoveryGroup!=='cafe'),out=[];
  // Interleave both domestic queues even when a slow source exhausts the time window.
  if(limit===null){
    for(let i=0;i<Math.max(cafe.length,other.length);i++){
      if(cafe[i])out.push(cafe[i]);
      if(other[i])out.push(other[i]);
    }
    return out;
  }
  // Weekly lodging and overseas pools retain their own limits.
  const half=Math.floor(limit/2);
  const add=(list,count)=>{for(const source of list.slice(0,count))if(out.length<remaining)out.push(source);};
  add(cafe,Math.max(0,half-attempted.filter(x=>x.discoveryGroup==='cafe').length));
  add(other,Math.max(0,half-attempted.filter(x=>x.discoveryGroup!=='cafe').length));
  for(const source of ordered)if(out.length<remaining&&!out.includes(source))out.push(source);
  return out;
}
export async function runSourceDiscovery({stateDir,sources,knownUrls=[],reviewedSources=[],now=Date.now(),fetchResource=fetchThumbnailResource,weeklyLodging=false,weeklyOverseas=false,resume,deadline,clock=()=>performance.now()}){
  const limit=weeklyLodging||weeklyOverseas?8:null;
  if(!Array.isArray(sources)||(limit!==null&&sources.length>100)||new Set(sources.map(x=>x.id)).size!==sources.length
    ||sources.some(x=>!x.id||new URL(x.url).protocol!=='https:'))throw new Error('Invalid discovery sources');
  const jst=new Date(now+9*3600000),day=jst.toISOString().slice(0,10);
  // Saturday week start; a missed Saturday is caught up once on the next run.
  const week=new Date(Date.UTC(jst.getUTCFullYear(),jst.getUTCMonth(),jst.getUTCDate()-((jst.getUTCDay()+1)%7))).toISOString().slice(0,10);
  const path=join(stateDir,weeklyOverseas?'overseas-cafe-discovery.json':weeklyLodging?'lodging-discovery.json':'curation-discovery.json');let old;
  try{old=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const signature=evidenceHash(JSON.stringify({version:weeklyOverseas?4:weeklyLodging?3:8,sources,knownUrls:[...new Set(knownUrls)].sort(),
    ...(!weeklyOverseas&&!weeklyLodging?{reviewedSources}:{})}));
  const samePeriod=(weeklyLodging||weeklyOverseas)?old?.week===week:old?.day===day;
  if(samePeriod&&old.signature===signature&&!old.timeDeferred)return {reused:true,coverage:old.coverage??null,scanned:old.results.length,attemptedThisRun:0,candidates:old.candidates.length,newCandidates:0};
  // Keep same-day attempts even if today's publication URLs or source config change.
  const candidates=new Map((old?.candidates??[]).map(x=>[x.url,x])),results=samePeriod?[...old.results]:[];
  const excludedCandidates=[...(old?.excludedCandidates??[])];
  if(weeklyOverseas)for(const [url,candidate] of candidates)if(nonVenueLink(url,candidate.title)){
    excludedCandidates.push({...candidate,excludedAt:new Date(now).toISOString(),reason:'non-venue-operation-link'});candidates.delete(url);
  }
  const sourceChecks={...(old?.sourceChecks??{})};
  const watched=new Map((old?.watchedPages??[]).map(x=>[x.sourceId,x]));
  for(const result of old?.results??[]){const source=sources.find(x=>x.id===result.sourceId);
    if(source&&!sourceChecks[source.id])sourceChecks[source.id]={url:source.url,attemptedAt:old.generatedAt};}
  let newCandidates=resume&&samePeriod&&old.signature===signature?old.newCandidates:0;
  const directoryIds=new Set(sources.filter(s=>s.topicScope==='regional-member-directory').map(s=>s.id));
  const sourceLeads=new Map((old?.sourceLeads??[]).filter(x=>directoryIds.has(x.sourceId)).map(x=>[x.url,x]));
  const selected=selectDiscoverySources(sources,sourceChecks,results,limit);
  // Keep the extra work bounded within the existing service timeout.
  const end=deadline??clock()+150_000,priorCount=results.length-(resume?.attemptedThisRun??0);
  for(const source of selected){
    if(limit===null&&clock()>=end)break;
    try{
      const response=await fetchResource(source.url,{userAgent:'Codex-DeafNavi-Verification',maxBytes:800000,timeoutMs:15000,allowUrl:url=>url===source.url});
      if(response.status!==200||!/text\/html|application\/xhtml\+xml/i.test(response.headers?.['content-type']??''))throw new Error('unavailable');
      const directory=directoryIds.has(source.id);
      const parsed=discoverLinks(response.text,source,directory?[]:knownUrls);
      const visible=cleanHtml(response.text.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' '));
      if(directory&&!parsed.length||source.expectedPageText&&!visible.includes(source.expectedPageText)){
        results.push({sourceId:source.id,discoveryGroup:source.discoveryGroup??'other',status:'structure-unconfirmed',candidates:null});
        sourceChecks[source.id]={url:source.url,attemptedAt:new Date(now).toISOString()};
        continue;
      }
      const found=directory?parsed.filter(lead=>!sources.some(s=>s.url===lead.url)):parsed;
      if(directory){
        for(const [url,lead] of sourceLeads)if(lead.sourceId===source.id)sourceLeads.delete(url);
        for(const lead of found)sourceLeads.set(lead.url,{...lead,lastSeenAt:new Date(now).toISOString()});
      }
      // Rolling announcements can add dates without adding a link (store pages,
      // recurring calendars). Only configured pages are watched; no text is sent
      // to AI and an unchanged known URL never counts as a new event.
      if(source.watchPage===true&&!weeklyLodging&&!weeklyOverseas){
        const body=response.text.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
        const documentHash=evidenceHash(cleanHtml(body.replace(/<[^>]*>/g,' ')));
        const prior=watched.get(source.id),stamp=new Date(now).toISOString();
        watched.set(source.id,{id:'source-page-'+evidenceHash(source.url).slice(0,24),sourceId:source.id,url:source.url,
          documentHash,firstSeenAt:prior?.firstSeenAt??stamp,changedAt:prior?.documentHash===documentHash?prior.changedAt:stamp,
          fetchedAt:stamp,publicationApproved:false,reviewedAt:null});
      }
      for(const candidate of directory?[]:found){const prior=candidates.get(candidate.url);if(!prior)newCandidates++;
        candidates.set(candidate.url,{...prior,...candidate,firstSeenAt:prior?.firstSeenAt??new Date(now).toISOString(),lastSeenAt:new Date(now).toISOString()});}
      results.push({sourceId:source.id,discoveryGroup:source.discoveryGroup??'other',status:'fetched',candidates:directory?0:found.length,...(directory?{sourceLeads:found.length}:{})});
    }catch{results.push({sourceId:source.id,discoveryGroup:source.discoveryGroup??'other',status:'unavailable',candidates:null});}
    sourceChecks[source.id]={url:source.url,attemptedAt:new Date(now).toISOString()};
  }
  const pending=[...candidates.values()].filter(x=>!knownUrls.includes(x.url));
  // Tied daily entries come from the same scan. A stable sort keeps the
  // publisher's link order within a source instead of sorting by URL hash.
  // This is a review priority only and does not determine any event date.
  const weekly=weeklyOverseas||weeklyLodging;
  const reviewQueue=pending.sort((a,b)=>b.firstSeenAt.localeCompare(a.firstSeenAt)||(weekly?a.id.localeCompare(b.id):0)).map(x=>({id:x.id,url:x.url,sourceId:x.sourceId,
    reason:'official-body-and-sharing-review-required',publicationApproved:false}));
  for(const page of watched.values()){
    if(!sources.some(s=>s.id===page.sourceId&&s.url===page.url&&s.watchPage===true))continue;
    const reviewed=reviewedSources.some(t=>t.sourceUrl===page.url&&t.officialVerified===true&&t.sourceMode==='html'
      &&t.approvedDocumentHash===page.documentHash&&Number.isFinite(Date.parse(t.sharingReviewedAt))&&Date.parse(t.sharingReviewedAt)<=now);
    if(!reviewed){
      // Keep the revision even if a second source linked to this same page.
      const index=reviewQueue.findIndex(x=>x.url===page.url);
      const revision={...page,reason:'rolling-source-body-review-required'};
      if(index<0)reviewQueue.push(revision);
      else reviewQueue[index]=revision;
    }
  }
  if(!weeklyLodging&&!weeklyOverseas){
    const cafes=new Set(sources.filter(s=>s.discoveryGroup==='cafe').map(s=>s.id));
    for(const entry of reviewQueue)if(cafes.has(entry.sourceId))entry.discoveryGroup='cafe';
  }
  const pendingLeads=[...sourceLeads.values()].filter(lead=>!sources.some(s=>s.url===lead.url));
  for(const lead of pendingLeads)reviewQueue.push({id:lead.id,url:lead.url,sourceId:lead.sourceId,
    directoryUrl:lead.sourceUrl,title:lead.title,reason:'regional-source-entry-review-required',publicationApproved:false});
  const attemptedIds=new Set(results.map(r=>r.sourceId));
  const coverage={configured:sources.length,fetched:results.filter(r=>r.status==='fetched').length,
    unavailable:results.filter(r=>r.status==='unavailable').length,structureUnconfirmed:results.filter(r=>r.status==='structure-unconfirmed').length,
    unattempted:sources.filter(s=>!attemptedIds.has(s.id)).length};
  const attemptedThisRun=results.length-priorCount,timeDeferred=coverage.unattempted;
  const report={version:1,day,...(weekly?{}:{reviewLimit:limit,timeDeferred}),...((weeklyLodging||weeklyOverseas)?{week}:{}),signature,generatedAt:new Date(now).toISOString(),results,sourceChecks,candidates:[...candidates.values()],newCandidates,reviewQueue,
    ...(weeklyOverseas?{excludedCandidates}:{}),...(!weeklyOverseas&&!weeklyLodging?{watchedPages:[...watched.values()]}:{}),
    coverage,...(directoryIds.size?{sourceLeads:pendingLeads}:{}),
    scope:directoryIds.size?'registered-sources-rolling-pages-and-regional-directory-leads':!weeklyOverseas&&!weeklyLodging?'registered-source-links-and-configured-rolling-pages':'registered-source-links-only',publicationApproved:false};
  const tmp=path+'.tmp-'+randomUUID();await writeFile(tmp,JSON.stringify(report,null,2)+'\n',{mode:0o600});await rename(tmp,path);
  return {reused:false,coverage,scanned:results.length,attemptedThisRun,...(weekly?{}:{reviewLimit:limit,timeDeferred}),candidates:candidates.size,newCandidates,
    unavailable:results.filter(x=>x.status==='unavailable').length};
}
