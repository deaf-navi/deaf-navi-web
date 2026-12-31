"""Local-only article retrieval and independent FP32 meaning checks.

Imported by offline.py after its network-namespace check. Only numerical
results and pair bindings return to the private worker. No model downloads.
"""
import gc
import hashlib
import json
from pathlib import Path
import struct
import sys

from context_review import BASE, PINS, binding, clauses

VERSION = 'labse-fp32-1'
DIR = BASE/'models/alignment-v1'
DIGESTS = {
    'lab.onnx': '2d209704455c8e5718dbef9c46ca22c823eb35256b74b4122d90845310c7ef82',
    'lab.json': '09216b42d2697b7b4a26ac05ff09ba8bf52dc19b896c5ceee8bbff9f39055322',
    'dense.bin': 'f866c945fa2147ce4940c8ead0b4b20af4217e0f4664bd35f41c2a0967c4fe77',
    'fp.onnx': 'e9238a33e07411eae1d1cef1d5f22e5f556717ce586c827581bb59598a45fe37',
    'fp-map.onnx': 'a4977bccf3109daa9879031717db7fb835b433cb15ce162f6362c366fdd3638a',
    'context-v1/nli-tokenizer.json': PINS['nli-tokenizer.json'],
}


def checked(name, prefetch):
    rel = name if name.startswith('context-v1/') else 'alignment-v1/'+name
    p = BASE/'models'/rel
    if p.is_symlink() or p.resolve() != p:
        raise ValueError('model path')
    prefetch(rel)
    h = hashlib.sha256()
    with p.open('rb') as f:
        while block := f.read(1048576):
            h.update(block)
    if h.hexdigest() != DIGESTS[name]:
        raise ValueError('model integrity')
    return str(p)


def infer(data, prefetch):
    sys.path.insert(0, str(BASE/'eval'))
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer
    pairs = data['pairs']
    if not 1 <= len(pairs) <= 20 or any(not isinstance(t,str) or not 1<=len(t)<=180 for p in pairs for t in p):
        raise ValueError('batch')
    sources = list(dict.fromkeys([p[0] for p in pairs]+data['comparison']))[:600]
    if len(sources)<2:
        raise ValueError('comparison')
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.enable_cpu_mem_arena = False
    opts.add_session_config_entry('session.intra_op.allow_spinning','0')
    opts.log_severity_level = 3

    def load(model, tokenizer):
        tok = Tokenizer.from_file(checked(tokenizer,prefetch))
        tok.no_truncation()
        tok.no_padding()
        session = ort.InferenceSession(checked(model,prefetch),sess_options=opts,providers=['CPUExecutionProvider'])
        fields = [x.name for x in session.get_inputs()]
        def predict(a,b=None):
            p = tok.encode(a,b)
            if len(p.ids) > (256 if b is None else 512):
                return None
            args = dict(input_ids=p.ids,attention_mask=p.attention_mask,token_type_ids=p.type_ids)
            x = session.run(None,{k:np.array([args[k]],dtype=np.int64) for k in fields})[0][0]
            if not np.isfinite(x).all():
                raise ValueError('model result')
            return x
        return predict

    # LaBSE includes a learned projection after CLS. Avoid costly duplicate
    # passes for the same headline when checking a second translation.
    raw = Path(checked('dense.bin',prefetch)).read_bytes()
    n = struct.unpack('<Q',raw[:8])[0]
    header = json.loads(raw[8:8+n])
    def dense(name,shape):
        d = header[name]
        start,end = d['data_offsets']
        if d['dtype']!='F32' or list(shape)!=d['shape']:
            raise ValueError('projection')
        return np.frombuffer(raw[8+n+start:8+n+end],dtype='<f4').reshape(shape)
    weight,bias = dense('linear.weight',(768,768)),dense('linear.bias',(768,))
    encode = load('lab.onnx','lab.json')
    cache = {}
    def vec(s):
        if s not in cache:
            x = encode(s)
            if x is None:
                return None
            v = np.tanh(weight@x[0]+bias)
            norm = float(np.linalg.norm(v))
            if not 0 < norm < 100:
                raise ValueError('invalid embedding')
            cache[s] = v/norm
        return cache[s]
    # A long comparison headline is never silently truncated or removed.
    refs = [vec(t) for t in sources]
    valid = all(x is not None for x in refs)
    matrix = np.array(refs) if valid else None
    out = []
    for a,b in pairs:
        v = vec(b)
        i = sources.index(a)
        if matrix is None or v is None:
            rank,score,lead = 0,0,0
        else:
            sims = matrix@v
            top = float(sims[i])
            rank = 1+int((sims>top).sum())
            score = round(max(-1,min(1,top))*10000)
            lead = round((top-float(max(np.delete(sims,i))))*10000)
        out.append(dict(version=VERSION,id=binding(a,b),rank=rank,score=score,lead=lead,count=len(sources)))
    del encode,cache,refs,matrix
    gc.collect()

    # fp-map points only to verified local fp.onnx byte ranges. Load the
    # second network after releasing LaBSE, under the same cgroup limits.
    checked('fp.onnx',prefetch)
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    predict = load('fp-map.onnx','context-v1/nli-tokenizer.json')
    def nli(a,b):
        logits = predict(a,b)
        if logits is None:
            return [0,10000]
        if logits.shape != (3,):
            raise ValueError('class count')
        p = np.exp(logits-logits.max())
        p /= p.sum()
        return [round(float(p[i])*10000) for i in (0,2)]
    def both(a,b):
        return nli(a,b)+nli(b,a)
    for r,(a,b) in zip(out,pairs):
        x,y = clauses(a),clauses(b)
        r['full'] = both(a,b)
        r['parts'] = [both(u,v) for u,v in zip(x,y)] if 1<len(x)==len(y)<=3 else []
    return out
