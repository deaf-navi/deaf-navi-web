// Manual only. No timer or public HTTP route can invoke this tool.
// An editor checks the exact article and draft in the private spool before export.
import {readFileSync} from 'node:fs';
import {releaseHash,validateRelease,provider} from '../../src/lib/world-release.mjs';
import {storyKey} from '../../src/lib/world-queue.mjs';
const [key,digest,ack]=process.argv.slice(2);
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const home='/var/lib/deafnavi-world/';
const q=read(home+'queue.json'), r=q.rows[key];
if(!r||!r.end||r.phase!=='review'||r.hold||!r.passed||q.reviewRequired.includes(key)||
  storyKey(r.article)!==key||r.fingerprint!==digest||releaseHash([r.version,r.article,r.draft])!==digest||
  ack!=='--verified-source-translation-no-personal-or-medical-data'||Date.now()/1000-r.first>14*86400)
  throw Error('Private hold or missing exact review');
const current=read('/srv/deafnavi/current/articles-world.json').articles;
if(q.published[key]||current.some(a=>a.id===r.article.id||a.originalTitle===r.article.originalTitle))
  throw Error('Already published');
const article={};
for(const k of ['id','sourceUrl','sourceName','sourceMode','publishedAt','originalTitle','originalSummary',
 'topic','topicLabel','region','regionLabel','discoveryRegion','sourceDomain','sourcePriority','curationScore']){
  if(['string','number'].includes(typeof r.article[k]))article[k]=r.article[k];
}
Object.assign(article,{title:r.draft[0],summary:r.draft[1],translationProvider:provider});
const approval={digest:releaseHash(article),publicOnly:true,sourceVerified:true,translationVerified:true,reviewedAt:new Date().toISOString()};
validateRelease({article,approval},read(home+'publication-review-world.json'));
process.stdout.write(JSON.stringify({article,approval}));
