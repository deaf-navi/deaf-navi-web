"""Offline-only contextual review. Scores stay inside the private spool."""
from hashlib import sha256
import json
import re
from pathlib import Path
import sys

POLICY = 'context-4'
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


def clauses(text):
    # Preserve every nonempty clause in order. Do not align by best score.
    return [p.strip() for p in re.split(r'｜| [—–] |[;；。！？!?]+|\.(?=\s|$)', text) if p.strip()]


def questions(text):
    if re.search(r'[ぁ-んァ-ヶ一-龯]', text):
        return ('患者の症状や病歴、診断や治療の情報が含まれます。',
                '公共のサービス、制度、文化やスポーツ活動のお知らせです。')
    if re.search(r'\b(?:los|las|lengua|personas|señas|signos|atención|ayuntamiento)\b',text,re.I):
        return ('Se informa de síntomas, diagnósticos o tratamientos médicos.',
                'Se anuncia un servicio público, una actividad cultural o una medida de accesibilidad.')
    if re.search(r'\b(?:libras|sinais|atendimento|prefeitura|dos|das|serviços|municípios)\b',text,re.I):
        return ('Há informações sobre sintomas, diagnóstico ou tratamento médico.',
                'É uma notícia sobre um serviço público, uma atividade cultural ou acessibilidade.')
    return ('There is information about symptoms, medical testing, diagnosis or treatment.',
            'The text reports a community activity, accessibility measure or public service.')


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
    marks = {}
    for text in texts:
        p, special = predict(text)
        if p.shape != (len(special),81) or all(special):
            raise ValueError('PII labels')
        selected = p[np.array(special)==0]
        levels = selected[:,risk].sum(axis=1)
        scores[text] = [float(levels.max())]
        # Store offsets and coarse classes only. Unknown or mixed spans prevent
        # a count/subject exception even if another token is very confident.
        marks[text] = []
        offsets = [b for b,skip in zip(tok.encode(text).offsets,special) if not skip]
        if len(offsets)!=len(selected):
            raise ValueError('PII alignment')
        for (start,end),pr,level in zip(offsets,selected,levels):
            if round(float(level)*10000)<1500:
                continue
            while start<end and text[start].isspace():
                start+=1
            kind='other'
            for label,indices in [('age',[3,4]),('name',[35,36,67,68])]:
                mass=float(pr[indices].sum())
                if mass>=.15 and float(level)-mass<.02:
                    kind=label
            marks[text].append([start,end,kind])
    del session, tok
    session, tok = load('nli-model_quantized.onnx', 'nli-tokenizer.json')

    def nli(a, b):
        p, _ = predict(a, b)
        if p.shape != (3,):
            raise ValueError('NLI labels')
        return float(p[0]), float(p[2])

    specific = {}
    for t in texts:
        for h in ('This is about a medical condition, diagnosis or treatment.',
                  'This is a story about an individual person.',
                  'This is about a public service, organization, event or program.'):
            scores[t].append(nli(t,h)[0])
        detail, public = questions(t)
        specific[t] = [round(nli(t,h)[0]*10000) for h in (
            'This discusses patient care, a health problem or medical advice.', detail, public)]
    result = [{'id':binding(a,b), 'scores':[round(v*10000) for v in
               (*scores[a], *scores[b], *nli(a,b), *nli(b,a))]} for a,b in rows]
    for (a,b), r in zip(rows,result):
        r['entities'] = [marks[a],marks[b]]
        r['probes'] = specific[a]+specific[b]
        left, right = clauses(a), clauses(b)
        r['parts'] = []
        if 1 < len(left) == len(right) <= 3:
            for x,y in zip(left,right):
                r['parts'].append([round(v*10000) for v in (*nli(x,y), *nli(y,x))])
    del session, tok
    for r, values in zip(result, topic_margins(rows, prefetch)):
        r['margins'], r['topicContrast'], r['expanded'] = values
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


# Contrast independent topic descriptions without moving the old E5 boundary.
# A public topic never grants permission to share an article.
CONTRAST = (
    ('A patient receives care for a diagnosed condition.',
     'Medical advice about a treatment and its possible side effects.',
     'Información médica sobre síntomas, diagnóstico, medicamentos y tratamiento.',
     'Atendimento médico e orientação sobre doenças e tratamentos de pacientes.',
     '病歴や症状、医師の診断結果と治療内容、医薬品についての案内'),
    ('A public institution announces a new accessible communication service.',
     'Community news about sign language access, arts and public events.',
     'A cultural symbol or accessibility feature is added to a game or video.',
     'Accesibilidad para la comunidad sorda en los servicios públicos.',
     'Acesso a serviços públicos por meio de tradução em língua de sinais.',
     '行政や企業の窓口での手話対応や字幕による情報保障',
     '文化やスポーツ、芸術やゲームに関するニュース')
)


# Equal additions to all three groups. The original vetoes remain primary.
EXTRA = [['서비스 이용자의 병력 및 치료 방법과 건강 관련 진단','التشخيص والعلاج والمعلومات عن صحة المريض','Información sobre síntomas, diagnósticos o tratamiento de pacientes.','Sintomas, diagnóstico e tratamento de um paciente.','Clinical care, prescriptions and diagnoses in a clinic.','病気の診察、入院や治療と処方について'],
 ['개인의 경험과 가족사를 다룬 인터뷰','قصة شخصية لشخص يتحدث عن طفولته وأسرته','Historia personal de alguien, su infancia y su familia.','Entrevista sobre a vida pessoal e familiar de alguém.','A person shares memories of family and childhood.','ある個人の経歴や家族について語るインタビュー'],
 ['농인 대상 공공서비스, 수어 통역과 자막, 문화 행사','أنشطة مجتمعية للصم وخدمات عامة بلغة الإشارة وترجمة الفعاليات','Actividades comunitarias para personas sordas y servicios públicos en lengua de signos.','Atividades para a comunidade surda e acessibilidade em Libras nos serviços públicos.','Public agencies and organizations announce local activities for deaf people.','自治体や団体が開催する地域の催し、ろう者への手話通訳や字幕の提供']
]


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

    prototypes = [np.array([vec(x) for x in group]) for group in (*TOPICS,*CONTRAST,*EXTRA)]

    def margin(t):
        v = vec(t)
        m, person, public, detail, access, medical2, person2, public2 = (float((matrix @ v).max()) for matrix in prototypes)
        expanded = [round((x-max(public,public2))*10000) for x in (max(m,medical2),max(person,person2))]
        return [round((x-public)*10000) for x in (m,person)], round((detail-access)*10000), expanded
    results = {t:margin(t) for t in dict.fromkeys(x for pair in rows for x in pair)}
    return [(results[s][0]+results[t][0], [results[s][1],results[t][1]], results[s][2]+results[t][2]) for s,t in rows]
