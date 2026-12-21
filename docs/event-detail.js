import {eventDeadline,deadlineLabel,scheduledDateLabel} from './event-deadline.js?v=20261222period';
(()=>{
 const article=document.querySelector('[data-event-detail]');if(!article)return;
 // The minute refresh must not repeat an unchanged status to screen readers.
 const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 function update(){
  const d=article.dataset,now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10),verified=Date.parse(d.verified);
  const past=d.end<today,stale=d.verification!=='verified'||!Number.isFinite(verified)||verified>now||now-verified>=Number(d.recheckMs);
  const state=d.status==='cancelled'?'cancelled':past?'past':stale?'review':d.status==='closed'?'closed':'upcoming';
  const copy={cancelled:['中止の告知','主催者による中止の告知があります。最新の案内をご確認ください。'],past:['過去の開催告知','日程を過ぎた告知の記録です。開催の実施や次回の日程を示すものではありません。'],review:['最新状況は公式案内へ','以下は以前の告知をもとにした情報です。現在の開催・受付状況は、主催者の公式案内でご確認ください。'],closed:['受付終了の告知','主催者が申込受付の終了を告知しています。'],upcoming:[scheduledDateLabel(d.start,d.end,now),'日時・参加条件は変更される場合があります。申込・お出かけ前に公式案内をご確認ください。']}[state];
  setText(article.querySelector('[data-detail-status]'),copy[0]);setText(article.querySelector('[data-detail-notice]'),copy[1]);
  if(['review','past','cancelled'].includes(state))for(const el of document.querySelectorAll('script[type="application/ld+json"]')){
   try{const data=JSON.parse(el.textContent);if(Array.isArray(data))el.textContent=JSON.stringify(data.filter(item=>item['@type']!=='Event'));}catch{}
  }
  for (const node of article.querySelectorAll('[data-event-deadline]')) {
    setText(node,deadlineLabel(eventDeadline({applicationDeadline:node.dataset.eventDeadline,deadlineScope:node.dataset.deadlineScope},now),d.status));
  }
  const retryNote=article.querySelector('[data-source-retry]');if(retryNote)retryNote.hidden=state==='past'||state==='cancelled';
  if(state==='review')document.querySelector('meta[name="robots"]')?.setAttribute('content','noindex,follow');
 }
 update();document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});setInterval(()=>{if(!document.hidden)update()},60000);
})();
