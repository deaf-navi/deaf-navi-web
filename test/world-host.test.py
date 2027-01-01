import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'ops/world'))
import guard
import worker as w


def aligned(c):
    return dict(id=c['id'],version=w.ALIGN_VERSION,rank=1,count=50,score=8500,
                lead=645,e5=True,full=[8000,200,8500,10],parts=[])


class WorldTests(unittest.TestCase):
    def test_alignment_binding_pause_and_cache(self):
        a=dict(originalTitle='Source',originalSummary='Source')
        ctx=dict(id=w.binding('Source','Draft'),scores=[0]*12,margins=[-300]*4,
                 probes=[0]*6,topicContrast=[-500]*2,parts=[])
        r=dict(article=a,end=True,context=ctx,draft=['Draft']*2,match=False,warnings=[])
        rows={'key':r}
        previous=[dict(originalTitle='Prior')]
        vote=aligned(ctx)
        with patch.object(w,'run',return_value=[dict(match=False)]):
            self.assertRaises(guard.Pause,w.check_alignment,rows,previous)
        r['ranking']=dict(id=ctx['id'],match=False,peer=False,tie=False,count=2,rank=2,gap=1)
        for result in ([], [dict(vote,count=2,id='old')], [dict(vote,count=2,lead=True)],
                       [dict(vote,count=2,parts=[vote['full']])], [dict(vote,count=2,full=[9000,9000,0,0])]):
            with patch.object(w,'run',return_value=result):
                self.assertRaises(guard.Pause,w.check_alignment,rows,previous)
                self.assertNotIn('alignment',ctx)
        with patch.object(w,'run',side_effect=guard.Pause('pressure')):
            self.assertRaises(guard.Pause,w.check_alignment,rows,previous)
        with patch.object(w,'run',return_value=[dict(vote,count=2)]) as fn:
            w.check_alignment(rows,previous)
            w.check_alignment(rows,previous)
            fn.assert_called_once_with('align',dict(pairs=[['Source','Draft']],comparison=['Prior']))
            self.assertFalse(ctx['alignment']['e5'])
            self.assertTrue(r['passed'])
        del ctx['alignment']
        r['ranking']=dict(id=ctx['id'],match=True,peer=False,tie=False,count=2,rank=1,gap=0)
        with patch.object(w,'run',return_value=[dict(vote,count=2,lead=0)]):
            w.check_alignment(rows,previous)
            self.assertFalse(r['passed'])
            self.assertFalse(r['match'])
        self.assertEqual(w.clauses('Label｜Second — Third'),['Label','Second','Third'])
    def test_guard(self):
        x=dict(mem=4100,pids=list('1234'),swapin=0,oom=0,memory=0,cpu=0,io=0,ms=24)
        for k,v in [('mem',1500),('swapin',257),('memory',6),('cpu',66),('io',36),('ms',301)]:
            y=dict(x,**{k:v})
            self.assertRaises(guard.Pause,guard.monitor,y,x,x,0,True)
            self.assertEqual(guard.monitor(y,x,x,1),2)
            self.assertRaises(guard.Pause,guard.monitor,y,x,x,2)
        self.assertEqual(guard.monitor(x,x,x,2),0)
        for i in range(4):
            y=copy.deepcopy(x)
            y['pids'][i]='new'
            self.assertRaises(guard.Pause,guard.monitor,y,x,x,0)
        self.assertRaises(guard.Pause,guard.monitor,dict(x,oom=1),x,x,0)
        self.assertRaises(guard.Pause,guard.monitor,dict(x,mem=1000),x,x,0)

    def test_queue(self):
        q=dict(rows={},reviewRequired=[],processed=0)
        a=dict(id='x',originalTitle='private',originalSummary='private',publishedAt='day')
        w.enqueue(q,a)
        w.enqueue(q,a)
        self.assertEqual(len(q['rows']),1)
        g=list(q['rows'].values())
        w.enqueue(q,dict(a,originalTitle='modified'))
        self.assertTrue(g[0]['hold'])
        self.assertTrue(all(r['hold'] for r in q['rows'].values()))
        with patch.object(w,'run',side_effect=guard.Pause('pressure')):
            self.assertRaises(guard.Pause,w.translate,q,g,[])
            self.assertEqual(g[0]['phase'],'waiting')
        with patch.object(w,'run',return_value=[dict(i=0,hash='wrong',stop='eogToken')]):
            self.assertRaises(guard.Pause,w.translate,q,g,[])
        with patch.object(w,'run',side_effect=[[dict(i=0,stop='tooLong',text='')],[['format']],[False]]),patch.object(w,'checkpoint'):
            g[0]['attempts']=2
            w.translate(q,g,[])
            self.assertEqual(g[0]['phase'],'failed')
            self.assertEqual(q['processed'],0)

    def test_notice_uses_same_comparison_batch_and_preserves_primary(self):
        q=dict(rows={},reviewRequired=[],processed=0,collection={})
        for i in range(2):
            w.enqueue(q,dict(id=str(i),originalTitle=str(i),originalSummary=str(i),sourceUrl='https://example.org',
                             sourceMode='regional-fresh',publishedAt='date',topic='education'))
        group=list(q['rows'].values())
        def simulate(mode,payload):
            if mode=='translate':
                return [dict(i=i,text='draft'+str(i),hash=w.sha256(str(i).encode()).hexdigest(),stop='eogToken') for i in range(2)]
            if mode=='check':
                return ['別訳',None] if isinstance(payload,dict) else [[] for _ in payload]
            self.assertEqual(mode,'score')
            self.assertEqual(payload['comparison'],['unrelated'])
            self.assertEqual([p['original'] for p in payload['pairs']],['0','1','0'])
            return [dict(id=w.binding(p['original'],p['text']),rank=1,match=True,peer=False,tie=False)
                    for p in payload['pairs']]
        with patch.object(w,'run',side_effect=simulate),patch.object(w,'checkpoint'):
            w.translate(q,group,[dict(originalTitle='unrelated')])
        self.assertEqual(group[0]['draft'],['draft0']*2)
        self.assertEqual(group[0]['noticeTrial']['draft'],['別訳']*2)
        self.assertNotIn('noticeTrial',group[1])
        self.assertEqual(q['processed'],2)
        k,r=next(iter(q['rows'].items()))
        r['context']={'id':'primary'}
        r['noticeTrial']['context']={'id':'notice'}
        def cycle(mode,ctx):
            self.assertEqual(mode,'auto')
            item=ctx['rows'][k]
            notice=item.get('noticeOnly')
            self.assertEqual(item['context']['id'],'notice' if notice else 'primary')
            return {k:'ready' if notice else 'notice','audits':{k:{'reason':None}},'factChecks':{k:None}}
        selected={k:r}
        with patch.object(w,'run',side_effect=cycle):
            w.review_cycle(q,selected,dict(rows=selected,checkedAt='slot'))
        self.assertEqual(r['draft'],['別訳']*2)
        self.assertEqual(r['initialDraft']['draft'],['draft0']*2)
        self.assertTrue(r['noticeOnly'])
        self.assertNotIn('noticeTrial',r)

    def test_recheck_exact_alternative(self):
        t='A; B'
        a={'originalTitle':t,'originalSummary':t}
        r=dict(article=a,draft=['甲。乙']*2,first=w.time.time(),context={'id':'old'})
        alt=dict(draft=['丙。丁']*2,context={'id':'old'})
        r['termTrial']=dict(state='checked',values=alt)
        def scores(ja):
            return dict(id=w.binding(t,ja),scores=[0]*12,margins=[-300]*4,probes=[0]*6,
                        topicContrast=[-400]*2,parts=[[9000,10,8900,10]]*2)
        values=[scores(entry['draft'][0]) for entry in [r,alt]]
        with patch.object(w,'run',return_value=values) as run:
            w.check_context({'key':r})
            w.check_context({'key':r})
            run.assert_called_once_with('context',[[t,'甲。乙'],[t,'丙。丁']])
            self.assertEqual(r['context'],values[0])
            self.assertEqual(alt['context'],values[1])
            self.assertFalse(w.valid_context(values[1],[t,'甲。乙']))
            self.assertFalse(w.valid_context(dict(values[0],parts=[]),[t,'甲。乙']))

    def test_safety_veto_never_starts_page_or_retry(self):
        r=dict(article={},hold=False,allowTerms=True,safetyLock='clinical')
        q=dict(rows={'k':r},collection={'pageKeys':['k']})
        ctx=dict(checkedAt='slot',rows=q['rows'],previous=[])
        for why in ('retry','page'):
            out={'k':why,'factChecks':{'k':None},'audits':{'k':{'reason':None}}}
            with patch.object(w,'run',return_value=out) as run,patch.object(w,'translate') as translate:
                w.review_cycle(q,q['rows'],ctx)
                run.assert_called_once_with('auto',ctx)
                translate.assert_not_called()
                self.assertNotIn('pageAttempt',r)
                self.assertNotIn('termTrial',r)

    def test_context(self):
        a={'originalTitle':'A','originalSummary':'A'}
        r=dict(article=a,draft=['B','B'],first=w.time.time())
        result={'id':w.binding('A','B'),'scores':[0]*12,'margins':[-400]*4,
                'probes':[0]*6,'topicContrast':[-300]*2,'parts':[]}
        for bad in [[],[{}],[dict(result,id='old')],[dict(result,scores=[True]*12)],
                    [dict(result,probes=[1]*5)],[dict(result,topicContrast=[0,False])],[dict(result,parts=[[0]*4])]]:
            with patch.object(w,'run',return_value=bad):
                self.assertRaises(guard.Pause,w.check_context,{'a':r})
        with patch.object(w,'run',return_value=[result]) as run:
            w.check_context({'a':r})
            w.check_context({'a':r})
            run.assert_called_once_with('context',[['A','B']])
            r['draft'][0]='changed'
            self.assertRaises(guard.Pause,w.check_context,{'a':r})
            self.assertNotIn('context',r)

    @patch.object(w,'sign_projection',return_value='test-signature')
    def test_notices(self,signer):
        q=dict(rows={},reviewRequired=[],published={},collection={'checkedAt':'now'})
        a=dict(id='url',originalTitle='title',originalSummary='title',sourceMode='regional-fresh',
               publishedAt='date',sourceUrl='https://example.org',topic='education',sourceName='PRIVATE')
        w.enqueue(q,a)
        key,r=next(iter(q['rows'].items()))
        r.update(phase='review',end=True,match=True,passed=True,warnings=[],draft=['PRIVATE']*2)
        r['fingerprint']=w.hashof([w.MODEL,a,r['draft']])
        r['context']=dict(id=w.binding('title','PRIVATE'),scores=[0]*12,margins=[-400]*4,
                          probes=[0]*6,topicContrast=[-300]*2,parts=[])
        with tempfile.TemporaryDirectory() as tmp,patch.object(w,'ROOT',Path(tmp)),patch.object(w,'save') as save,patch.object(w,'run',return_value={key:'ready','factChecks':{key:None},'audits':{key:{'reason':None}}}):
            (w.ROOT/'publication-review-world.json').write_text('{"entries":[]}')
            r['context']['alignment']=aligned(r['context'])
            r['hold']=True
            self.assertRaises(guard.Pause,w.assess,q,[])
            r['hold']=False
            with patch.object(w,'run',return_value={key:'direct','factChecks':{key:'direction'},'audits':{key:{'reason':None}}}):
                self.assertRaises(guard.Pause,w.assess,q,[])
            with patch.object(w,'run',return_value={key:'direct','factChecks':{key:None}}):
                self.assertRaises(guard.Pause,w.assess,q,[])
            with patch.object(w,'run',return_value={key:'direct'}):
                self.assertRaises(guard.Pause,w.assess,q,[])
            w.assess(q,[])
            self.assertIsNone(r['factIssue'])
            path,data=save.call_args.args
            self.assertEqual(path,w.NOTICES)
            self.assertEqual(data['digest'],w.hashof(data['items']))
            self.assertEqual(data['signature'],'test-signature')
            self.assertNotIn('scores',json.dumps(data))
            self.assertNotIn('reviewAudit',json.dumps(data))
            self.assertNotIn('probes',json.dumps(data))
            self.assertNotIn('factIssue',json.dumps(data))
            self.assertEqual(signer.call_args.args[0],w.hashof([w.POLICY,'now',data['generatedAt'],data['digest']]))
            self.assertNotIn('PRIVATE',json.dumps(data))
            self.assertEqual(len(data['items']),1)
            r['context']=dict(id=w.binding('title','図書館が手話教室を開始'),scores=[0]*12,margins=[-400]*4,
                              probes=[0]*6,topicContrast=[-300]*2,parts=[])
            r['context']['alignment']=aligned(r['context'])
            r['draft']=['図書館が手話教室を開始']*2
            r['fingerprint']=w.hashof([w.MODEL,a,r['draft']])
            with patch.object(w,'run',return_value={key:'direct','factChecks':{key:None},'audits':{key:{'reason':None}}}):
                w.assess(q,[])
            item=save.call_args.args[1]['items'][0]
            self.assertEqual(item['title'],r['draft'][0])
            self.assertEqual(set(item),set(w.FIELDS)|{'title'})
            self.assertNotIn('PRIVATE',json.dumps(item))
            with patch.object(w,'run',return_value={key:'direct','factChecks':{key:None},'audits':{key:{'reason':None}}}):
                r['draft'][0]='PRIVATE'
                self.assertRaises(guard.Pause,w.assess,q,[])
                r['draft'][0]=r['draft'][1]
            w.assess(q,[dict(a,title=r['draft'][0],summary=r['draft'][1],translationProvider='Hy-MT3 local (automatic)')])
            self.assertEqual(r['phase'],'delivered')
            self.assertTrue(r['directDelivered'])
            self.assertEqual(save.call_args.args[1]['items'],[])

    def test_terms_one_shot(self):
        r=dict(phase='review',draft=['first','first'],hold=False,allowTerms=True,article={'originalTitle':'t'})
        q=dict(rows={'a':r},collection={})
        ctx=dict(checkedAt='slot',previous=[],rows=q['rows'])
        def stop(*args,**kw):
            raise guard.Pause('pressure')
        with patch.object(w,'save') as save,patch.object(w,'run',return_value={'a':'retry','factChecks':{'a':None}}),patch.object(w,'translate',side_effect=stop) as translate:
            self.assertRaises(guard.Pause,w.review_cycle,q,q['rows'],ctx)
            self.assertEqual(r['termTrial']['state'],'started')
            save.assert_called_once()
            w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(translate.call_count,1)
        del r['termTrial']
        def trial(q,group,previous,terms):
            self.assertTrue(terms)
            group[0].update(draft=['second','second'],end=True,passed=False,match=False,warnings=[],
                            context={},fingerprint='new',finished='now')
        def checked(rows):
            rows['a']['context']={'id':'new'}
        with patch.object(w,'save'),patch.object(w,'run',side_effect=[{'a':'retry','factChecks':{'a':None}},{'a':'clinical','factChecks':{'a':None}}]),patch.object(w,'translate',side_effect=trial),patch.object(w,'check_context',side_effect=checked):
            self.assertEqual(w.review_cycle(q,q['rows'],ctx)['a'],'clinical')
            self.assertEqual(r['draft'],['first','first'])
            self.assertEqual(r['termTrial']['reason'],'clinical')
        r['hold']=True
        with patch.object(w,'run',return_value={'a':'hold','factChecks':{'a':None}}),patch.object(w,'translate') as translate:
            self.assertEqual(w.review_cycle(q,q['rows'],ctx)['a'],'hold')
            translate.assert_not_called()

    def test_private_rank_requires_bound_top_one_and_does_not_publish(self):
        q=dict(rows={},reviewRequired=[],processed=0)
        a=dict(id='x',originalTitle='source',originalSummary='source',publishedAt='day')
        w.enqueue(q,a)
        r=next(iter(q['rows'].values()))
        draft=dict(i=0,hash=w.sha256(b'source').hexdigest(),stop='eogToken',text='translation')
        for match,identifier,passed in [(True,'old',False),(False,w.binding('source','translation'),False),
                                        (True,w.binding('source','translation'),True)]:
            result=dict(match=match,id=identifier,rank=1 if match else 2)
            with patch.object(w,'run',side_effect=[[draft],[[]],[result]]),patch.object(w,'checkpoint'):
                w.translate(q,[r],[])
                self.assertIs(r['passed'],passed)
                self.assertEqual(r['ranking'],result)
        key=next(iter(q['rows']))
        q['collection']={}
        ctx=dict(checkedAt='slot',previous=[],rows=q['rows'])
        comparison=dict(rank='direct',meaning55='ready')
        with patch.object(w,'run',return_value={key:'entailment','comparisons':{key:comparison},
                          'factChecks':{key:None},'audits':{key:{'reason':'entailment'}}}) as run:
            self.assertEqual(w.review_cycle(q,q['rows'],ctx),{key:'entailment'})
            run.assert_called_once_with('auto',ctx)
            self.assertEqual(r['parallel'],comparison)
            self.assertNotIn('page',r)
            self.assertNotIn('offered',r)

    def test_page_receipt_rebinds_time_not_identity(self):
        at='2026-12-29T10:00:00.000Z'
        exact='2026-12-23T23:15:00.000Z'
        q=dict(rows={},reviewRequired=[],published={},collection={'checkedAt':at})
        a=dict(id='url',originalTitle='source',originalSummary='source',sourceMode='official-feed',
               publishedAt='2026-12-24',sourceUrl='https://www.endesa.com/',topic='education')
        w.enqueue(q,a)
        k,r=next(iter(q['rows'].items()))
        r.update(phase='review',end=True,match=True,passed=True,warnings=[],draft=['translation']*2)
        r['fingerprint']=w.hashof([w.MODEL,a,r['draft']])
        r['context']=dict(id=w.binding('source','translation'),scores=[0]*12,margins=[-400]*4,
                          probes=[0]*6,topicContrast=[-300]*2,parts=[])
        r['context']['alignment']=aligned(r['context'])
        def receipt(stamp):
            return w.hashof(['publisher-page-2','url',a['sourceUrl'],stamp,'source','education',at])
        def respond(mode,payload):
            if mode=='auto':
                return {k:'direct' if r.get('page') else 'page','factChecks':{k:None},'audits':{k:{'reason':None}},
                        'comparisons':{k:{'rank':'page','meaning55':'page'}}}
            self.assertEqual(mode,'pages')
            self.assertNotIn('translation',json.dumps(payload))
            self.assertNotIn('parallel',json.dumps(payload))
            return dict(receipts={receipt(a['publishedAt']):dict(page=receipt(exact),publishedAt=exact)},
                        checks={receipt(a['publishedAt']):'verified'},wait={})
        q['collection']['pageKeys']=[k]
        q['collection']['pageSources']={k:receipt(a['publishedAt'])}
        with tempfile.TemporaryDirectory() as tmp,patch.object(w,'ROOT',Path(tmp)),patch.object(w,'save'), \
                patch.object(w,'run',side_effect=respond),patch.object(w,'batch') as batch:
            (w.ROOT/'publication-review-world.json').write_text('{"entries":[]}')
            w.assess(q,[])
            item=batch.call_args.args[1][0]
            self.assertEqual(item['publishedAt'],exact)
            self.assertEqual(item['page'],receipt(exact))
            self.assertEqual(r['pageCheck'],dict(attempt=at,source=receipt(a['publishedAt']),result='verified'))
            self.assertEqual(set(item),set(w.FIELDS)|{'page','title'})
            self.assertEqual(a['publishedAt'],'2026-12-24')
            self.assertEqual(w.hashof(['url','source','source']),k)
            q['collection']['pages'][receipt(a['publishedAt'])]['page']='invalid'
            self.assertRaises(guard.Pause,w.assess,q,[])
            live=dict(a,title='translation',summary='translation',publishedAt=exact,
                      translationProvider='Hy-MT3 local (automatic)')
            w.assess(q,[live])
            self.assertTrue(r['deliveredAt'])
            self.assertEqual(q['published'][k],exact)

    def test_page_limits(self):
        a=dict.fromkeys(w.FIELDS,'example')
        r=dict(article=a,hold=False,draft=['private','private'])
        q=dict(rows={'key':r},collection={'pageKeys':['key']})
        ctx=dict(checkedAt='slot',previous=[],rows=q['rows'])
        def respond(mode,payload):
            if mode=='auto':
                return {'key':'page','factChecks':{'key':None},'audits':{'key':{'reason':None}}}
            self.assertEqual(mode,'pages')
            self.assertNotIn('private',json.dumps(payload))
            self.assertEqual(payload['requests'],[a])
            return dict(receipts={'wrong':True},wait={})
        with patch.object(w,'save'),patch.object(w,'run',side_effect=respond) as run:
            for _ in range(2):
                w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(sum(call.args[0]=='pages' for call in run.call_args_list),1)
            self.assertNotIn('page',r)
            q['collection']={}
            ctx['checkedAt']='other'
            w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(sum(call.args[0]=='pages' for call in run.call_args_list),1)

    def test_page_proof_cannot_travel_between_sources_or_attempts(self):
        a=dict.fromkeys(w.FIELDS,'example')
        r=dict(article=a,hold=False,draft=['private','private'])
        token=w.hashof(['publisher-page-2',*['example']*5,'slot'])
        c=dict(pageKeys=['key'],directCheckedAt='first',pageSources={'key':token})
        q=dict(rows={'key':r},collection=c)
        ctx=dict(checkedAt='slot',previous=[],rows=q['rows'])
        hits=[]
        def respond(mode,payload):
            if mode=='auto':
                return {'key':'direct' if r.get('page') else 'page',
                        'factChecks':{'key':None},'audits':{'key':{'reason':None}}}
            self.assertEqual(mode,'pages')
            hits.append(1)
            return dict(receipts={token:True},checks={token:'verified'} if len(hits)==1 else {},wait={})
        with patch.object(w,'save'),patch.object(w,'run',side_effect=respond):
            w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(r['page'],token)
            a['topic']='changed'
            w.review_cycle(q,q['rows'],ctx)
            self.assertNotIn('page',r)
            self.assertEqual(r['pageCheck']['result'],'unconfirmed')
            a['topic']='example'
            c['directCheckedAt']='next'
            w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(len(hits),2)
            self.assertEqual(r['pageCheck']['result'],'unavailable')
            self.assertNotIn('page',r)
            self.assertNotIn(token,c['pages'])
            ctx['checkedAt']='other'
            w.review_cycle(q,q['rows'],ctx)
            self.assertEqual(len(hits),2)
            self.assertNotIn('page',r)

    def test_atomic(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'q'
            w.save(path,{'n':1})
            with patch.object(w.os,'replace',side_effect=OSError()):
                self.assertRaises(OSError,w.save,path,{'n':2})
            self.assertEqual(json.loads(path.read_bytes()),dict(n=1))

    def test_public(self):
        counts=dict.fromkeys('configured planned deferred requested succeeded empty failed rateLimited skipped accepted covered24h'.split(),1)
        counts.update(recent={'planned':1,'succeeded':1},warmingUp=True,title='PRIVATE')
        c=dict(checkedAt='now',sourceHealth=dict(search=counts,direct=[dict(text='PRIVATE')]))
        q=dict(rows={'PRIVATE':dict(phase='review',draft=['PRIVATE'])},collection=c,stop='',stops=0,resumes=0,processed=1)
        self.assertNotIn('PRIVATE',json.dumps(w.status(q)))


unittest.main()
