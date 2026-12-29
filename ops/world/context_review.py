"""Offline-only contextual review. Scores stay inside the private spool."""
from hashlib import sha256
import json
from pathlib import Path
import sys

POLICY = 'context-1'
BASE = Path('/opt/deafnavi-world')
DIR = BASE / 'models/context-v1'
PINS = {
    'model_q4.onnx': '6302a673dcf5a4782abc8e7a339bacb1215e5b7b2cf280f749d1d82b3598a9ec',
    'model_q4.onnx_data': 'e98dc55d9f40d0a53e35b6ff05481af509bdf3c0961671116dd032252349ac07',
    'tokenizer.json': 'e977adcc6faffc532cb774decca6a9e4f44ad6075930d625dee7cb1ac3aa6121',
    'nli-model_quantized.onnx': '18307c3bcb5d896a624c077af061b259d341829f3d13c8b3d49a044e28d4fe6a',
    'nli-tokenizer.json': 'e23095eb61ba944c7be3a5d3e8ec19e37ce7ced0daa03550bde03e83c21b3f8a',
}


def binding(source, target):
    data = json.dumps([POLICY, source, target], ensure_ascii=False, separators=(',', ':'))
    return sha256(data.encode()).hexdigest()


def infer(rows, prefetch):
    for name, pin in PINS.items():
        prefetch('context-v1/' + name)
        digest = sha256()
        with (DIR/name).open('rb') as f:
            while chunk := f.read(1048576):
                digest.update(chunk)
        if digest.hexdigest() != pin:
            raise ValueError('context model')
    sys.path.insert(0, str(BASE/'eval'))
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.add_session_config_entry('session.intra_op.allow_spinning', '0')
    opts.enable_cpu_mem_arena = False
    opts.log_severity_level = 3

    def load(model, tokenizer):
        t = Tokenizer.from_file(str(DIR/tokenizer))
        t.no_truncation()
        t.no_padding()
        return ort.InferenceSession(str(DIR/model), sess_options=opts, providers=['CPUExecutionProvider']), t

    def predict(text, other=None):
        x = tok.encode(text, other)
        if not x.ids or len(x.ids) > 384:
            raise ValueError('context length')
        ids = np.array([x.ids], dtype=np.int64)
        y = session.run(None, {'input_ids': ids, 'attention_mask': np.ones_like(ids)})[0][0]
        if not np.isfinite(y).all():
            raise ValueError('context output')
        p = np.exp(y - y.max(axis=-1, keepdims=True))
        return p/p.sum(axis=-1, keepdims=True), x.special_tokens_mask

    texts = list(dict.fromkeys(t for r in rows for t in r))
    if not rows or any(len(r) != 2 for r in rows) or any(not isinstance(t, str) or not t for t in texts):
        raise ValueError('context input')
    session, tok = load('model_q4.onnx', 'tokenizer.json')
    # Nym BIO. Except for city, organisation, country, date, region and time,
    # every entity is treated as sensitive, including weak person evidence.
    risk = [k for k in range(1, 81) if k not in (9,10,11,12,13,14,21,22,61,62,73,74)]
    scores = {}
    for text in texts:
        p, special = predict(text)
        if p.shape != (len(special),81) or all(special):
            raise ValueError('PII labels')
        scores[text] = [float(p[np.array(special)==0][:,risk].sum(axis=1).max())]
    del session, tok
    session, tok = load('nli-model_quantized.onnx', 'nli-tokenizer.json')

    def nli(a, b):
        p, _ = predict(a, b)
        if p.shape != (3,):
            raise ValueError('NLI labels')
        return float(p[0]), float(p[2])

    for t in texts:
        for h in ('This is about a medical condition, diagnosis or treatment.',
                  'This is a story about an individual person.',
                  'This is about a public service, organization, event or program.'):
            scores[t].append(nli(t,h)[0])
    result = [{'id':binding(a,b), 'scores':[round(v*10000) for v in
               (*scores[a], *scores[b], *nli(a,b), *nli(b,a))]} for a,b in rows]
    del session, tok
    for r, values in zip(result, topic_margins(rows, prefetch)):
        r['margins'] = values
    return result


# Synthetic topic descriptions. Use relative similarity only as a veto.
# A low score cannot clear a name, an explicit hold or a clinical term.
TOPICS = (
    ('Medical research, hearing loss, symptoms, health risks or prevention.',
     'A new device helps people with hearing impairment regain their hearing.',
     'Doctors explain the causes of tinnitus and options for treatment.',
     'Audiology, hearing tests, surgery, prescription medication or recovery.',
     'A person receives medical care or a diagnosis.',
     '難聴や耳の病気の原因と予防、診断と治療について',
     '聴力を回復するための機器や薬の研究、検査や手術の情報',
     '患者の健康状態、通院やリハビリの経過',
     'Public health news on vaccines, drug safety and hospital services.',
     '医療機関からの案内、予防接種、診察の予約や医薬品の使い方'),
    ('Profile of an individual and their personal life or family.',
     'A student tells their own story about growing up deaf.',
     'A deaf athlete talks about her life and achievements.',
     'An individual victim of crime, abuse, accident or discrimination.',
     'Interview with a person about their personal struggles.',
     'ろう者一人の生い立ち、家族や個人の体験談',
     'ある選手の人生と活躍、本人へのインタビュー',
     '事件や事故の被害者、加害者の情報',
     'A named individual is honoured for a personal achievement.',
     '本人への連絡先、氏名や居住地、個人を特定できる情報'),
    ('Public accessibility services for deaf and hard of hearing communities.',
     'A new service provides captions or sign language interpretation.',
     'A community festival, exhibition, show or arts programme.',
     'Deaf sports tournament, team competition and results.',
     'Deaf education, sign language classes and public awareness events.',
     'Accessibility rights, government policy and disability legislation.',
     '手話や字幕による公共サービスの情報保障と技術',
     'ろう者の権利、自治体の制度や障害者支援',
     '手話講座やろう教育、地域の文化イベントやスポーツ大会',
     'Spectators and fans at Deaf sporting events and team matches.',
     'Deaf culture, performing arts, literature and visual media.',
     'デフスポーツの大会での観客や応援、チームの試合結果',
     'ろう文化の芸術活動、演劇や映像作品、文化交流の催し')
)


def topic_margins(rows, prefetch):
    for name, pin in [('model.onnx','dd476dd0c2514e9b9be83aeb3853fac0763e0bdf4a71645407587d77c48a2d88'),
                      ('tokenizer.json','0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39')]:
        prefetch(name)
        h = sha256()
        with (BASE/'models'/name).open('rb') as f:
            while chunk := f.read(1048576):
                h.update(chunk)
        if h.hexdigest() != pin:
            raise ValueError('topic model')
    sys.path.insert(0, str(BASE/'eval'))
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = opts.inter_op_num_threads = 1
    opts.add_session_config_entry('session.intra_op.allow_spinning', '0')
    opts.enable_cpu_mem_arena = False
    session = ort.InferenceSession(str(BASE/'models/model.onnx'), sess_options=opts, providers=['CPUExecutionProvider'])
    tok = Tokenizer.from_file(str(BASE/'models/tokenizer.json'))
    tok.no_truncation()
    tok.no_padding()

    def vec(t):
        ids = np.array([tok.encode('query: ' + t).ids], dtype=np.int64)
        if not 2 < ids.shape[1] <= 512:
            raise ValueError('topic length')
        v = session.run(None, {'input_ids':ids, 'attention_mask':np.ones_like(ids),
                               'token_type_ids':np.zeros_like(ids)})[0].mean(1)[0]
        norm = np.linalg.norm(v)
        if not np.isfinite(norm) or not norm:
            raise ValueError('topic output')
        return v / norm

    prototypes = [np.array([vec(x) for x in group]) for group in TOPICS]

    def margin(t):
        v = vec(t)
        m, person, public = (float((matrix @ v).max()) for matrix in prototypes)
        return [round((x-public)*10000) for x in (m,person)]
    return [margin(s)+margin(t) for s,t in rows]
