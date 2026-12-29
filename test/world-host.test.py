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


class WorldTests(unittest.TestCase):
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

    def test_notices(self):
        q=dict(rows={},reviewRequired=[],published={},collection={'checkedAt':'now'})
        a=dict(id='url',originalTitle='title',originalSummary='title',sourceMode='regional-fresh',
               publishedAt='date',sourceUrl='https://example.org',topic='education',sourceName='PRIVATE')
        w.enqueue(q,a)
        key,r=next(iter(q['rows'].items()))
        r.update(phase='review',end=True,match=True,passed=True,warnings=[],draft=['PRIVATE']*2)
        r['fingerprint']=w.hashof([w.MODEL,a,r['draft']])
        with tempfile.TemporaryDirectory() as tmp,patch.object(w,'ROOT',Path(tmp)),patch.object(w,'save') as save,patch.object(w,'run',return_value={key:'ready'}):
            (w.ROOT/'publication-review-world.json').write_text('{"entries":[]}')
            r['hold']=True
            self.assertRaises(guard.Pause,w.assess,q,[])
            r['hold']=False
            w.assess(q,[])
            path,data=save.call_args.args
            self.assertEqual(path,w.NOTICES)
            self.assertEqual(data['digest'],w.hashof(data['items']))
            self.assertNotIn('PRIVATE',json.dumps(data))
            self.assertEqual(len(data['items']),1)
            r['draft']=['図書館が手話教室を開始']*2
            r['fingerprint']=w.hashof([w.MODEL,a,r['draft']])
            with patch.object(w,'run',return_value={key:'direct'}):
                w.assess(q,[])
            item=save.call_args.args[1]['items'][0]
            self.assertEqual(item['title'],r['draft'][0])
            self.assertEqual(set(item),set(w.FIELDS)|{'title'})
            self.assertNotIn('PRIVATE',json.dumps(item))
            with patch.object(w,'run',return_value={key:'direct'}):
                r['draft'][0]='PRIVATE'
                self.assertRaises(guard.Pause,w.assess,q,[])
                r['draft'][0]=r['draft'][1]
            w.assess(q,[dict(a,title=r['draft'][0],summary=r['draft'][1],translationProvider='Hy-MT3 local (automatic)')])
            self.assertEqual(r['phase'],'delivered')
            self.assertTrue(r['directDelivered'])
            self.assertEqual(save.call_args.args[1]['items'],[])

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
