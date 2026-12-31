"""Only run inside the private network namespace, before opening stdin."""
import json
import os
from pathlib import Path
import socket
import sys
import time

BASE = Path('/opt/deafnavi-world')
MODELS = BASE / 'models'
if os.getuid() == 0 or any(not line.strip().startswith('lo:') for line in Path('/proc/net/dev').read_text().splitlines()[2:]):
    raise SystemExit(16)
for family in [socket.AF_INET, socket.AF_INET6]:
    try:
        socket.socket(family)
    except OSError:
        continue
    raise SystemExit(17)


def prefetch(name):
    path = MODELS / name
    # Unprivileged mincore can report every page resident for a read-only file.
    # Pace on actual read latency, including on partial cache hits.
    with path.open('rb', buffering=0) as f:
        while True:
            pressure = float(Path('/proc/pressure/io').read_text().splitlines()[1].split()[1].split('=')[1])
            if pressure > 22:
                time.sleep(2)
                continue
            started = time.monotonic()
            if not f.read(1048576):
                break
            elapsed = time.monotonic()-started
            if elapsed >= .001:
                time.sleep(max(.162,min(.8,5*elapsed)))
            elif pressure > 12:
                time.sleep(.05)


if sys.argv[1] == 'translate':
    prefetch('ht.gguf')
    os.execv('/usr/bin/node', ['node', 'translate.mjs'])
elif sys.argv[1] == 'check':
    os.execv('/usr/bin/node', ['node', 'check.mjs'])
elif sys.argv[1] == 'auto':
    os.execv('/usr/bin/node', ['node', 'decide.mjs'])
elif sys.argv[1] == 'align':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from alignment import infer
    print(json.dumps(infer(json.load(sys.stdin), prefetch)))
    raise SystemExit(0)
elif sys.argv[1] == 'context':
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from context_review import infer
    print(json.dumps(infer(json.load(sys.stdin), prefetch)))
    raise SystemExit(0)
elif sys.argv[1] != 'score':
    raise SystemExit(18)

prefetch('model.onnx')
prefetch('tokenizer.json')
sys.path.insert(0, str(BASE / 'eval'))
import onnxruntime as ort
import numpy as np
from tokenizers import Tokenizer

data = json.load(sys.stdin)
opts = ort.SessionOptions()
opts.intra_op_num_threads = opts.inter_op_num_threads = 1
opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
opts.enable_cpu_mem_arena = False
s = ort.InferenceSession(str(MODELS / 'model.onnx'), sess_options=opts, providers=['CPUExecutionProvider'])
tok = Tokenizer.from_file(str(MODELS / 'tokenizer.json'))
tok.enable_truncation(max_length=512)


def vec(t):
    ids = np.array([tok.encode('query: ' + t).ids], dtype=np.int64)
    h = s.run(None, {'input_ids': ids, 'attention_mask': np.ones_like(ids), 'token_type_ids': np.zeros_like(ids)})[0].mean(1)[0]
    return h / np.linalg.norm(h)


sources = list(dict.fromkeys([x['original'] for x in data['pairs']] + data['comparison']))[:600]
vectors = np.array([vec(t) for t in sources])
sys.path.insert(0, str(Path(__file__).resolve().parent))
from context_review import binding
import math

matches = []
batch = set(x['original'] for x in data['pairs'])
for pair in data['pairs']:
    sim = vectors @ vec(pair['text'])
    t = pair['original']
    if len(sources) < 2 or t not in sources or not np.isfinite(sim).all():
        matches.append(dict(match=False))
        continue
    i = sources.index(t)
    # The live decision stays top-1. Round the deficit UP in millionths
    # and reject ties and competition from another new input in the study.
    top = sim[sim >= sim[i]]
    matches.append(dict(match=int(sim.argmax()) == i, id=binding(t, pair['text']),
                        rank=1+int((sim > sim[i]).sum()), count=len(sources),
                        tie=len(set(top.tolist())) != len(top),
                        gap=math.ceil((float(sim.max())-float(sim[i]))*1000000),
                        peer=any(k != i and v >= sim[i] and sources[k] in batch for k,v in enumerate(sim))))
print(json.dumps(matches))
