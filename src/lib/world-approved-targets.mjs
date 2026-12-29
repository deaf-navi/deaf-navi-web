// Sends originals only to the existing authenticated Deaf Navi service, not to
// OpenAI. The actual generation repeats all allowance, privacy and budget checks.
const tickets=new WeakMap();
function origin(article) {
  return {sourceUrl:article.sourceUrl,url:article.id,mode:article.sourceMode,publishedAt:article.publishedAt};
}
// Never serialize review tickets in the queue, article, report or logs.
export function takeWorldReview(article) {
  const worldTicket=tickets.get(article);
  tickets.delete(article);
  return worldTicket ? {worldTicket,world:origin(article)} : {};
}
export async function approvedWorldTargets(articles,{endpoint,headers,request,limit,onAccount,review=false,preview=false,onReview,factsOnly=false}){
  const selected=[];
  const evidence={matched:0,unconfirmed:0};
  const totals={checked:0,manual:0,automatic:0,sensitive:0,source:0,review:0,account:0};
  const size=review?100:600;
  for(let offset=0;offset<articles.length&&(review||selected.length<limit);offset+=size){
    const batch=articles.slice(offset,offset+size);
    for(const article of batch) tickets.delete(article);
    const items=batch.map((article,i)=>({id:String(offset+i),topic:article.topicLabel,
      ...(review?{world:origin(article)}:{}),
      original_title:article.originalTitle,original_summary:article.originalSummary}));
    const payload=review?{items,review:'world-missing-v1',preview}:{items};
    const response=await request(endpoint.replace(/\/generate$/,'/filter-approved'),{method:'POST',headers,body:JSON.stringify(payload)});
    if(!response.ok)throw new Error('Approval preflight unavailable');
    const data=await response.json();
    if(data.success!==true||typeof data.accountReady!=='boolean'||!Array.isArray(data.approvedIds)
      ||new Set(data.approvedIds).size!==data.approvedIds.length||data.approvedIds.some(id=>!items.some(item=>item.id===id))
      ||!data.accountReady&&data.approvedIds.length)throw new Error('Invalid approval preflight');
    onAccount?.(data.accountReady);
    const allowed=new Set(data.approvedIds);
    // Even a valid daily approval of the original is insufficient for
    // automatic fallback. An older service must not select a raw article.
    if (factsOnly && (!review || data.counts?.manual!==0 || data.counts.automatic!==allowed.size))
      throw new Error('World fact review required');
    if (review && data.counts) {
      const c=data.counts;
      if (Object.keys(totals).some(k=>!Number.isSafeInteger(c[k])||c[k]<0)
          || c.checked!==items.length || c.manual+c.automatic!==allowed.size
          || allowed.size+c.sensitive+c.source+c.review+c.account!==c.checked
          || !Array.isArray(data.tickets) || data.tickets.length!==(preview?0:c.automatic)
          || new Set(data.tickets.map(row=>row.id)).size!==data.tickets.length
          || new Set(data.tickets.map(row=>row.ticket)).size!==data.tickets.length
          || data.tickets.some(row=>!allowed.has(row.id)||typeof row.ticket!=='string'||!row.ticket))
        throw new Error('Invalid World sharing review');
      for (const key of Object.keys(totals)) totals[key]+=c[key];
      for (const row of data.tickets) tickets.set(batch[Number(row.id)-offset],row.ticket);
      if(data.officialReview){
        for(const key of Object.keys(evidence)){
          const n=data.officialReview[key];
          if(!Number.isSafeInteger(n)||n<0||n>(key==='matched'?c.automatic:c.review))
            throw new Error('Invalid official confirmation count');
          evidence[key]+=n;
        }
      }
      onReview?.({...totals,...(data.officialReview?{officialReview:{...evidence}}:{})});
    }
    if (!data.accountReady) {
      if(!review || !data.counts) return [];
      continue;
    }
    selected.push(...batch.filter((_,i)=>allowed.has(String(offset+i))));
  }
  if (totals.account) return [];
  return selected.slice(0,limit);
}
