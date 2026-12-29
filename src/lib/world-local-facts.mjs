import { worldPublicFacts } from '../../scripts/world-public-facts.mjs';

// Japanese for the controlled facts of the sharing review. Only its result is
// read here: no rule, publisher or sharing permission changes, and nothing is
// sent. A fact record without a line below stays untranslated. Free combinations
// ("actor = . action = . access = .") lose the word order of the source, so they
// are left to the grammar in world-local-translation.mjs.
const COUNTRIES = { Kenya: 'ケニア', Japan: '日本', Senegal: 'セネガル', Canada: 'カナダ' };
const LANGUAGES = { 'British Sign Language': '英国手話', 'American Sign Language': 'アメリカ手話', 'sign language': '手話' };
const METROS = { Daegu: '大邱交通公社', Seoul: 'ソウル交通公社', Busan: '釜山交通公社' };
const AREAS = { 서울: 'ソウルの', 대구: '大邱の', 부산: '釜山の' };
const LESSONS = { 'financial literacy': '金融', economics: '経済', 'digital skills': 'デジタル', safety: '安全',
  'career education': '進路', culture: '文化', 'sign language': '手話', 'information technology': '情報化' };
const CAPTIONS = { 'contextual captions': '状況説明字幕', 'live captions': 'リアルタイム字幕', 'sign language guide': '手話ガイド' };
const SETTINGS = { theatre: '劇場', cinema: '映画', television: 'テレビ', exhibitions: '展覧会' };
const AUDIENCES = { 'deaf people': 'ろう者', 'people with hearing disabilities': '聴覚障害のある人',
  'deaf and hard-of-hearing people': 'ろう者・聴覚障害のある人' };
const SHOWS = { 'Fringe shows': 'フリンジ公演', 'theatre performances': '演劇公演', 'museum tours': 'ミュージアムツアー', events: 'イベント' };
const BILLS = { 'Northern Ireland': '北アイルランド手話法案', British: '英国手話法案', Irish: 'アイルランド手話法案',
  'New Zealand': 'ニュージーランド手話法案' };
const SPEAKERS = { 'city council': '市議会', activists: '活動家', campaigners: '活動家', 'deaf association': 'ろう者協会',
  'disability groups': '障害者団体', 'university students': '大学生' };
const PLACES = { 'all schools': 'すべての学校', schools: '学校', 'public schools': '公立学校', classrooms: '教室' };

const NOTICES = new Map([
  ['actor = San Rafael municipal inspectors. action = using T-shirts. access = Braille and sign language',
    'サンラファエル市の監視員が点字と手話を入れたTシャツを着用'],
  ['actor = San Rafael parking inspectors. action = received training. access = communication in sign language',
    'サンラファエル市の駐車監視員が手話で意思疎通するための研修を修了'],
  ['actor = Gurupi. action = completed a Brazilian Sign Language course for municipal education staff',
    'グルピ市が市の教育職員向けブラジル手話講座を完了'],
  ['actor = Gurupi. action = completed the first phase of a Brazilian Sign Language course for municipal education staff',
    'グルピ市が市の教育職員向けブラジル手話講座の第1段階を完了'],
  ['actors = school and welfare centre. action = cooperation agreement. service = career education for deaf students',
    '学校と福祉館が聴覚障害のある生徒・学生の進路教育支援で協定'],
  ['actor = theatre company. action = planning a theatre participation guide for deaf and hard-of-hearing audiences',
    '劇団がろう者・聴覚障害のある人のための観劇参加ハンドブックを企画'],
  ['actors = cultural venues. action = introducing tours led by deaf guides',
    '文化施設がろう者ガイドによる文化芸術ツアーを導入'],
  ['actor = deaf advocacy group. action = making four demands for the protection of deaf people’s human rights',
    'ろう者団体が4項目を要求、ろう者の人権保障を訴える'],
  ['event = NDP 2026 celebrations. service = sign language interpretation for the deaf community',
    'NDP 2026：手話通訳者がろう者コミュニティの式典視聴を支援'],
  ['jurisdiction = South Korea. measure = mandatory sign language interpretation for major government announcements',
    '韓国：政府の重要発表での手話通訳を義務化'],
  ['actor = Sky Sports and Guinness. action = launch sign language interpretation across Premier League coverage',
    'スカイ・スポーツとギネスがプレミアリーグ中継で手話通訳を開始'],
  ['actor = Sacramento State programme. action = helps deaf students pursue college and career goals',
    'サクラメント州立大学のプログラムがろうの学生の進学・就職の目標を支援'],
  ['place = Daegu. action = recruiting for a deaf reporters group. audience = deaf signers',
    '大邱で手話ができる聴覚障害のある人を対象に「ろう者記者団」を募集'],
  ['exam = deaf interpreters. section = Korean language comprehension. change = passages in Korean from 2027',
    'ろう通訳士試験の「韓国語の理解」、2027年から韓国語の問題文に変更'],
  ['place = Dobong district. action = opening of a rest centre for older people with hearing disabilities',
    '道峰区に聴覚障害のある高齢者の憩いの場が開所'],
  ['actor = justice ministry. action = distribution of Braille booklets and sign language videos. audience = prisoners with visual or hearing disabilities',
    '法務省が視覚・聴覚障害のある被収容者向けに点字冊子と手話動画を配布'],
  ['occasion = Korean Sign Language Day. action = unveiling a typeface for people with hearing disabilities',
    '韓国手話の日、聴覚障害のある人のための書体を公開'],
  ['actor = Qalyubia education authority. action = announces midyear exam schedules for schools for deaf and hard-of-hearing students. school year = 2026-2027',
    'カリュービーヤ県教育当局がろう・難聴学校の2026〜2027年度中間試験日程を発表'],
  ['action = trial starting. service = sign language access at toll booths. routes = Venezia-Belluno and Caserta-Salerno',
    'ヴェネツィア―ベッルーノ、カゼルタ―サレルノ間の料金所で手話対応の試行を開始'],
  ['actors = Sao Paulo police and firefighters. action = introducing Brazilian Sign Language interpreters for emergency response',
    'サンパウロの警察と消防が緊急対応にブラジル手話通訳者を導入'],
  ['action = schools for blind and deaf students closed. reason = flooding from a burst pipe',
    '配管の破裂による浸水で、盲・ろうの児童生徒が通う学校が休校'],
  ['place = Northern Ireland. plan = first part of the UK to offer free sign language classes for deaf children',
    '北アイルランド、ろう児向けの無料の手話教室を英国内で初めて提供へ'],
  ['source = Knec. eligibility = KCSE sign language exams restricted to students with hearing disabilities',
    'KCSEの手話試験、受験は聴覚障害のある生徒に限定＝Knec'],
  ['actors = cultural venues. service = sign language tours. activity = deaf guides introduce Taiwanese literature in their own language',
    '文化施設が手話ガイドを提供、ろう者が母語で台湾文学を紹介'],
  ['actor = Sacramento theatre. activity = hosting an improvisation show for the local deaf community',
    'サクラメントの劇場が地元のろう者コミュニティ向けに即興劇を上演'],
  ['place = Isle of Man. event = sign language week. theme = importance of access',
    'マン島の手話週間、アクセスの大切さを伝える'],
  ['actor = Deafblind UK. action = secured a grant of GBP 249,836 from the National Lottery Heritage Fund. purpose = preserve a century of deafblind heritage',
    'Deafblind UKが国営宝くじ遺産基金から24万9836ポンドを獲得、盲ろう者の100年の歴史を保存へ'],
  ['place = Devon. action = formation of a sign language group. purpose = reduce rural isolation',
    'デボンで手話グループが発足、農村部の孤立解消を目指す'],
  ['actor = charity. action = selling a building. purpose = maintain services for deaf people',
    '慈善団体がろう者向けサービスを守るため建物を売却'],
  ['technology = AI robot. function = converts speech to sign language',
    '音声を手話に変換するAIロボット'],
  ['actor = Nottingham researchers. action = develop a smart pillow for the deaf community',
    'ノッティンガムの科学者がろう者コミュニティ向けのスマート枕を開発'],
  ['actor = DFFK. plan = hold selections before the Deaflympics',
    'DFFKがデフリンピックを前に選考会を開催へ'],
  ['event = Deaflympics trials at Nyayo. status = preparations complete',
    'ニャヨでのデフリンピック選考会、準備整う'],
  ['actor = hostel in Belgium. action = trains staff in sign language',
    'ベルギーのホステルが職員に手話研修を実施'],
]);

// The review has already limited every captured value to its own vocabulary.
const RECORDS = [
  [/^actor = Santarem\. service = professional training in Brazilian Sign Language and Braille for inclusive education$/u,
    (_, text) => (/avança na educação inclusiva/iu.test(text) ? 'サンタレン市がインクルーシブ教育を推進、' : 'サンタレン市が')
      + '専門職向けにブラジル手話と点字の研修を実施'],
  // A quoted course name is dropped from the facts. The headline would then be incomplete.
  [/^actor = (Seodaemun Deaf Welfare Center|welfare centre)\. event = (.+) (lecture|course)\. audience = (deaf students|deaf people)(?:\. day of month = (\d{1,2}))?$/u,
    ([, center, topic, type, audience, day], text) => LESSONS[topic] && !/[‘’“”「」]/u.test(text)
      && (center.startsWith('Seodaemun') ? '西大門ろう者福祉館' : `${AREAS[/^(?:시립)?(서울|대구|부산)/u.exec(text)?.[1]] ?? ''}福祉館`)
        + `が${day ? `${day}日に` : ''}聴覚障害のある${audience === 'deaf students' ? '生徒・学生' : '人'}向けの`
        + `${LESSONS[topic]}${type === 'lecture' ? '講演' : '講座'}を開催`],
  [/^service = (.+) for (theatre|cinema|television|exhibitions)\. audience = (.+)$/u,
    ([, service, setting, audience]) => CAPTIONS[service] && AUDIENCES[audience]
      && `${SETTINGS[setting]}の${CAPTIONS[service]}、${AUDIENCES[audience]}のために設計`],
  [/^service = (app|website) bookings for (.+) interpreters\. scope = (.+)\. audience = deaf visitors$/u,
    ([, service, language, scope]) => LANGUAGES[language] && SHOWS[scope]
      && `ろう者の来場者が${service === 'app' ? 'アプリ' : 'ウェブサイト'}で${SHOWS[scope]}の${LANGUAGES[language]}通訳者を予約可能`],
  [/^action = passage of the (.+) Sign Language Bill$/u, ([, name]) => BILLS[name] && `${BILLS[name]}が可決`],
  [/^actor = (.+)\. action = (?:requests?|calls? for) (?:new )?sign language (?:to be )?taught in (.+)$/u,
    ([, actor, place]) => SPEAKERS[actor] && PLACES[place] && `${SPEAKERS[actor]}が${PLACES[place]}での手話教育を求める`],
  [/^actor = (Daegu|Seoul|Busan) Metro\. action = produced safety videos with sign language\. count = ([1-9])$/u,
    ([, city, count]) => `${METROS[city]}が手話付きの安全動画${count}本を制作`],
  [/^actors = parents and interpreters\. request = continuing support for deaf and hard-of-hearing students in (Victoria|Ontario)$/u,
    ([, place]) => `保護者と通訳者が${place === 'Ontario' ? 'オンタリオ州' : 'ビクトリア'}のろう・難聴の生徒・学生への継続支援を求める`],
  [/^programme = Les Odyssées on France Inter\. access = episodes now available in French Sign Language\. count = (\d{1,2})$/u,
    ([, count]) => `フランス・アンテルの番組「Les Odyssées」、${count}話がフランス手話で利用可能に`],
  [/^actor = (SiriusXM and Pandora|public broadcaster)\. agreement = provide podcast transcripts for deaf and hard-of-hearing audiences$/u,
    ([, actor]) => `${actor === 'public broadcaster' ? '公共放送局' : 'SiriusXMとPandora'}がろう者・難聴者向けのポッドキャスト文字起こしの提供に合意`],
  [/^language = (British Sign Language|American Sign Language)\. action = terms added for deepfake and AI slop$/u,
    ([, language]) => `${LANGUAGES[language]}に「ディープフェイク」「AIスロップ」などの新語を追加`],
  [/^place = (West|East) Norfolk\. action = transfer of the deaf community centre building to a new owner$/u,
    ([, side]) => `${side === 'West' ? '西' : '東'}ノーフォークのろう者コミュニティ拠点の建物、新たな所有者へ`],
  [/^organisation = Deafblind International Outdoor Network\. document = annual activity week report\. year = (\d{4})$/u,
    ([, year]) => `盲ろう者の国際組織Deafblind International（DbI）アウトドアネットワーク、${year}年の年次活動週間報告書`],
  [/^event = Deaflympics in (Brazil|Japan)\. result = more medals won by (Kenyan|Canadian) athletes$/u,
    ([, place, team]) => `${place === 'Japan' ? '日本' : 'ブラジル'}でのデフリンピックで${team === 'Kenyan' ? 'ケニア' : 'カナダ'}勢がさらにメダルを獲得`],
  [/^event = Deaflympics women’s football\. result = (\w+) defeated (\w+)$/u,
    ([, winner, loser]) => COUNTRIES[winner] && COUNTRIES[loser]
      && `デフリンピック女子サッカー、${COUNTRIES[winner]}が${COUNTRIES[loser]}に大勝`],
  [/^event = Deaflympics qualifier\. result = (\w+) lost to (\w+)$/u,
    ([, loser, winner]) => COUNTRIES[winner] && COUNTRIES[loser]
      && `デフリンピック予選で${COUNTRIES[loser]}が${COUNTRIES[winner]}に敗れる`],
  [/^country = (\w+)\. action = announces Deaflympics squad\. size = (\d{2})$/u,
    ([, country, size]) => COUNTRIES[country] && `${COUNTRIES[country]}がデフリンピック代表${size}人を発表`],
  [/^country = (\w+)\. (.+)$/u, ([, country, rest]) => {
    const text = new Map([
      ['issue = shortage of skilled sign language teachers', 'で熟練した手話教員が不足'],
      ['goal = defend the Deaflympics 10,000 metre title', 'がデフリンピック1万メートルのタイトル防衛を目指す'],
      ['goal = historic basketball win at the Deaflympics', 'のバスケットボール代表がデフリンピックで歴史的勝利を目指す'],
      ['goal = strong handball result at the Tokyo 2025 Deaflympics', 'が東京2025デフリンピックのハンドボールで上位を目指す'],
    ]).get(rest);
    return COUNTRIES[country] && text && COUNTRIES[country] + text;
  }],
];

export function factHeadline(article, now, options) {
  const text = article.originalTitle;
  const { facts, claim, reason } = worldPublicFacts({ topic: article.topicLabel, original_title: text, original_summary: article.originalSummary,
    world: { sourceUrl: article.sourceUrl, url: article.id, mode: article.sourceMode, publishedAt: article.publishedAt } }, now, options);
  if (!facts || (options?.whole && (claim || reason))) return null;
  if (NOTICES.has(facts)) return NOTICES.get(facts);
  for (const [pattern, write] of RECORDS) {
    const match = pattern.exec(facts);
    if (match) return write(match, text) || null;
  }
  return null;
}
