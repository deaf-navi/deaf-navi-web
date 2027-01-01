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
from context_review import POLICY as MODEL_POLICY, binding, clauses
from alignment import VERSION as ALIGN_VERSION

POLICY = MODEL_POLICY+'-evidence-2'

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
                          version=MODEL, phase='waiting', attempts=0, allowTerms=not initial)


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
    return dict(version=1,checkedAt=c['checkedAt'],directCheckedAt=c.get('directCheckedAt',c['checkedAt']),
                updatedAt=stamp(),search=counts,direct=direct,local=info)


def checkpoint(q,checking=False):
    save(DB,q)
    report=status(q)
    report['local']['checking']=checking
    save(PUBLIC,report)


def collect(q, previous, now, publishers_only=False):
    data=run('collect',dict(previous=previous,published=q['published'],collection=q['collection'],
                            publishersOnly=publishers_only,
                            delivered={k:r['deliveredAt'] for k,r in q['rows'].items() if r.get('deliveredAt')},
                            unconfirmed=[k for k,r in q['rows'].items() if r['phase']=='review'
                                         and r.get('auto') in ('source','link','date') and not r['hold']
                                         and not r.get('offered') and k not in q['reviewRequired']],
                            queued=[r['article'] for r in q['rows'].values()],
                            ledger=json.loads((ROOT/'publication-review-world.json').read_bytes())))
    q.update(collection=data['collection'],published=data['published'])
    if not publishers_only:
        q['lastSlot']=slot(now)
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
        key=hashof([a['id'],a['originalTitle'],a['originalSummary']])
        note=data.get('evidence',{}).get(key)
        if note and note.get('publishedAt')==a['publishedAt'] and note.get('route')==a['sourceMode']:
            q['rows'][key].setdefault('intake',dict(note,observedAt=data['collection']['directCheckedAt']))
    save(DB,q)


def translate(q, group, previous, *, terms=False):
    texts = list(dict.fromkeys(r['article'][field] for r in group for field in ['originalTitle','originalSummary']))
    pairs=[]
    for start in range(0,len(texts),5):
        rows=[dict(i=i,original=t,terms=terms) for i,t in enumerate(texts[start:start+5])]
        output=sorted(run('translate',rows),key=lambda r:r['i'])
        if len(output)!=len(rows):
            raise Pause('length')
        for src,out in zip(rows,output):
            if out['i']!=src['i'] or (out['stop']!='tooLong' and out['hash']!=sha256(src['original'].encode()).hexdigest()):
                raise Pause('binding')
            pairs.append(dict(original=src['original'],text=out['text'],stop=out['stop']))
    # Rank the literal notice with the same competing sources as the MT draft.
    # Never add a new comparison source or send either variant to a network task.
    notices={}
    eligible=[r for r in group if not terms and r.get('allowTerms') and not r.get('hold')
              and not r.get('safetyLock') and not r.get('offered')
              and all(isinstance(r['article'].get(f),str) for f in FIELDS)
              and r['article']['originalTitle']==r['article']['originalSummary']]
    if eligible:
        variants=run('check',dict(notices=[{k:r['article'][k] for k in FIELDS} for r in eligible],
                                   now=int(time.time()*1000)))
        if not isinstance(variants,list) or len(variants)!=len(eligible):
            raise Pause('notice-count')
        for r,title in zip(eligible,variants):
            t=r['article']['originalTitle']
            if title is None or title==pairs[texts.index(t)]['text']:
                continue
            if not isinstance(title,str) or not 1<=len(title)<=180:
                raise Pause('notice-text')
            notices[id(r)]=len(pairs)
            pairs.append(dict(original=t,text=title,stop='eogToken'))
    for r in eligible:
        a=r['article']
        if a['originalTitle'][:8].isdigit():
            pairs[texts.index(a['originalTitle'])]['origin']={k:a[k] for k in ('sourceUrl','sourceMode','publishedAt')}
    warnings=run('check',pairs)
    matches=run('score',dict(pairs=pairs,comparison=[x['originalTitle'] for x in previous]))
    if not len(warnings)==len(matches)==len(pairs):
        raise Pause('score')
    for r in group:
        a=r['article']
        indices=[texts.index(a[k]) for k in ['originalTitle','originalSummary']]
        r['draft']=[pairs[i]['text'] for i in indices]
        r['warnings']=sorted(set(w for i in indices for w in warnings[i]))
        r['ranking']=matches[indices[0]] if indices[0]==indices[1] else None
        r['match']=all(isinstance(matches[i],dict) and matches[i].get('match') is True
                       and matches[i].get('id')==binding(texts[i],pairs[i]['text']) for i in indices)
        r['passed']=r['match'] and not r['warnings']
        r['end']=all(pairs[i]['stop']=='eogToken' and pairs[i]['text'] for i in indices)
        r['phase']='review' if r['end'] else ('waiting' if r['attempts']<2 else 'failed')
        r['finished']=stamp()
        r['fingerprint']=hashof([r['version'],a,r['draft']])
        if not terms:
            r.pop('noticeTrial',None)
            if id(r) in notices and r['end']:
                pos=notices[id(r)]
                z=matches[pos]
                title=pairs[pos]['text']
                if not isinstance(z,dict) or z.get('id')!=binding(a['originalTitle'],title):
                    raise Pause('notice-ranking')
                draft=[title,title]
                passed=(not warnings[pos] and z.get('match') is True and z.get('rank')==1
                        and z.get('peer') is False and z.get('tie') is False)
                r['noticeTrial']=dict(draft=draft,match=z['match'],passed=passed,end=True,finished=r['finished'],
                      ranking=z,warnings=warnings[pos],fingerprint=hashof([MODEL,a,draft]))
            q['processed']+=int(r['end'])
    if not terms:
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
    def vector(values,n,lo=0,hi=10000):
        return (isinstance(values,list) and len(values)==n and
                all(type(x) is int and lo<=x<=hi for x in values))
    left,right=map(clauses,pair)
    count=len(left) if 1<len(left)==len(right)<=3 else 0
    parts=review.get('parts')
    return (vector(s,12) and vector(margins,4,-20000,20000)
            and vector(review.get('probes'),6) and vector(review.get('topicContrast'),2,-20000,20000)
            and isinstance(parts,list) and len(parts)==count and all(vector(x,4) for x in parts))


def valid_alignment(ctx):
    a=ctx.get('alignment',{})
    if not isinstance(a,dict) or not ctx.get('id') or a.get('id')!=ctx['id'] or a.get('version')!=ALIGN_VERSION:
        return False
    def legal(x,lo,hi):
        return type(x) is int and lo<=x<=hi
    def scores(v):
        return (isinstance(v,list) and len(v)==4 and all(legal(x,0,10000) for x in v)
                and v[0]+v[1]<=10001 and v[2]+v[3]<=10001)
    return (legal(a.get('count'),2,600) and legal(a.get('rank'),0,a['count'])
            and legal(a.get('lead'),-20000,20000) and legal(a.get('score'),-10000,10000)
            and type(a.get('e5')) is bool and scores(a.get('full'))
            and isinstance(a.get('parts'),list) and len(a['parts'])==len(ctx['parts'])
            and all(scores(s) for s in a['parts']))


def e5_result(x,pair):
    if (not isinstance(x,dict) or x.get('model') is not None or x.get('id')!=binding(*pair)
            or not all(type(x.get(k)) is bool for k in ('match','tie','peer'))
            or not all(type(x.get(k)) is int for k in ('count','rank','gap'))
            or not 2<=x['count']<=600 or not 1<=x['rank']<=x['count'] or x['gap']<0):
        return None
    if x['match'] and (x['rank']!=1 or x['gap']!=0):
        return None
    return x['match'] and not x['tie'] and not x['peer']


def check_alignment(rows,previous):
    todo=[]
    for row in rows.values():
        a=row['article']
        if a['originalTitle']!=a.get('originalSummary'):
            continue
        trial=row.get('termTrial',{})
        for v in (row,row.get('noticeTrial'),trial.get('values') if trial.get('state')=='checked' else None):
            if not v or not v.get('end'):
                continue
            pair=[a['originalTitle'],v['draft'][0]]
            c=v.get('context')
            if not valid_context(c,pair) or valid_alignment(c):
                continue
            todo.append((v,pair))
    if not todo:
        return
    # Bound the expensive work. Unexamined variants cannot leave the spool.
    todo=todo[:20]
    pairs=[p for _,p in todo]
    other=[a['originalTitle'] for a in previous]
    count=min(600,len(set([p[0] for p in pairs]+other)))
    if count<2:
        return
    # A missing score (including legacy rows) is not a disagreement.
    votes=[e5_result(v.get('ranking'),p) for v,p in todo]
    if None in votes:
        scores=run('score',dict(pairs=[dict(original=a,text=b) for a,b in pairs],comparison=other))
        if not isinstance(scores,list) or len(scores)!=len(todo):
            raise Pause('alignment-e5')
        votes=[e5_result(s,p) for s,p in zip(scores,pairs)]
        if None in votes:
            raise Pause('alignment-e5')
    results=run('align',dict(pairs=pairs,comparison=other))
    if not isinstance(results,list) or len(results)!=len(todo):
        raise Pause('alignment-size')
    for (v,pair),result,e5 in zip(todo,results,votes):
        if not isinstance(result,dict) or result.get('count')!=count:
            raise Pause('alignment-count')
        c=v['context']
        record=dict(result,e5=e5)
        if not valid_alignment(dict(c,alignment=record)):
            raise Pause('alignment-binding')
        c['alignment']=record
        matched=record['rank']==1 and record['lead']>0
        v['match']=matched
        v['passed']=matched and not v['warnings']
        # Only a strict top result can be used by a notice alternative.
        v['ranking']=dict(model=ALIGN_VERSION,id=record['id'],rank=record['rank'],match=matched,count=count,
                          gap=max(0,-record['lead']*100),peer=not matched,tie=record['lead']==0)


def check_context(rows):
    # Reuse only exact matches. Never block a whole slot on a long article.
    todo=[]
    for r in rows.values():
        a=r['article']
        pair=[a['originalTitle'],r['draft'][0]]
        if a['originalTitle']!=a['originalSummary'] or not all(t and len(t)<=180 for t in pair):
            r.pop('context',None)
            continue
        # Reassess any retained alternative under this same policy. It may
        # never inherit a verdict from another draft or an older model run.
        trial=r.get('termTrial',{})
        variants=[r]
        if r.get('noticeTrial'):
            variants.append(r['noticeTrial'])
        if trial.get('state')=='checked':
            variants.append(trial['values'])
        for v in variants:
            pair=[a['originalTitle'],v['draft'][0]]
            if not valid_context(v.get('context'),pair):
                v.pop('context',None)
                if time.time()-r['first']<=14*DAY and all(t and len(t)<=180 for t in pair):
                    todo.append((v,pair))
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


TRIAL_FIELDS=('draft','warnings','match','passed','end','finished','fingerprint','context','ranking')


def review_cycle(q,rows,ctx):
    def decisions():
        result=dict(run('auto',ctx))
        audits=result.pop('audits',{})
        comparisons=result.pop('comparisons',{})
        alternatives=result.pop('alternatives',{})
        for k,verdict in alternatives.items():
            rows[k]['noticeTrial']['reason']=verdict
        checks=result.pop('factChecks',None)
        if not isinstance(checks,dict) or checks.keys()!=rows.keys() or result.keys()!=rows.keys():
            raise Pause('decision')
        for k,reason in result.items():
            if reason in ('page','ready','direct') and audits.get(k,{}).get('reason','unchecked') is not None:
                raise Pause('context-audit')
            if reason in ('page','ready','direct') and checks[k] is not None:
                raise Pause('fact-check')
            ctx['rows'][k]['factIssue']=checks[k]
            ctx['rows'][k]['parallel']=comparisons.get(k,{})
            if k in audits:
                ctx['rows'][k]['reviewAudit']=audits[k]
        return result

    # Preserve the original draft. A trial can only replace it after a new
    # verdict that also covers the publication ledger and the page receipt.
    for r in rows.values():
        r.pop('page',None)
        r.pop('pageTime',None)
    reasons=decisions()
    trials={}
    for k,r in rows.items():
        if (reasons[k]=='retry' and not r.get('termTrial') and r.get('allowTerms')
                and not r['hold'] and not r.get('safetyLock') and not r.get('offered')):
            trials[k]=dict(r,attempts=1)
            trials[k].pop('context',None)
            r['termTrial']={'state':'started'}
            if len(trials)>=5:
                break
    if trials:
        # Reserve first. A restart or load pause cannot start another translation.
        save(DB,q)
        translate(q,list(trials.values()),ctx['previous'],terms=True)
        # The first retrieval pass alone must not discard a clean alternative.
        # A second review still requires the exact pair and both NLI checks.
        checked={k:r for k,r in trials.items() if r['end'] and not r['warnings']}
        check_context(checked)
        check_alignment(checked,ctx['previous'])
        for k,t in trials.items():
            trial=rows[k]['termTrial']
            trial.update(state='declined')
            if k in checked and t.get('context') and t['draft']!=rows[k]['draft']:
                trial.update(state='checked',values={f:t.get(f) for f in TRIAL_FIELDS})
        save(DB,q)

    effective={}
    for k,r in rows.items():
        trial=r.get('termTrial',{})
        eligible=r.get('allowTerms') and not r['hold'] and not r.get('offered')
        notice=r.get('noticeTrial')
        if (reasons[k]=='notice' and eligible and not r.get('safetyLock') and notice
                and notice.get('passed') and notice.get('context')):
            effective[k]={**r,**{f:notice.get(f) for f in TRIAL_FIELDS},'noticeOnly':True}
        elif (eligible and not r.get('safetyLock') and trial.get('state')=='checked'
                and 'context' in trial['values'] and reasons[k] in (
                'retry','entailment','role','meaning','clauses','facts')):
            effective[k]={**r,**{f:trial['values'].get(f) for f in TRIAL_FIELDS}}
        else:
            effective[k]=r
    ctx['rows']=effective
    if trials or any(effective[k] is not r for k,r in rows.items()):
        reasons=decisions()

    c=q['collection']
    slot_id=ctx['checkedAt']
    attempt=c.get('directCheckedAt',slot_id)
    # The same source proof may serve a different draft only after its
    # independent review. Never reuse a previous collection or an interrupted check.
    requests=[]
    targets={}
    requested=set()
    for k,r in effective.items():
        if reasons[k]!='page' or r['hold'] or r.get('safetyLock'):
            continue
        a=r['article']
        token=hashof(['publisher-page-2',a['id'],a['sourceUrl'],a['publishedAt'],a['originalTitle'],a['topic'],slot_id])
        if k not in c.get('pageKeys',[]) or ('pageSources' in c and c['pageSources'].get(k)!=token):
            rows[k]['pageCheck']=dict(attempt=attempt,source=token,result='unconfirmed')
            continue
        targets[token]=(k,r)
        if rows[k].get('pageAttempt')!=attempt and len(requests)<3:
            rows[k]['pageAttempt']=attempt
            rows[k]['pageCheck']=dict(attempt=attempt,source=token,result='pending')
            c.get('pages',{}).pop(token,None)
            requested.add(token)
            requests.append({f:a[f] for f in FIELDS})
    if requests:
        save(DB,q)
        out=run('pages',dict(requests=requests,checkedAt=slot_id,wait=q.get('pageWait',{})))
        q['pageWait']=out['wait']
        for token in requested:
            k,_=targets[token]
            value=out['receipts'].get(token)
            valid=value is True or (isinstance(value,dict) and set(value)=={'page','publishedAt'}
                                   and all(isinstance(v,str) for v in value.values()))
            reason=out.get('checks',{}).get(token,'unavailable')
            if valid and reason=='verified':
                c.setdefault('pages',{})[token]=value
            elif reason not in ('document','civic','canonical','social-title','published','structured',
                                'heading','body','withdrawn','cooldown','response','expired'):
                reason='unavailable'
            rows[k]['pageCheck']['result']=reason
        save(DB,q)
    for token,(k,r) in targets.items():
        if rows[k].get('pageAttempt')!=attempt or rows[k].get('pageCheck')!=dict(
                attempt=attempt,source=token,result='verified'):
            continue
        proof=c.get('pages',{}).get(token)
        if proof is True:
            r['page']=token
        elif isinstance(proof,dict):
            r.update(page=proof['page'],pageTime=proof['publishedAt'])
    if targets:
        ctx['now']=int(time.time()*1000)
        reasons=decisions()
    for k,r in rows.items():
        if effective[k] is r:
            continue
        if effective[k].get('noticeOnly'):
            candidate=r['noticeTrial']
            candidate.update(reason=reasons[k],reviewAudit=effective[k].get('reviewAudit'),
                             parallel=effective[k]['parallel'],factIssue=effective[k]['factIssue'])
            if reasons[k]=='ready':
                r['initialDraft']={f:r.get(f) for f in TRIAL_FIELDS}
                r.update(r.pop('noticeTrial'))
                r.pop('reason',None)
                r['noticeOnly']=True
            continue
        trial=r['termTrial']
        trial['reason']=reasons[k]
        trial['parallel']=effective[k]['parallel']
        trial['factIssue']=effective[k]['factIssue']
        trial['reviewAudit']=effective[k].get('reviewAudit')
        if reasons[k]=='direct':
            original={f:r.get(f) for f in TRIAL_FIELDS}
            r['parallel']=effective[k]['parallel']
            r.update(trial.pop('values'))
            r['factIssue']=effective[k]['factIssue']
            r['reviewAudit']=effective[k].get('reviewAudit')
            if effective[k].get('page'):
                r['page']=effective[k]['page']
                if 'pageTime' in effective[k]:
                    r['pageTime']=effective[k]['pageTime']
            trial.update(state='accepted',original=original)
    ctx['rows']=rows
    return reasons


SAFETY_REASONS=('entity','medical','personal','individual','clinical','clinical-conflict','clinical-uncertain')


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
            if (r['directDelivered'] or live[key].get('translationProvider')=='Deaf Navi local rules v2') and (
                    live[key]['publishedAt']==r.get('offeredAtTime',r['article']['publishedAt'])):
                r['deliveredAt']=int(time.time()*1000)
            q['published'][key]=live[key]['publishedAt']
        else:
            rows[key]=r
    # Do not turn an earlier safety veto into a retry, page request or
    # approval on a later run, even if a different model changes its mind.
    for r in rows.values():
        if r.get('auto') in SAFETY_REASONS:
            r.setdefault('safetyLock',r['auto'])
    check_context(rows)
    check_alignment(rows,previous)
    ctx=dict(rows=rows,alignmentRequired=True,now=int(time.time()*1000),checkedAt=q['collection']['checkedAt'],previous=previous,published=q['published'],
             directCheckedAt=q['collection'].get('directCheckedAt'),editionKeys=q['collection'].get('editionKeys',[]),
             reviewRequired=q['reviewRequired'],ledger=json.loads((ROOT/'publication-review-world.json').read_bytes()))
    reasons=review_cycle(q,rows,ctx) if rows else {}
    if reasons.keys()!=rows.keys():
        raise Pause('decision')
    items=[]
    for key,r in rows.items():
        reason=reasons[key]
        r.update(auto=reason,checked=stamp())
        if reason in SAFETY_REASONS:
            r.setdefault('safetyLock',reason)
        if reason not in ('ready','direct'):
            continue
        a=r['article']
        if (r['hold'] or r.get('safetyLock') or key in live or key in q['reviewRequired'] or key in q['published']
                or not valid_context(r.get('context'),[a['originalTitle'],r['draft'][0]])
                or not valid_alignment(r['context']) or r['context']['alignment']['rank']!=1
                or r['context']['alignment']['lead']<=0
                or r['version']!=MODEL or not r['passed'] or not r['end'] or not r['match'] or r['warnings']
                or a['topic']=='health' or a['originalTitle']!=a['originalSummary']
                or key!=hashof([a['id'],a['originalTitle'],a['originalSummary']])
                or r['fingerprint']!=hashof([MODEL,a,r['draft']])):
            raise Pause('binding')
        item={k:a[k] for k in FIELDS}
        if reason=='ready':
            if r['draft'][0]!=r['draft'][1] or not r['draft'][0]:
                raise Pause('notice-binding')
            item['noticeDigest']=binding(a['originalTitle'],r['draft'][0])
        if reason=='direct':
            if r['draft'][0]!=r['draft'][1] or not r['draft'][0]:
                raise Pause('binding')
            item['title']=r['draft'][0]
            edition=hashof(['journal-1',a['id'],a['originalTitle'],a['sourceUrl'],a['sourceMode'],a['publishedAt'],a['topic']])
            if edition in ctx['editionKeys']:
                item['edition']=edition
                item['editionAt']=ctx['directCheckedAt']
            if r.get('page'):
                item['page']=r['page']
                if 'pageTime' in r:
                    value=r['pageTime']
                    expected=hashof(['publisher-page-2',a['id'],a['sourceUrl'],value,a['originalTitle'],
                                     a['topic'],ctx['checkedAt']])
                    if (r['page']!=expected or len(a['publishedAt'])!=10 or a['sourceUrl']!='https://www.endesa.com/'
                            or not isinstance(value,str) or not value.endswith('Z') or len(value)!=24):
                        raise Pause('page-binding')
                    item['publishedAt']=value
        r['offeredAtTime']=item['publishedAt']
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
        if '--publishers' in sys.argv:
            batch(q,[])
            collect(q,previous,now,publishers_only=True)
            checkpoint(q,checking=True)
        elif slot(now)>q['lastSlot'] or '--collect' in sys.argv or retry_due:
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
                pending.sort(key=lambda r:(r['attempts'],not r['initial'],
                    r.get('intake',{}).get('priority',3) if time.time()-r['first']<DAY else -1,r['first']))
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
