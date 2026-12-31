import { retryTime } from './world-search.mjs';
import { institutionFeeds, institutionList } from './world-institutions.mjs';
import {journalByUrl} from './world-journals.mjs';

const MAX_AGE = 48 * 3600_000;
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Reapply the same source, relevance and publication-date checks on every use.
// Store only the previously accepted headline, permalink and original date.
function restore(saved, job, parse, now) {
  const xml = saved.items.map(({ id, title, publishedAt }) =>
    '<item><link>' + escape(id) + '</link><title>' + escape(title) +
    '</title><pubDate>' + escape(publishedAt) + '</pubDate></item>').join('');
  return parse(xml, job, now);
}

function validCache(saved, now) {
  const age = now - Date.parse(saved?.checkedAt);
  return age >= 0 && age <= MAX_AGE && Array.isArray(saved.items)
    && saved.items.every(item => item && ['id','title','publishedAt'].every(key => typeof item[key] === 'string'));
}

function validators(headers) {
  const etag = headers.get('etag');
  const modified = headers.get('last-modified');
  return {
    ...(/^(?:W\/)?"[!#-~]{1,150}"$/.test(etag) && { etag }),
    ...(Number.isFinite(Date.parse(modified)) && { modified: new Date(modified).toUTCString() }),
  };
}

// Some publishers append XML comments after the document element. Never
// parse their contents as articles or discard a trailing error page.
function trimFeedFooter(xml) {
  const end = xml.lastIndexOf('</rss>');
  if (end < 0) return xml;
  const tail = xml.slice(end + 6);
  return tail.replace(/<!--[\s\S]*?-->/g, '').trim() ? xml : xml.slice(0, end + 6);
}

function feedError(res, xml) {
  if (res.status === 202) return 'AcceptedButNotReady';
  if (res.status !== 200) return 'HTTP' + res.status;
  if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(xml)) return 'HTML';
  if (!/<rss\b/i.test(xml) || !/<channel\b/i.test(xml) || !/<\/channel>\s*<\/rss>\s*$/i.test(xml)) return 'InvalidFeed';
  return null;
}

export async function readOfficialFeed(job, request, parse, { previous, now = Date.now } = {}) {
  const time = now();
  const prior = previous?.feeds?.[job.url];
  const saved = validCache(prior, time) ? prior : null;
  const result = { sourceName: job.name, status: null, accepted: null };
  const checkedAt = new Date(time).toISOString();
  let retryAt = null;
  function interrupted(reason) {
    const items = saved ? restore(saved, job, parse, time) : [];
    const failures = (prior?.failures ?? 0) + (reason === 'Cooldown' ? 0 : 1);
    Object.assign(result, { error: reason, failures, reused: items.length, lastVerifiedAt: saved?.checkedAt ?? null, retryAt });
    return { result, items, cache: { ...saved, failures, retryAt } };
  }

  if (Date.parse(prior?.retryAt) > time) {
    retryAt = prior.retryAt;
    return interrupted('Cooldown');
  }
  const headers = {};
  if (saved?.etag) headers['If-None-Match'] = saved.etag;
  if (saved?.modified) headers['If-Modified-Since'] = saved.modified;
  try {
    const res = await request(job.url, { headers });
    result.status = res.status;
    if (res.url && new URL(res.url).origin !== new URL(job.url).origin) {
      await res.body?.cancel();
      return interrupted('UnexpectedOrigin');
    }
    if (res.status === 304 && saved && Object.keys(headers).length) {
      const items = restore(saved, job, parse, time);
      result.accepted = items.length;
      result.revalidated = true;
      return { result, items, cache: { ...saved, ...validators(res.headers), checkedAt, failures: 0, retryAt: null } };
    }
    if ([401, 403, 429, 503, 202].includes(res.status)) {
      retryAt = new Date(retryTime(res.headers.get('retry-after'), time)).toISOString();
    }
    if (res.status !== 200) await res.body?.cancel();
    const feed=institutionFeeds.find(f=>f.url===job.url)??journalByUrl.get(job.url);
    const desk=journalByUrl.get(job.url), metadata={};
    const xml = res.status === 200 ? trimFeedFooter(feed?await institutionList(res,feed,metadata):await res.text()) : '';
    const error = feedError(res, xml);
    if (error) return interrupted(error);
    if(feed){
      const entries=[...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];
      const count=entries.length;
      const dates=[];
      const dated=entries.filter(m=>{
        const s=/<pubDate\b[^>]*>([^<]+)<\/pubDate>/i.exec(m[1])?.[1].trim();
        if(!Number.isFinite(Date.parse(s))||feed.format==='rss'&&!/(?:Z|GMT|UTC|[+-]\d\d:?\d\d)$/.test(s))return false;
        dates.push(Date.parse(s));
        return true;
      }).length;
      if(!count||!dated)return interrupted('MissingPublishedDates');
      // These diagnostics stay in the private feed cache. A 304 does not
      // generate a new observation or reset the volume baseline.
      result.inventory={count,undated:count-dated,drop:count*2<(saved?.inventory?.count??0)};
      if(desk)Object.assign(result.inventory,metadata,{latestPublished:new Date(Math.max(...dates)).toISOString(),
        limit:desk.format==='posts'?100:null,week:dates.filter(d=>d<=time&&time-d<=604800000).length});
    }
    const items = parse(xml, job, time);
    result.accepted = items.length;
    const cache = { checkedAt, ...validators(res.headers), ...(feed&&{inventory:result.inventory}),
      items: items.map(({id, originalTitle, publishedAt}) => {
        const item={id,title:originalTitle,publishedAt};
        if(desk){
          const prior=saved?.items.find(x=>x.id===id&&x.title===originalTitle&&x.publishedAt===publishedAt);
          item.firstSeenAt=prior?.firstSeenAt??checkedAt;
        }
        return item;
      }) };
    return { result, items, cache };
  } catch (err) {
    return interrupted(err.name || 'FetchError');
  }
}
