"""Root-owned spool. Only approved copies can enter the read-only public outbox."""
from datetime import datetime, timezone, timedelta
from hashlib import sha256
from pathlib import Path
from base64 import b64encode
import subprocess
import fcntl
import grp
import json
import os
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from guard import ROOT, run, Pause
from context_review import POLICY, binding

DB = ROOT/'queue.json'
PUBLIC = Path('/srv/deafnavi/world-export/status.json')
NOTICES = PUBLIC.with_name('auto.json')
LIVE = Path('/srv/deafnavi/current/articles-world.json')
MODEL = 'hy-mt3-q4-terms1'
DAY = 86400
TZ = timezone(timedelta(hours=9))


def stamp():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z')


def slot(now):
    today = datetime.fromtimestamp(now, TZ)
    return max((today.replace(hour=h, minute=10, second=0, microsecond=0)-timedelta(days=d)).timestamp()
               for h in (6,12,18) for d in (0,1)
               if (today.replace(hour=h,minute=10,second=0,microsecond=0)-timedelta(days=d)).timestamp() <= now)


def encoded(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':')).encode()


def hashof(x):
    return sha256(encoded(x)).hexdigest()


def save(path, obj):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as tmp:
        tmp.write(encoded(obj))
        tmp.flush()
        if path in (PUBLIC,NOTICES):
            os.fchown(tmp.fileno(),0,grp.getgrnam('caddy').gr_gid)
            os.fchmod(tmp.fileno(),0o640)
        os.fsync(tmp.fileno())
    os.replace(tmp.name,path)
    fd = os.open(path.parent,os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def enqueue(q, article, initial=False):
    key = hashof([article['id'],article['originalTitle'],article['originalSummary']])
    if key in q['rows']:
        if article['publishedAt'] != q['rows'][key]['article']['publishedAt']:
            q['rows'][key]['hold'] = True
        return
    conflict=False
    for old in q['rows'].values():
        if old['article']['id']==article['id']:
            old['hold']=True
            conflict=True
    q['rows'][key] = dict(article=article, first=time.time(), initial=initial, hold=conflict or key in q['reviewRequired'],
                          version=MODEL, phase='waiting', attempts=0)


def bootstrap():
    state = json.loads((ROOT/'world-translation.json').read_bytes())
    c = json.loads((ROOT/'world-collection.json').read_bytes())
    q = dict(rows={}, published=state['published'],reviewRequired=state['reviewRequired'],collection=c,
             lastSlot=slot(datetime.fromisoformat(c['checkedAt'].replace('Z','+00:00')).timestamp()),
             stop='',stops=0,resumes=0,processed=0)
    for entry in state['pending']:
        enqueue(q,entry['article'],True)
    if len(q['rows']) != len(state['pending']):
        raise ValueError('migration count')
    if DB.exists():
        raise FileExistsError('queue')
    save(DB,q)
    return q


def status(q):
    rows = list(q['rows'].values())
    count = lambda phase: sum(r['phase']==phase for r in rows)
    ready=sum(r.get('auto') in ('ready','direct') and r['phase']=='review' for r in rows) if not q['stop'] else 0
    direct=sum(r.get('auto')=='direct' and r['phase']=='review' for r in rows) if ready else 0
    info = dict(waiting=count('waiting'),review=count('review')-ready,failed=count('failed'),
                ready=ready,direct=direct,delivered=count('delivered'),
                directDelivered=sum(r.get('directDelivered',False) for r in rows),
                passed=sum(r.get('passed',False) for r in rows if r['phase']=='review')-ready,processed=q['processed'],
                paused=bool(q['stop']),stops=q['stops'],resumes=q['resumes'])
    c = q['collection']
    s = c['sourceHealth']['search']
    counts = {k:int(s[k]) for k in ('configured','planned','deferred','requested','succeeded','empty','failed',
                                  'rateLimited','skipped','accepted','covered24h')}
    counts['recent']={k:int(s['recent'][k]) for k in ('planned','succeeded')}
    counts['warmingUp']=bool(s['warmingUp'])
    direct = [{k:int(row[k]) if row.get(k) is not None else None for k in
              ('status','accepted','failures','reused','revalidated')} for row in c['sourceHealth']['direct']]
    counts['rateStop']=s.get('stopReason') in ('http-429','cooldown')
    return dict(version=1,checkedAt=c['checkedAt'],updatedAt=stamp(),search=counts,direct=direct,local=info)


def checkpoint(q,checking=False):
    save(DB,q)
    report=status(q)
    report['local']['checking']=checking
    save(PUBLIC,report)


def collect(q, previous, now):
    data=run('collect',dict(previous=previous,published=q['published'],collection=q['collection'],
                            queued=[r['article'] for r in q['rows'].values()],
                            ledger=json.loads((ROOT/'publication-review-world.json').read_bytes())))
    q.update(collection=data['collection'],published=data['published'],lastSlot=slot(now))
    titles={a['originalTitle'] for a in previous}
    for r in q['rows'].values():
        if r['article']['originalTitle'] in titles:
            r['hold']=True
    # Deduplication must not hide a re-dated or overwritten queue entry.
    for a in data['observations']:
        key=hashof([a['id'],a['originalTitle'],a['originalSummary']])
        for old,r in q['rows'].items():
            if r['article']['id']==a['id'] and (key!=old or r['article']['publishedAt']!=a['publishedAt']):
                r['hold']=True
    for a in data['fresh']:
        enqueue(q,a)
    save(DB,q)


def translate(q, group, previous):
    texts = list(dict.fromkeys(r['article'][field] for r in group for field in ['originalTitle','originalSummary']))
    pairs=[]
    for start in range(0,len(texts),5):
        rows=[dict(i=i,original=t) for i,t in enumerate(texts[start:start+5])]
        output=sorted(run('translate',rows),key=lambda r:r['i'])
        if len(output)!=len(rows):
            raise Pause('length')
        for src,out in zip(rows,output):
            if out['i']!=src['i'] or (out['stop']!='tooLong' and out['hash']!=sha256(src['original'].encode()).hexdigest()):
                raise Pause('binding')
            pairs.append(dict(original=src['original'],text=out['text'],stop=out['stop']))
    warnings=run('check',pairs)
    matches=run('score',dict(pairs=pairs,comparison=[x['originalTitle'] for x in previous]))
    if not len(warnings)==len(matches)==len(pairs):
        raise Pause('score')
    for r in group:
        a=r['article']
        indices=[texts.index(a[k]) for k in ['originalTitle','originalSummary']]
        r['draft']=[pairs[i]['text'] for i in indices]
        r['warnings']=sorted(set(w for i in indices for w in warnings[i]))
        r['match']=all(matches[i] for i in indices)
        r['passed']=r['match'] and not r['warnings']
        r['end']=all(pairs[i]['stop']=='eogToken' and pairs[i]['text'] for i in indices)
        r['phase']='review' if r['end'] else ('waiting' if r['attempts']<2 else 'failed')
        r['finished']=stamp()
        r['fingerprint']=hashof([r['version'],a,r['draft']])
        q['processed']+=int(r['end'])
    checkpoint(q,checking=True)


FIELDS = ('id','originalTitle','sourceUrl','sourceMode','publishedAt','topic')


def sign_projection(message):
    # Ed25519 is one-shot. Only a digest goes to openssl, via a private file.
    with tempfile.NamedTemporaryFile() as f:
        f.write(message.encode('ascii'))
        f.flush()
        result=subprocess.run(['/usr/bin/openssl','pkeyutl','-sign','-rawin','-inkey',
                               str(ROOT/'context-signing.pem'),'-in',f.name],
                              capture_output=True,check=True,timeout=8)
    if len(result.stdout)!=64:
        raise Pause('signature')
    return b64encode(result.stdout).decode('ascii')


def batch(q,items):
    b=dict(version=1,checkedAt=q['collection']['checkedAt'],generatedAt=stamp(),
           digest=hashof(items),items=items)
    if items:
        b['policy']=POLICY
        b['signature']=sign_projection(hashof([POLICY,b['checkedAt'],b['generatedAt'],b['digest']]))
    save(NOTICES,b)


def valid_context(review, pair):
    if not isinstance(review,dict) or review.get('id')!=binding(*pair):
        return False
    s=review.get('scores')
    margins=review.get('margins')
    return (isinstance(s,list) and len(s)==12 and all(type(x) is int and 0<=x<=10000 for x in s)
            and isinstance(margins,list) and len(margins)==4 and
            all(type(x) is int and abs(x)<=20000 for x in margins))


def check_context(rows):
    # Reuse only exact matches. Never block a whole slot on a long article.
    todo=[]
    for r in rows.values():
        a=r['article']
        pair=[a['originalTitle'],r['draft'][0]]
        if a['originalTitle']!=a['originalSummary'] or not all(t and len(t)<=180 for t in pair):
            r.pop('context',None)
            continue
        if not valid_context(r.get('context'),pair):
            r.pop('context',None)
            if time.time()-r['first']<=14*DAY:
                todo.append((r,pair))
    # Bound each cycle. The next heartbeat resumes unreviewed pairs.
    group=todo[:20]
    if not group:
        return
    out=run('context',[pair for r,pair in group])
    if not isinstance(out,list) or len(out)!=len(group):
        raise Pause('context-size')
    for (r,pair),review in zip(group,out):
        if not valid_context(review,pair):
            raise Pause('context-binding')
        r['context']=review


def assess(q,previous):
    live={hashof([a['id'],a['originalTitle'],a['originalSummary']]):a for a in previous}
    rows={}
    for key,r in q['rows'].items():
        if r['phase']!='review':
            continue
        if key in live and r.get('offered'):
            r['directDelivered']=(live[key].get('translationProvider')=='Hy-MT3 local (automatic)'
                                  and live[key]['title']==r['draft'][0] and live[key]['summary']==r['draft'][1])
            r.update(phase='delivered',auto='delivered')
            q['published'][key]=r['article']['publishedAt']
        else:
            rows[key]=r
    check_context(rows)
    ctx=dict(rows=rows,now=int(time.time()*1000),previous=previous,published=q['published'],
             reviewRequired=q['reviewRequired'],ledger=json.loads((ROOT/'publication-review-world.json').read_bytes()))
    reasons=run('auto',ctx) if rows else {}
    if reasons.keys()!=rows.keys():
        raise Pause('decision')
    items=[]
    for key,r in rows.items():
        reason=reasons[key]
        r.update(auto=reason,checked=stamp())
        if reason not in ('ready','direct'):
            continue
        a=r['article']
        if (r['hold'] or key in live or key in q['reviewRequired'] or key in q['published']
                or not valid_context(r.get('context'),[a['originalTitle'],r['draft'][0]])
                or r['version']!=MODEL or not r['passed'] or not r['end'] or not r['match'] or r['warnings']
                or a['topic']=='health' or a['originalTitle']!=a['originalSummary']
                or key!=hashof([a['id'],a['originalTitle'],a['originalSummary']])
                or r['fingerprint']!=hashof([MODEL,a,r['draft']])):
            raise Pause('binding')
        item={k:a[k] for k in FIELDS}
        if reason=='direct':
            if r['draft'][0]!=r['draft'][1] or not r['draft'][0]:
                raise Pause('binding')
            item['title']=r['draft'][0]
        items.append(item)
        r['offered']=stamp()
    if len(items)>20 or len(encoded(items))>60000:
        raise Pause('length')
    save(DB,q)
    batch(q,items)


def main():
    os.umask(0o077)
    lock=(ROOT/'lock').open('a')
    fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
    if (ROOT/'PAUSE').exists():
        return
    q=json.loads(DB.read_bytes())
    now=time.time()
    if q.get('retryAt',0)>now:
        return
    previous=json.loads(LIVE.read_bytes())['articles']
    try:
        # Leave a valid, unchanged handoff in place during heartbeat-only
        # rechecks. Revoke it before any collection can change a hold.
        for r in q['rows'].values():
            if r.get('auto') in ('ready','direct'):
                r['auto']='pending'
        if not previous:
            raise Pause('snapshot')
        if q.get('stop'):
            from guard import check,monitor
            base=check()
            monitor(base,base,base,0,True)
            time.sleep(5)
            monitor(check(),base,base,0,True)
            q.update(stop='',resumes=q['resumes']+1)
            checkpoint(q)
        # Each slot gets its own attempt. Manual initial catch-up is explicit.
        retry=q['collection'].get('retryAt')
        retry_due=retry and now>=datetime.fromisoformat(retry.replace('Z','+00:00')).timestamp() and not q.get('retried')
        if slot(now)>q['lastSlot'] or '--collect' in sys.argv or retry_due:
            batch(q,[])
            retrying=bool(retry_due and slot(now)==q['lastSlot'])
            collect(q,previous,now)
            q['retried']=retrying
            checkpoint(q,checking='--collect-only' not in sys.argv)
        for r in q['rows'].values():
            if r['phase']=='review' and any(a['id']==r['article']['id'] or a['originalTitle']==r['article']['originalTitle'] for a in previous):
                r['hold']=True
            if r['phase']=='waiting' and r['attempts']>=3:
                r['phase']='failed'
        if '--collect-only' not in sys.argv:
            while time.time()-now < 480:
                pending=[r for r in q['rows'].values() if r['phase']=='waiting']
                if not pending:
                    break
                pending.sort(key=lambda r:(r['attempts'],not r['initial'],r['first']))
                group=pending[:1 if pending[0]['attempts'] else 5]
                for r in group:
                    r['attempts']+=1
                save(DB,q)
                try:
                    translate(q,group,previous)
                except Pause as e:
                    if not str(e).startswith('failed-'):
                        for r in group:
                            r['attempts']-=1
                    raise
            assess(q,previous)
        checkpoint(q)
        print('ok',status(q)['local'])
    except Exception as e:
        reason=str(e) if isinstance(e,Pause) else type(e).__name__
        q.update(stop=reason,stops=q['stops']+1,retryAt=time.time()+270)
        batch(q,[])
        checkpoint(q)
        print('paused',reason,flush=True)
        if reason not in ('pressure','manual','service-memory','http','monitor','service'):
            raise SystemExit(1)


if __name__=='__main__':
    main()
