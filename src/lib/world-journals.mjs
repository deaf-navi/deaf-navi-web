import {createHash} from 'node:crypto';

// Each publisher has two independently revalidated, fixed same-origin lists.
// Keep their status slots separate, but credit only one observation per story.
const publishers=[
  ['voginfo.ru','ВОГ'],
  ['kuurojenliitto.fi','Kuurojen Liitto'],
  ['www.taubenschlag.de','Taubenschlag'],
  ['www.gebaerdenwelt.tv','Gebärdenwelt'],
];
const posts='wp-json/wp/v2/posts?per_page=100&_fields=id,date_gmt,modified_gmt,link,title';
export const journalFeeds=publishers.flatMap(([host,name])=>{
  const root='https://'+host+'/';
  return ['rss','posts'].map(format=>({
    root,format,name:name+(format==='rss'?' · RSS':' · Posts'),region:'europe_cis',
    url:root+(format==='rss'?'feed/':posts)
  }));
});
export const journalByUrl=new Map(journalFeeds.map(f=>[f.url,f]));
export const journal=a=>a.sourceMode==='official-feed'&&journalFeeds.find(f=>a.sourceUrl===f.root);
export function journalLink(id,root){
  if(typeof id!=='string'||id.length>1024||!id.startsWith(root))return false;
  try{
    const u=new URL(id), path=decodeURIComponent(u.pathname);
    return u.origin+'/'===root&&u.href===id&&!/[?#\\]/.test(id)&&!/%(?:2f|5c|25)/i.test(id)&&
      /^\/[\p{L}\p{M}\p{N}_-]+(?:\/[\p{L}\p{M}\p{N}_-]+)*\/?$/u.test(path)&&
      !/^\/(?:feed|wp-|author\/|tag\/|category\/|page\/)/i.test(path);
  }catch{return false;}
}

// Discovery only. A publisher name by itself is never
// sufficient. Subtitles are a discovery cue on the specialist Russian desk.
export function journalTopic(t){
  return /(?:gebärdensprache|gebärden(?:dolmetsch|kurs)|gehörlos|schwerhör|taub(?:e|heit)|kuuro|viittoma(?:kiel|merk)|глух|жестов\p{L}* язык|сурдоперевод|субтитр|слабослыш|deaflympics?|gebärdensprachdolmetsch|(?<!\p{L})(?:ржя|dgs|ögs|deaf|sign language)(?!\p{L}))/iu.test(t)&&
    !/(?:tone[- ]deaf|deaf ears|глух(?:ая|ой) (?:ночь|лес)|taube[nr]? ohr)/iu.test(t);
}

export const editionKey=a=>createHash('sha256').update(JSON.stringify([
  'journal-1',a.id,a.originalTitle,a.sourceUrl,a.sourceMode,a.publishedAt,a.topic
])).digest('hex');

export function mergeJournals(jobs,results){
  const byUrl=new Map(jobs.map((j,i)=>[j.url,results[i]]));
  const keys=[],articles=[],metrics=[];
  for(let i=0;i<journalFeeds.length;i+=2){
    const [rss,api]=journalFeeds.slice(i,i+2).map(f=>byUrl.get(f.url));
    if(!rss&&!api)continue;
    const row={paired:0,single:0,conflict:0,unavailable:0};
    metrics.push(row);
    const lists=[rss,api].map(result=>{
      const items=new Map();
      if(result?.result.accepted==null){row.unavailable++;return items;}
      for(const a of result.items){
        items.set(a.id,items.has(a.id)?null:a);
      }
      return items;
    });
    for(const id of new Set(lists.flatMap(m=>[...m.keys()]))){
      const [a,b]=lists.map(m=>m.get(id));
      if(a===null||b===null||(a&&b&&editionKey(a)!==editionKey(b))){
        row.conflict++;
        continue;
      }
      // Retain single sightings in the private per-channel cache for the
      // next comparison. Never let a failed or stale path certify a story.
      if(!a||!b){row.single++;continue;}
      articles.push(a);
      keys.push(editionKey(a));
      row.paired++;
    }
  }
  return {keys,articles,metrics};
}
