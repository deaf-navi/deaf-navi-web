// Closed vocabulary for headlines translated without any request. One line is
// "Japanese: source phrase, source phrase". A word missing here holds the whole
// headline, so add only words with a single meaning in a public notice.
// People's names, medical terms, negation, numbers and quotations are left out
// on purpose. So are forms that can be read as both active and passive.
const table = text => text.trim().split('\n').flatMap(line => {
  const at = line.indexOf(':');
  const value = line.slice(0, at).trim();
  return line.slice(at + 1).split(',').map(phrase => [phrase.trim(), value]).filter(([phrase]) => phrase);
});
const list = text => table('-: ' + text);
const inflect = (text, ends) => table(text).flatMap(([stem, value]) => ends.map(end => [stem + end, value]));

const tidy = text => text.replace(/\s*([:,،])\s*/gu, ' $1 ').replace(/[.。]$/u, '').replace(/\s+/gu, ' ').trim();
const latin = text => tidy(text.normalize('NFC')
  // Before lowercasing, so that the pronoun "us" is never a country.
  .replace(/(?<!\p{L})U\.?S\.?(?= |$)/gu, 'united states')
  .replace(/(?<!\p{L})U\.?K\.?(?= |$)/gu, 'united kingdom')
  .toLowerCase().replace(/[’‘]/gu, "'")
  .replace(/(?<=\p{L})-(?=\p{L})/gu, ' ')
  .replace(/(^| )(l|d|un|dell|all|nell|sull)'(?=\p{L})/gu, "$1$2' "));
// Join a separable German verb so that it has one position in the sentence.
const german = text => latin(text)
  .replace(/^(.+) (bietet|bieten) (.+) an$/u, '$1 $2 an $3')
  .replace(/^(.+) (führt|führen) (.+) ein$/u, '$1 $2 ein $3');
const arabic = text => tidy(text.normalize('NFC').replace(/[ً-ْـ]/gu, '').replace(/[أإآ]/gu, 'ا'));
const unspaced = text => text.normalize('NFC').toLowerCase().replace(/：/gu, ':').replace(/，/gu, ',')
  .replace(/\s+/gu, '').replace(/[.。]$/u, '');

const brands = table(`
  Google: google
  Apple: apple
  Microsoft: microsoft
  Netflix: netflix
  YouTube: youtube
  BBC: bbc
  ユネスコ: unesco
`);

// "things" and "compounds" are "Japanese/kind/links". The kind selects the
// Japanese verb. The links are the prepositions that keep the meaning: a course
// "of" sign language teaches it, a course "in" sign language may only use it.
const en = {
  normalize: latin, spaced: true, nationFirst: true,
  sign: table(`
    手話: sign language
    英国手話: british sign language, bsl
    アメリカ手話: american sign language, asl
    Auslan（オーストラリア手話）: auslan, australian sign language
    ニュージーランド手話: new zealand sign language, nzsl
    アイルランド手話: irish sign language
    インド手話: indian sign language
    ケニア手話: kenyan sign language
    南アフリカ手話: south african sign language, sasl
    韓国手話: korean sign language
    台湾手話: taiwan sign language
    トンガ手話: tongan sign language
    国際手話: international sign language
  `),
  det: list('the, a, an'),
  own: list('its, their'),
  in: list('in, in the'),
  of: list('of, of the'),
  by: list('by'),
  for: list('for, to, aimed at'),
  to: list('to'),
  with: list('with, through'),
  inSign: list('in'),
  trainIn: list('in'),
  links: table('in: in'),
  names: [...brands, ...table(`
    世界ろう連盟: world federation of the deaf, wfd
    国連: united nations
    RNID: rnid
    IEBC: iebc
    UBOS: ubos
    Apple TV: apple tv
    トンガろう協会: tonga deaf association
    ソンデ・ロータリークラブ: rotary club of sonde
    BHU: bhu
    ナクル郡議会議員: nakuru mcas
  `)],
  nations: table(`
    ケニア: kenyan
    ウガンダ: ugandan
    タンザニア: tanzanian
    ガーナ: ghanaian
    ナイジェリア: nigerian
    ルワンダ: rwandan
    エチオピア: ethiopian
    南アフリカ: south african
    ジンバブエ: zimbabwean
    ザンビア: zambian
    エジプト: egyptian
    モロッコ: moroccan
    サウジアラビア: saudi
    カタール: qatari
    インド: indian
    パキスタン: pakistani
    バングラデシュ: bangladeshi
    ネパール: nepali, nepalese
    スリランカ: sri lankan
    シンガポール: singaporean
    マレーシア: malaysian
    フィリピン: philippine, filipino
    インドネシア: indonesian
    タイ: thai
    ベトナム: vietnamese
    台湾: taiwanese
    中国: chinese
    韓国: south korean
    日本: japanese
    オーストラリア: australian
    米国: american
    英国: british
    アイルランド: irish
    スコットランド: scottish
    ウェールズ: welsh
    カナダ: canadian
    フランス: french
    ドイツ: german
    スペイン: spanish
    イタリア: italian
    ポルトガル: portuguese
    メキシコ: mexican
    ブラジル: brazilian
    コロンビア: colombian
    アルゼンチン: argentine
    ウクライナ: ukrainian
  `),
  places: table(`
    ケニア: kenya
    ウガンダ: uganda
    タンザニア: tanzania
    ガーナ: ghana
    ナイジェリア: nigeria
    ルワンダ: rwanda
    エチオピア: ethiopia
    南アフリカ: south africa
    ジンバブエ: zimbabwe
    ザンビア: zambia
    ナミビア: namibia
    ボツワナ: botswana
    エジプト: egypt
    モロッコ: morocco
    サウジアラビア: saudi arabia
    アラブ首長国連邦: uae, united arab emirates
    カタール: qatar
    インド: india
    パキスタン: pakistan
    バングラデシュ: bangladesh
    ネパール: nepal
    スリランカ: sri lanka
    シンガポール: singapore
    マレーシア: malaysia
    フィリピン: philippines
    インドネシア: indonesia
    タイ: thailand
    ベトナム: vietnam
    台湾: taiwan
    香港: hong kong
    中国: china
    韓国: south korea
    日本: japan
    オーストラリア: australia
    ニュージーランド: new zealand
    フィジー: fiji
    トンガ: tonga
    米国: united states
    英国: united kingdom, britain
    アイルランド: ireland
    北アイルランド: northern ireland
    スコットランド: scotland
    ウェールズ: wales
    イングランド: england
    カナダ: canada
    フランス: france
    ドイツ: germany
    スペイン: spain
    イタリア: italy
    ポルトガル: portugal
    メキシコ: mexico
    ブラジル: brazil
    コロンビア: colombia
    アルゼンチン: argentina
    ウクライナ: ukraine
    ロンドン: london
    マンチェスター: manchester
    リバプール: liverpool
    バーミンガム: birmingham
    グラスゴー: glasgow
    エディンバラ: edinburgh
    カーディフ: cardiff
    ベルファスト: belfast
    ダブリン: dublin
    ニューヨーク: new york
    ロサンゼルス: los angeles
    シカゴ: chicago
    トロント: toronto
    バンクーバー: vancouver
    モントリオール: montreal
    メルボルン: melbourne
    ブリスベン: brisbane
    オークランド: auckland
    デリー: delhi
    ムンバイ: mumbai
    チェンナイ: chennai
    ハイデラバード: hyderabad
    ケララ州: kerala
    カルナータカ州: karnataka
    マハーラーシュトラ州: maharashtra
    タミル・ナドゥ州: tamil nadu
    ナイロビ: nairobi
    カンパラ: kampala
    アクラ: accra
    ラゴス: lagos
    ケープタウン: cape town
    ヨハネスブルク: johannesburg
    カイロ: cairo
    ドバイ: dubai
    アブダビ: abu dhabi
  `),
  bodies: table(`
    政府: government, govt, national government
    教育省: ministry of education, education ministry
    教育当局: department of education, education department, education authority
    文化省: ministry of culture, culture ministry
    議会: parliament
    上院: senate
    警察: police, police department
    消防当局: fire department, fire service
    選挙管理委員会: election commission, electoral commission
    最高裁判所: supreme court
    市議会: city council
    自治体: council, councils, local council, local councils, local authorities
    ろう者協会: deaf association, association of the deaf
    ろう者コミュニティ: deaf community
  `),
  sites: table(`
    学校: school, schools
    小学校: primary school, primary schools, elementary school, elementary schools
    高校: high school, high schools
    幼稚園: kindergarten, kindergartens
    ろう学校: deaf school, deaf schools, school for the deaf, schools for the deaf
    大学: university, universities
    図書館: library, libraries
    公共図書館: public library, public libraries
    市立図書館: city library, municipal library
    ミュージアム: museum, museums
    美術館: art museum, art museums
    国立博物館: national museum
    ギャラリー: gallery, galleries, art gallery
    劇場: theatre, theater, theatres, theaters
    映画館: cinema, cinemas
    動物園: zoo, zoos
    空港: airport, airports
    鉄道会社: railway company
    航空会社: airline, airlines
    銀行: bank, banks
    教会: church, churches
    モスク: mosque, mosques
    慈善団体: charity, charities
    NGO: ngo, ngos
    非営利団体: nonprofit, nonprofits, non profit
    ろう者団体: deaf organisation, deaf organisations, deaf organization, deaf organizations, deaf group, deaf groups
    障害者団体: disability group, disability groups, disability organisations, disability organizations
    放送局: broadcaster, broadcasters
    公共放送局: public broadcaster
    テレビ局: tv station, tv channel, television station
    企業: company, companies
    テクノロジー企業: tech company, technology company
    スタートアップ企業: startup, startups, start up
    レストラン: restaurant, restaurants
    カフェ: cafe, café, cafes
    ホテル: hotel, hotels
  `),
  university: list('university of'),
  groups: table(`
    ろう者: deaf people, the deaf, deaf persons
    難聴者: hard of hearing people, the hard of hearing
    ろう者・難聴者: deaf and hard of hearing people, deaf and hard of hearing, the deaf and hard of hearing, deaf or hard of hearing people
    盲ろう者: deafblind people
    聴覚障害のある人: hearing impaired people, the hearing impaired, people with hearing impairments
    ろうの生徒・学生: deaf students
    ろう・難聴の生徒・学生: deaf and hard of hearing students
    ろう児: deaf children
    ろう・難聴児: deaf and hard of hearing children
    ろう児の保護者: parents of deaf children
    ろう者の来場者: deaf visitors
    ろう者の観客: deaf audiences
    ろう者の観光客: deaf tourists
    ろう者の有権者: deaf voters
    ろう者の利用客: deaf customers
    ろう者の乗客: deaf passengers
    生徒・学生: students
    大学生: university students, college students
    児童・生徒: pupils, schoolchildren, school children, school students
    子ども: children
    保護者: parents
    教員: teachers
    職員: staff, staff members
    空港職員: airport staff
    ミュージアム職員: museum staff
    従業員: employees, workers
    公務員: civil servants, public servants, government employees
    警察官: police officers
    消防士: firefighters
    図書館員: librarians
    ボランティア: volunteers
    バス運転手: bus drivers
    タクシー運転手: taxi drivers
    客室乗務員: cabin crew, flight attendants
    記者: journalists
    弁護士: lawyers
    説教師: preachers
    女性説教師: female preachers, women preachers
    住民: residents
    観光客: tourists
    研究者: researchers
    科学者: scientists
    エンジニア: engineers
    活動家: activists, campaigners
  `),
  learners: table('警察官: police'),
  before: table(`
    無料の: free
    新しい: new
    初の: first
    1日限りの: one day
    2日間の: two day
    3日間の: three day
    4日間の: four day
    5日間の: five day
    1週間の: week long
    オンライン: online
  `),
  after: table('オンライン: online'),
  compounds: table(`
    教室/class: class, classes, lessons
    講座/class: course, courses
    研修/class: training, training course, training courses
    研修プログラム/class: training programme, training programmes, training program, training programs
    プログラム/class: programme, programmes, program, programs
    ワークショップ/class: workshop, workshops
    カリキュラム/item: curriculum
    通訳/service: interpretation, interpreting
    通訳サービス/service: interpretation service, interpretation services, interpreting service, interpreting services, interpreter service, interpreter services
    サービス/service: service, services
    通訳者/person: interpreter, interpreters
    の書籍/item: books, book
    ツアー/event: tour, tours
    ガイドツアー/event: guided tour, guided tours
    アプリ/item: app, apps
    学習アプリ/item: learning app
    翻訳アプリ/item: translation app
    辞書/item: dictionary
    動画/item: video, videos
    ウェブサイト/item: website
    アバター/item: avatar, avatars
    プラットフォーム/item: platform
    フェスティバル/event: festival
    週間/event: week
    法/law: law, act
    法案/law: bill
  `),
  things: table(`
    研修/class/in: training
    ツアー/event/in: tour, tours
    ガイドツアー/event/in: guided tour, guided tours
    動画/item/in: video, videos
    の書籍/item/in: book, books
    公演/event/in: performance, performances
  `),
  objects: table(`
    字幕/caption: captions, captioning, subtitles
    リアルタイム字幕/caption: live captions, live captioning, real time captions
    クローズドキャプション/caption: closed captions, closed captioning
    字幕サービス/service: captioning service, captioning services
    ろう者理解研修/class: deaf awareness training
    ろう者映画祭/event: deaf film festival
    ろう学校/place: school for the deaf, deaf school, school for deaf children, school for deaf students
    ろう者の権利/cause: deaf rights
    手話の承認/cause: recognition of sign language
    手話の公式な承認/cause: official recognition of sign language
    手話対応機能/item: sign language accessibility feature, sign language accessibility features
    手話放送/service: sign language broadcasts, sign language broadcast
    全国手話辞典/item: national sign language dictionary
  `),
  verbs: table(`
    provide/now: offer, offers, provide, provides
    receive/now: gets, get
    review/plan: to review provision of, to review the provision of
    launch/now: launch, launches
    launch/past: launched
    introduce/now: introduce, introduces, roll out, rolls out
    introduce/past: introduced, rolled out
    add/now: add, adds
    add/past: added
    expand/now: expand, expands
    expand/past: expanded
    open/now: open, opens
    open/past: opened
    hold/now: hold, holds, host, hosts, organise, organises, organize, organizes
    hold/past: held, hosted, organised, organized
    operate/now: run, runs
    publish/now: publish, publishes, release, releases
    publish/past: published, released
    develop/now: develop, develops
    develop/past: developed
    create/now: create, creates
    create/past: created
    mandate/now: mandate, mandates
    mandate/past: mandated
    hire/now: hire, hires
    hire/past: hired
    deploy/now: deploy, deploys
    deploy/past: deployed
    approve/now: approve, approves
    approve/past: approved
    pass/now: pass, passes
    pass/past: passed
    demand/now: demand, demands, call for, calls for
    demand/past: demanded, called for
    train/now: train, trains
    train/past: trained
    teach/now: teach, teaches
    learn/now: learn, learns, are learning
    learn/past: learned, learnt
    attend/now: receive, receives, attend, attends, take, takes
    attend/past: received, attended, took
    complete/now: complete, completes
    complete/past: completed
    recognise/now: recognise, recognises, recognize, recognizes
    recognise/past: recognised, recognized
    commit/now: promote, promotes
    commit/past: promoted
    enrol/now: open registration for, opens registration for
    enrol/past: opened registration for
  `),
  infinitives: table(`
    provide: offer, provide
    staff: have
    launch: launch
    introduce: introduce, roll out
    add: add
    expand: expand
    open: open
    hold: hold, host, organise, organize
    operate: run
    publish: publish, release
    develop: develop
    create: create
    mandate: mandate
    hire: hire
    deploy: deploy
    approve: approve
    pass: pass
    train: train
    teach: teach
    learn: learn
    attend: receive, attend, take
    recognise: recognise, recognize
    commit: promote
    enrol: open registration for
  `),
  modals: table(`
    plan: to, will, set to
    intend: plan to, plans to, planning to
    seek: aim to, aims to, seek to, seeks to
    urged: urged to, is urged to, was urged to, asked to
    vote: vote to, votes to, voted to
    motion: pass motion to, passes motion to, pass a motion to, passes a motion to
  `),
  passives: table(`
    provide/now: offered, provided
    launch/now: launched, launch, launches, start, starts, begin, begins
    introduce/now: introduced, rolled out
    add/now: added
    expand/now: expanded
    hold/now: held
    publish/now: published, released
    develop/now: developed
    hire/now: hired
    approve/now: approved
    pass/now: passed
    recognise/now: recognised, recognized
    provide/plan: to be offered, to be provided
    launch/plan: to be launched, to launch, to start, to begin
    introduce/plan: to be introduced
    hold/plan: to be held
    recognise/plan: to be recognised, to be recognized
  `),
  where: table(`
    学校: in schools, at schools, in school, at school
    小学校: in primary schools
    教室: in classrooms
    大学: at universities, in universities
    空港: at airports, at airport
    駅: at railway stations, at train stations
    公共交通機関: on public transport
    投票所: at polling stations
    議会: in parliament
    裁判所: in courts, in court
    官公庁: at government offices, in government offices
    図書館: at libraries, in libraries, at library
    ミュージアム: at museums, in museums, at museum
    劇場: in theatres, in theaters
    映画館: in cinemas
    テレビ: on tv, on television
  `),
  contact: table(`
    との意思疎通の強化: to strengthen communication with, to enhance communication with, to boost communication with
    との意思疎通の改善: to improve communication with
    との意思疎通の円滑化: to facilitate communication with, to ease communication with
    との意思疎通: to communicate with
    の支援: to support, to help, to assist
    への対応の向上: to better serve
    のインクルージョンの推進: to promote inclusion of, to promote the inclusion of
  `),
  purposes: table(`
    インクルージョンの推進: to promote inclusion, to boost inclusion, to aid inclusion
    アクセシビリティの向上: to improve accessibility, to enhance accessibility, to boost accessibility
  `),
  values: table(`
    インクルージョン: inclusion
    アクセシビリティ: accessibility
  `),
  as: list('as official language, as an official language, as the official language'),
  topics: table(`
    アート: art
    演劇: theatre, theater
    映画: cinema, film
    音楽: music
    文化: culture
    文学: literature
    詩: poetry
    歴史: history
    科学: science
    ダンス: dance
    物語: stories, storytelling
  `),
  labels: table(`
    インクルージョン: inclusion
    アクセシビリティ: accessibility
    文化: culture
    教育: education
  `),
};

const es = {
  normalize: latin, spaced: true,
  sign: table(`
    手話: lengua de señas, lengua de signos, lenguaje de señas, lenguaje de signos
    メキシコ手話: lengua de señas mexicana, lsm
    アルゼンチン手話: lengua de señas argentina, lsa
    コロンビア手話: lengua de señas colombiana
    チリ手話: lengua de señas chilena
    ペルー手話: lengua de señas peruana
    エクアドル手話: lengua de señas ecuatoriana
    スペイン手話: lengua de signos española, lse
  `),
  det: list('el, la, los, las, un, una, unos, unas'),
  own: list('su, sus'),
  in: list('en'),
  of: list('de, del, de la'),
  for: list('para, a, dirigido a, dirigida a, dirigidos a, dirigidas a'),
  to: list('a'),
  with: list('con, mediante, a través de'),
  inSign: list('en'),
  trainIn: list('en'),
  links: table(`
    de: de, de la
    en: en
  `),
  names: [...brands, ...table(`
    国連: naciones unidas
  `)],
  nations: [...inflect(`
    メキシコ: mexican
    アルゼンチン: argentin
    コロンビア: colombian
    チリ: chilen
    ペルー: peruan
    エクアドル: ecuatorian
    ウルグアイ: uruguay
    パラグアイ: paraguay
    ボリビア: bolivian
    ベネズエラ: venezolan
    キューバ: cuban
    パナマ: panameñ
    ホンジュラス: hondureñ
    グアテマラ: guatemaltec
    ブラジル: brasileñ
    ドミニカ共和国: dominican
    プエルトリコ: puertorriqueñ
    イタリア: italian
  `, ['o', 'a', 'os', 'as']), ...table(`
    スペイン: español, española, españoles, españolas
    コスタリカ: costarricense, costarricenses
    ニカラグア: nicaragüense, nicaragüenses
    米国: estadounidense, estadounidenses
    フランス: francés, francesa
  `)],
  places: table(`
    メキシコ: méxico
    アルゼンチン: argentina
    コロンビア: colombia
    チリ: chile
    ペルー: perú
    エクアドル: ecuador
    ウルグアイ: uruguay
    パラグアイ: paraguay
    ボリビア: bolivia
    ベネズエラ: venezuela
    キューバ: cuba
    パナマ: panamá
    コスタリカ: costa rica
    グアテマラ: guatemala
    ホンジュラス: honduras
    エルサルバドル: el salvador
    ニカラグア: nicaragua
    ドミニカ共和国: república dominicana
    プエルトリコ: puerto rico
    スペイン: españa
    ブラジル: brasil
    米国: estados unidos
    マドリード: madrid
    バルセロナ: barcelona
    バレンシア: valencia
    セビリア: sevilla
    メキシコ市: ciudad de méxico, cdmx
    グアダラハラ: guadalajara
    モンテレイ: monterrey
    ボゴタ: bogotá
    メデジン: medellín
    リマ: lima
    キト: quito
    ブエノスアイレス: buenos aires
    モンテビデオ: montevideo
  `),
  bodies: table(`
    政府: gobierno
    教育省: ministerio de educación
    教育当局: secretaría de educación
    文化省: ministerio de cultura
    議会: parlamento, congreso nacional, congreso de la república
    上院: senado
    下院: cámara de diputados
    警察: policía
    国家警察: policía nacional
    最高裁判所: corte suprema
    市当局: ayuntamiento, alcaldía, municipalidad
    自治体: municipio, municipios
    ろう者協会: asociación de sordos, asociación de personas sordas
    ろう者コミュニティ: comunidad sorda
  `),
  sites: table(`
    学校: escuela, escuelas, colegio, colegios
    小学校: escuela primaria, escuelas primarias
    ろう学校: escuela para sordos, escuela de sordos
    大学: universidad, universidades
    図書館: biblioteca, bibliotecas
    公共図書館: biblioteca pública, bibliotecas públicas
    ミュージアム: museo, museos
    美術館: museo de arte
    劇場: teatro, teatros
    映画館: cine, cines
    動物園: zoológico
    空港: aeropuerto, aeropuertos
    銀行: banco, bancos
    教会: iglesia, iglesias
    企業: empresa, empresas
    スタートアップ企業: startup
    財団: fundación
    NGO: ong
    レストラン: restaurante, restaurantes
    カフェ: cafetería
    ホテル: hotel, hoteles
  `),
  university: list('universidad de'),
  groups: table(`
    ろう者: personas sordas, sordos, personas con sordera
    難聴者: personas hipoacúsicas
    ろう者・難聴者: personas sordas e hipoacúsicas, sordos e hipoacúsicos
    聴覚障害のある人: personas con discapacidad auditiva
    ろうの生徒・学生: estudiantes sordos, alumnos sordos
    ろう児: niños sordos, niños y niñas sordos, niñas y niños sordos
    生徒・学生: estudiantes
    大学生: estudiantes universitarios, universitarios
    児童・生徒: alumnos, escolares
    子ども: niños, niños y niñas, niñas y niños
    教員: docentes, maestros, profesores
    職員: personal
    従業員: empleados, trabajadores
    公務員: funcionarios, funcionarios públicos, servidores públicos, empleados públicos
    警察官: policías, agentes de policía, agentes policiales
    消防士: bomberos
    ボランティア: voluntarios
    保護者: padres de familia
    バス運転手: conductores de autobús, choferes de autobús
    来場者: visitantes
    観光客: turistas
    住民: residentes, vecinos
    研究者: investigadores
    活動家: activistas
    図書館員: bibliotecarios
    説教師: predicadores
    女性説教師: predicadoras
  `),
  before: table(`
    新しい: nuevo, nueva, nuevos, nuevas
    初の: primer, primera
  `),
  after: table(`
    無料の: gratuito, gratuita, gratuitos, gratuitas, gratis
    オンライン: online, en línea, virtual, virtuales
  `),
  things: table(`
    教室/class/de: clase, clases
    講座/class/de: curso, cursos
    ワークショップ/class/de: taller, talleres
    研修/class/de+en: capacitación, capacitaciones, formación
    ツアー/event/en: visitas, recorrido, recorridos
    ガイドツアー/event/en: visita guiada, visitas guiadas, recorrido guiado, recorridos guiados
    公演/event/en: función, funciones
    通訳者/person/de+en: intérprete, intérpretes
    通訳/service/de+en: interpretación
    通訳サービス/service/de+en: servicio de interpretación, servicios de interpretación, servicio de intérpretes
    辞書/item/de: diccionario
    アプリ/item/de: app, aplicación
    学習アプリ/item/-: app para aprender, aplicación para aprender
    動画/item/en: video, videos, vídeo, vídeos
    の書籍/item/en: libro, libros
    法/law/de: ley
    法案/law/de: proyecto de ley
  `),
  objects: table(`
    字幕/caption: subtítulos
    ろう学校/place: escuela para sordos, escuela para niños sordos
    手話の承認/cause: reconocimiento de la lengua de señas, reconocimiento de la lengua de signos
  `),
  verbs: table(`
    provide/now: ofrece, ofrecen, brinda, brindan, imparte, imparten
    provide/past: ofreció, ofrecieron, brindó, brindaron, impartió, impartieron
    provide/plan: ofrecerá, ofrecerán, brindará, brindarán, impartirá, impartirán
    launch/now: lanza, lanzan
    launch/past: lanzó, lanzaron
    launch/plan: lanzará, lanzarán
    introduce/now: incorpora, incorporan, implementa, implementan
    introduce/past: incorporó, incorporaron, implementó, implementaron
    introduce/plan: incorporará, incorporarán, implementará, implementarán
    add/now: añade, añaden, agrega, agregan
    add/past: añadió, añadieron, agregó, agregaron
    expand/now: amplía, amplían
    expand/past: amplió, ampliaron
    expand/plan: ampliará, ampliarán
    open/now: abre, abren
    open/past: abrió, abrieron
    open/plan: abrirá, abrirán
    hold/now: organiza, organizan, realiza, realizan
    hold/past: organizó, organizaron, realizó, realizaron
    hold/plan: organizará, organizarán, realizará, realizarán
    publish/now: publica, publican
    publish/past: publicó, publicaron
    publish/plan: publicará, publicarán
    develop/now: desarrolla, desarrollan
    develop/past: desarrolló, desarrollaron
    develop/plan: desarrollará, desarrollarán
    create/now: crea, crean
    create/past: creó, crearon
    create/plan: creará, crearán
    approve/now: aprueba, aprueban
    approve/past: aprobó, aprobaron
    approve/plan: aprobará, aprobarán
    demand/now: exige, exigen, pide, piden, reclama, reclaman
    demand/past: exigió, exigieron, pidió, pidieron, reclamó, reclamaron
    train/now: capacita, capacitan, capacita a, capacitan a, forma a, forman a
    train/past: capacitó, capacitaron, capacitó a, capacitaron a, formó a, formaron a
    train/plan: capacitará, capacitarán, capacitará a, capacitarán a, formará a, formarán a
    teach/now: enseña, enseñan
    teach/past: enseñó, enseñaron
    teach/plan: enseñará, enseñarán
    learn/now: aprende, aprenden
    learn/past: aprendió, aprendieron
    learn/plan: aprenderá, aprenderán
    attend/now: recibe, reciben
    attend/past: recibió, recibieron
    attend/plan: recibirá, recibirán
    recognise/now: reconoce, reconocen
    recognise/past: reconoció, reconocieron
    recognise/plan: reconocerá, reconocerán
    commit/now: apuesta por, apuestan por, promueve, promueven, impulsa, impulsan, fomenta, fomentan
    commit/past: apostó por, apostaron por, promovió, promovieron, impulsó, impulsaron, fomentó, fomentaron
    commit/plan: apostará por, apostarán por, promoverá, promoverán, impulsará, impulsarán, fomentará, fomentarán
    enrol/now: abre inscripciones para, abren inscripciones para
    enrol/past: abrió inscripciones para, abrieron inscripciones para
    enrol/plan: abrirá inscripciones para, abrirán inscripciones para
  `),
  infinitives: table(`
    provide: ofrecer, brindar, impartir
    launch: lanzar
    introduce: incorporar, implementar
    add: añadir, agregar
    expand: ampliar
    open: abrir
    hold: organizar, realizar
    publish: publicar
    develop: desarrollar
    create: crear
    approve: aprobar
    train: capacitar, capacitar a, formar a
    teach: enseñar
    recognise: reconocer
  `),
  modals: table(`
    intend: planea, planean, prevé, prevén
    seek: busca, buscan
  `),
  // Spanish headlines often drop the subject: "Ofrecen curso de ...".
  impersonal: table(`
    provide/now: ofrecen, brindan, imparten, dictan
    launch/now: lanzan
    open/now: abren
    hold/now: organizan, realizan
    develop/now: desarrollan
    create/now: crean
    approve/now: aprueban
    train/now: capacitan, capacitan a
    demand/now: exigen, piden, reclaman
    enrol/now: abren inscripciones para
  `),
  where: table(`
    学校: en escuelas, en las escuelas, en colegios, en los colegios
    大学: en universidades, en las universidades
    空港: en aeropuertos, en los aeropuertos, en el aeropuerto
    図書館: en bibliotecas, en las bibliotecas
    ミュージアム: en museos, en los museos
    議会: en el congreso, en el parlamento
    裁判所: en juzgados, en tribunales
    投票所: en centros de votación
    官公庁: en oficinas públicas
    公共交通機関: en el transporte público
    テレビ: en televisión, en la televisión
  `),
  contact: table(`
    との意思疎通の強化: para fortalecer la comunicación con
    との意思疎通の改善: para mejorar la comunicación con
    との意思疎通の円滑化: para facilitar la comunicación con
    との意思疎通: para comunicarse con
    の支援: para apoyar a, para ayudar a
    への対応の向上: para mejorar la atención a
    のインクルージョンの推進: para promover la inclusión de, para la inclusión de
  `),
  purposes: table(`
    インクルージョンの推進: para promover la inclusión, para fomentar la inclusión, para la inclusión
    アクセシビリティの向上: para mejorar la accesibilidad
  `),
  values: table(`
    インクルージョン: inclusión, la inclusión
    アクセシビリティ: accesibilidad, la accesibilidad
  `),
  as: list('como idioma oficial, como lengua oficial'),
  topics: table(`
    アート: arte
    演劇: teatro
    映画: cine
    音楽: música
    文化: cultura
    文学: literatura
    詩: poesía
    歴史: historia
    科学: ciencia
    ダンス: danza
    物語: cuentos
  `),
  labels: table(`
    インクルージョン: inclusión
    アクセシビリティ: accesibilidad
    文化: cultura
    教育: educación
  `),
};

const pt = {
  normalize: latin, spaced: true,
  sign: table(`
    ブラジル手話: libras, língua brasileira de sinais
    手話: língua de sinais, língua gestual
    ポルトガル手話: língua gestual portuguesa
  `),
  det: list('o, a, os, as, um, uma'),
  own: list('seu, sua, seus, suas'),
  in: list('em, no, na'),
  of: list('de, do, da'),
  for: list('para, a, aos, às, voltado para, voltada para, voltados para, voltadas para'),
  to: list('a, aos, para'),
  with: list('com, por meio de'),
  inSign: list('em'),
  trainIn: list('em'),
  links: table(`
    de: de
    em: em
  `),
  names: brands,
  nations: [...inflect(`
    ブラジル: brasileir
    メキシコ: mexican
    アルゼンチン: argentin
    コロンビア: colombian
    アンゴラ: angolan
    モザンビーク: moçambican
    イタリア: italian
  `, ['o', 'a', 'os', 'as']), ...table('ポルトガル: português, portuguesa, portugueses, portuguesas')],
  places: table(`
    ブラジル: brasil
    ポルトガル: portugal
    アンゴラ: angola
    モザンビーク: moçambique
    サンパウロ: são paulo
    リオデジャネイロ: rio de janeiro
    ブラジリア: brasília
    レシフェ: recife
    フォルタレザ: fortaleza
    クリチバ: curitiba
    ベロオリゾンテ: belo horizonte
    ポルトアレグレ: porto alegre
    マナウス: manaus
    ベレン: belém
    バイーア州: bahia
    ミナスジェライス州: minas gerais
    サンタカタリーナ州: santa catarina
    リスボン: lisboa
    ポルト: porto
  `),
  bodies: table(`
    政府: governo
    州政府: governo estadual, governo do estado
    市当局: prefeitura
    教育省: ministério da educação
    教育当局: secretaria de educação, secretaria da educação
    市教育局: secretaria municipal de educação
    議会: congresso nacional, parlamento
    上院: senado
    下院: câmara dos deputados
    警察: polícia
    軍警察: polícia militar
    ろう者協会: associação de surdos
    ろう者コミュニティ: comunidade surda
  `),
  sites: table(`
    学校: escola, escolas
    ろう学校: escola de surdos, escola para surdos
    大学: universidade, universidades, faculdade
    図書館: biblioteca, bibliotecas
    ミュージアム: museu, museus
    美術館: museu de arte
    劇場: teatro, teatros
    映画館: cinema, cinemas
    空港: aeroporto, aeroportos
    銀行: banco, bancos
    教会: igreja, igrejas
    企業: empresa, empresas
    スタートアップ企業: startup
    財団: fundação
    NGO: ong
  `),
  university: list('universidade de, universidade do'),
  groups: table(`
    ろう者: surdos, pessoas surdas
    聴覚障害のある人: pessoas com deficiência auditiva, deficientes auditivos
    ろうの生徒・学生: alunos surdos, estudantes surdos
    ろう児: crianças surdas
    生徒・学生: alunos, estudantes
    子ども: crianças
    教員: professores, docentes, educadores
    公務員: servidores, servidores públicos
    市職員: servidores municipais
    職員: funcionários, colaboradores
    教育関係者: profissionais da educação
    警察官: policiais
    軍警察官: policiais militares
    消防士: bombeiros
    ボランティア: voluntários
    研究者: pesquisadores
    活動家: ativistas
    住民: moradores
    来場者: visitantes
    観光客: turistas
  `),
  before: table(`
    新しい: novo, nova, novos, novas
    初の: primeiro, primeira
  `),
  after: table(`
    無料の: gratuito, gratuita, gratuitos, gratuitas
    オンライン: online, on line, virtual
  `),
  things: table(`
    講座/class/de: curso, cursos
    ミニ講座/class/de: minicurso
    教室/class/de: aula, aulas
    ワークショップ/class/de: oficina, oficinas, workshop
    研修/class/de+em: capacitação, formação, treinamento
    ツアー/event/em: visitas
    ガイドツアー/event/em: visita guiada, visitas guiadas, visita mediada, visitas mediadas
    公演/event/em: espetáculo, espetáculos
    通訳者/person/de+em: intérprete, intérpretes
    通訳/service/de+em: interpretação
    通訳・翻訳/service/em: tradução
    通訳サービス/service/de+em: serviço de interpretação, serviços de interpretação, serviço de intérprete, serviço de intérpretes
    アプリ/item/de: aplicativo, app
    辞書/item/de: dicionário
    動画/item/em: vídeo, vídeos
    の書籍/item/em: livro, livros
    法/law/de: lei
    法案/law/de: projeto de lei
  `),
  objects: table(`
    字幕/caption: legendas
    ろう学校/place: escola para surdos
  `),
  verbs: table(`
    provide/now: oferece, oferecem, disponibiliza, disponibilizam
    provide/past: ofereceu, ofereceram, disponibilizou, disponibilizaram
    provide/plan: oferecerá, oferecerão, vai oferecer, vão oferecer, disponibilizará, vai disponibilizar
    launch/now: lança, lançam
    launch/past: lançou, lançaram
    launch/plan: lançará, lançarão, vai lançar
    introduce/now: implanta, implantam, implementa, implementam
    introduce/past: implantou, implementou
    introduce/plan: implantará, implementará, vai implantar, vai implementar
    expand/now: amplia, ampliam
    expand/past: ampliou, ampliaram
    expand/plan: ampliará, vai ampliar
    open/now: abre, abrem
    open/past: abriu, abriram
    open/plan: abrirá, vai abrir
    hold/now: promove, promovem, realiza, realizam, organiza, organizam
    hold/past: promoveu, promoveram, realizou, realizaram, organizou
    hold/plan: promoverá, realizará, vai promover, vai realizar
    publish/now: publica, publicam
    publish/past: publicou
    develop/now: desenvolve, desenvolvem
    develop/past: desenvolveu, desenvolveram
    create/now: cria, criam
    create/past: criou, criaram
    create/plan: criará, vai criar
    approve/now: aprova, aprovam
    approve/past: aprovou, aprovaram
    demand/now: pede, pedem, cobra, cobram, exige, exigem, reivindica, reivindicam
    demand/past: pediu, pediram, cobrou, cobraram, exigiu
    train/now: capacita, capacitam, treina, treinam
    train/past: capacitou, capacitaram, treinou
    train/plan: capacitará, vai capacitar
    teach/now: ensina, ensinam
    teach/past: ensinou, ensinaram
    learn/now: aprende, aprendem
    learn/past: aprendeu, aprenderam
    learn/plan: vão aprender, vai aprender
    attend/now: recebe, recebem, participam de
    attend/past: recebeu, receberam, participaram de
    recognise/now: reconhece, reconhecem
    recognise/past: reconheceu, reconheceram
    commit/now: promove, promovem, aposta em, aposta na
    commit/past: promoveu, promoveram
    enrol/now: abre inscrições para, abrem inscrições para, está com inscrições abertas para
    enrol/past: abriu inscrições para
    enrol/plan: abrirá inscrições para, vai abrir inscrições para
  `),
  where: table(`
    学校: em escolas, nas escolas
    市立学校: em escolas municipais, nas escolas municipais
    大学: em universidades
    空港: em aeroportos, nos aeroportos, no aeroporto
    図書館: em bibliotecas
    ミュージアム: em museus, nos museus
    投票所: em locais de votação
    公共交通機関: no transporte público
    テレビ: na tv, na televisão
  `),
  contact: table(`
    との意思疎通の強化: para fortalecer a comunicação com
    との意思疎通の改善: para melhorar a comunicação com
    との意思疎通の円滑化: para facilitar a comunicação com
    との意思疎通: para se comunicar com
    の支援: para apoiar, para ajudar
    への対応の向上: para melhorar o atendimento a
    のインクルージョンの推進: para promover a inclusão de, para a inclusão de
  `),
  purposes: table(`
    インクルージョンの推進: para promover a inclusão, para a inclusão
    アクセシビリティの向上: para melhorar a acessibilidade, para ampliar a acessibilidade
  `),
  values: table(`
    インクルージョン: inclusão, a inclusão
    アクセシビリティ: acessibilidade, a acessibilidade
  `),
  as: list('como língua oficial'),
  topics: table(`
    アート: arte
    演劇: teatro
    映画: cinema
    音楽: música
    文化: cultura
    文学: literatura
    詩: poesia
    歴史: história
    科学: ciência
    ダンス: dança
  `),
  labels: table(`
    インクルージョン: inclusão
    アクセシビリティ: acessibilidade
    文化: cultura
    教育: educação
  `),
};

const fr = {
  normalize: latin, spaced: true,
  sign: table(`
    手話: langue des signes, langage des signes
    フランス手話: langue des signes française, lsf
    ケベック手話: langue des signes québécoise, lsq
  `),
  det: list("le, la, les, l', un, une, des, du"),
  own: list('son, sa, ses, leur, leurs'),
  in: list('à, en, au, à la'),
  of: list("de, du, de la, d'"),
  for: list('pour, à, aux, destiné aux, destinée aux, destinés aux, destinées aux'),
  to: list('à, aux'),
  with: list('avec, grâce à'),
  inSign: list('en'),
  trainIn: list('à la, en'),
  links: table(`
    de: de
    en: en
    à la: à la
  `),
  names: [...brands, ...table('国連: nations unies')],
  nations: [...inflect(`
    メキシコ: mexicain
    モロッコ: marocain
    セネガル: sénégalais
    カメルーン: camerounais
    ケベック: québécois
    フランス: français
  `, ['', 'e', 's', 'es']), ...table(`
    カナダ: canadien, canadienne, canadiens, canadiennes
    チュニジア: tunisien, tunisienne, tunisiens, tunisiennes
    アルジェリア: algérien, algérienne, algériens, algériennes
    ベルギー: belge, belges
    スイス: suisse, suisses
  `)],
  places: table(`
    フランス: france
    カナダ: canada
    ケベック: québec
    ベルギー: belgique
    モロッコ: maroc
    チュニジア: tunisie
    アルジェリア: algérie
    セネガル: sénégal
    カメルーン: cameroun
    メキシコ: mexique
    パリ: paris
    リヨン: lyon
    マルセイユ: marseille
    トゥールーズ: toulouse
    モントリオール: montréal
    ダカール: dakar
  `),
  bodies: table(`
    政府: gouvernement
    教育省: ministère de l'éducation
    国民教育省: ministère de l'éducation nationale
    文化省: ministère de la culture
    議会: parlement
    国民議会: assemblée nationale
    上院: sénat
    警察: police
    市当局: mairie, ville
    ろう者協会: association des sourds
    ろう者コミュニティ: communauté sourde
  `),
  sites: table(`
    学校: école, écoles
    小学校: école primaire, écoles primaires
    大学: université, universités
    図書館: bibliothèque, bibliothèques, médiathèque, médiathèques
    ミュージアム: musée, musées
    美術館: musée d'art
    劇場: théâtre, théâtres
    映画館: cinéma, cinémas
    空港: aéroport, aéroports
    団体: association, associations
    企業: entreprise, entreprises
    スタートアップ企業: startup, start-up
  `),
  university: list('université de'),
  groups: table(`
    ろう者: sourds, personnes sourdes
    難聴者: malentendants, personnes malentendantes
    ろう者・難聴者: sourds et malentendants, personnes sourdes et malentendantes, personnes sourdes ou malentendantes
    ろうの児童・生徒: élèves sourds
    ろうの学生: étudiants sourds
    ろう児: enfants sourds
    児童・生徒: élèves
    学生: étudiants
    子ども: enfants
    教員: enseignants, professeurs
    職員: agents, personnel
    従業員: employés, salariés
    警察官: policiers
    消防士: pompiers
    ボランティア: bénévoles
    来場者: visiteurs
    観客: spectateurs
    観光客: touristes
    研究者: chercheurs
  `),
  before: table(`
    新しい: nouveau, nouvelle, nouveaux, nouvelles
    初の: premier, première
  `),
  after: table(`
    無料の: gratuit, gratuite, gratuits, gratuites
    オンライン: en ligne
  `),
  things: table(`
    講座/class/de: cours
    ワークショップ/class/de: atelier, ateliers
    研修/class/à la+en: formation, formations
    ツアー/event/en: visite, visites
    ガイドツアー/event/en: visite guidée, visites guidées
    公演/event/en: spectacle, spectacles
    通訳者/person/en: interprète, interprètes
    通訳/service/en: interprétation
    通訳サービス/service/en: service d'interprétation, services d'interprétation
    アプリ/item/de: application
    辞書/item/de: dictionnaire
    動画/item/en: vidéo, vidéos
    の書籍/item/en: livre, livres
  `),
  objects: table('字幕/caption: sous-titres, sous-titrage'),
  verbs: table(`
    provide/now: propose, proposent, offre, offrent
    provide/past: a proposé, ont proposé
    provide/plan: proposera, proposeront, va proposer, vont proposer
    launch/now: lance, lancent
    launch/past: a lancé, ont lancé
    launch/plan: lancera, lanceront, va lancer, vont lancer
    introduce/now: met en place, mettent en place
    introduce/past: a mis en place, ont mis en place
    introduce/plan: mettra en place, va mettre en place
    open/now: ouvre, ouvrent
    open/past: a ouvert, ont ouvert
    open/plan: ouvrira, va ouvrir
    hold/now: organise, organisent
    hold/past: a organisé, ont organisé
    hold/plan: organisera, va organiser
    publish/now: publie, publient
    publish/past: a publié, ont publié
    develop/now: développe, développent
    develop/past: a développé, ont développé
    create/now: crée, créent
    create/past: a créé, ont créé
    demand/now: réclame, réclament, demande, demandent
    demand/past: a réclamé, ont réclamé, a demandé, ont demandé
    train/now: forme, forment
    train/past: a formé, ont formé
    train/plan: formera, va former
    teach/now: enseigne, enseignent
    learn/now: apprend, apprennent
    learn/past: a appris, ont appris
    learn/plan: apprendra, apprendront, vont apprendre
    recognise/now: reconnaît, reconnait
    recognise/past: a reconnu
    recognise/plan: reconnaîtra
    commit/now: mise sur, misent sur, promeut, promeuvent, favorise, favorisent
    commit/past: a promu, a misé sur
  `),
  where: table(`
    学校: à l'école, dans les écoles
    大学: à l'université, dans les universités
    空港: à l'aéroport, dans les aéroports
    ミュージアム: au musée, dans les musées
    議会: au parlement
    テレビ: à la télévision
  `),
  contact: table(`
    との意思疎通の強化: pour renforcer la communication avec
    との意思疎通の改善: pour améliorer la communication avec
    との意思疎通の円滑化: pour faciliter la communication avec
    との意思疎通: pour communiquer avec
    の支援: pour aider, pour soutenir
    のインクルージョンの推進: pour favoriser l'inclusion des
  `),
  purposes: table(`
    インクルージョンの推進: pour favoriser l'inclusion, pour promouvoir l'inclusion, pour l'inclusion
    アクセシビリティの向上: pour améliorer l'accessibilité
  `),
  values: table(`
    インクルージョン: l'inclusion
    アクセシビリティ: l'accessibilité
  `),
  as: list('comme langue officielle'),
  topics: table(`
    アート: art
    演劇: théâtre
    映画: cinéma
    音楽: musique
    文化: culture
    文学: littérature
    詩: poésie
    歴史: histoire
    科学: science
    ダンス: danse
  `),
  labels: table(`
    インクルージョン: inclusion
    アクセシビリティ: accessibilité
    文化: culture
  `),
};

const it = {
  normalize: latin, spaced: true,
  sign: table(`
    手話: lingua dei segni, linguaggio dei segni
    イタリア手話: lingua dei segni italiana, lis
  `),
  det: list("il, lo, la, i, gli, le, l', un, uno, una, un'"),
  in: list('a, in'),
  of: list('di, del, della'),
  for: list('per, a, ai, agli, rivolto a, rivolti a, rivolto ai, rivolti ai'),
  to: list('a, ai, agli'),
  with: list('con'),
  inSign: list('in'),
  trainIn: list('in, nella'),
  links: table(`
    di: di, della
    in: in
  `),
  names: brands,
  nations: inflect(`
    イタリア: italian
    メキシコ: messican
  `, ['o', 'a', 'i', 'e']),
  places: table(`
    イタリア: italia
    メキシコ: messico
    ローマ: roma
    ミラノ: milano
    トリノ: torino
    ナポリ: napoli
    ボローニャ: bologna
    フィレンツェ: firenze
    ヴェネツィア: venezia
    ジェノバ: genova
    パレルモ: palermo
    シチリア: sicilia
  `),
  bodies: table(`
    政府: governo
    教育省: ministero dell'istruzione
    文化省: ministero della cultura
    議会: parlamento
    上院: senato
    警察: polizia
    市当局: comune
    ろう者コミュニティ: comunità sorda
  `),
  sites: table(`
    学校: scuola, scuole
    大学: università
    図書館: biblioteca, biblioteche
    ミュージアム: museo, musei
    劇場: teatro, teatri
    映画館: cinema
    空港: aeroporto, aeroporti
    団体: associazione, associazioni
    企業: azienda, aziende
  `),
  groups: table(`
    ろう者: sordi, persone sorde, non udenti
    ろうの生徒・学生: studenti sordi
    ろう児: bambini sordi
    生徒・学生: studenti
    児童・生徒: alunni
    子ども: bambini
    教員: insegnanti, docenti
    職員: dipendenti, personale
    警察官: poliziotti, agenti di polizia
    消防士: vigili del fuoco
    ボランティア: volontari
    来場者: visitatori
    観光客: turisti
    市民: cittadini
  `),
  before: table(`
    新しい: nuovo, nuova, nuovi, nuove
    初の: primo, prima
  `),
  after: table(`
    無料の: gratuito, gratuita, gratuiti, gratuite
    オンライン: online
  `),
  things: table(`
    講座/class/di: corso, corsi
    ワークショップ/class/di: laboratorio, laboratori
    研修/class/in: formazione
    ツアー/event/in: visite
    ガイドツアー/event/in: visita guidata, visite guidate
    公演/event/in: spettacolo, spettacoli
    通訳者/person/di+in: interprete, interpreti
    通訳/service/in: interpretariato, interpretazione
    通訳サービス/service/in: servizio di interpretariato, servizi di interpretariato
    辞書/item/di: dizionario
    動画/item/in: video
    の書籍/item/in: libro, libri
  `),
  objects: table('字幕/caption: sottotitoli'),
  verbs: table(`
    provide/now: offre, offrono, propone, propongono
    provide/past: ha offerto, hanno offerto, ha proposto
    provide/plan: offrirà, offriranno, proporrà
    launch/now: lancia, lanciano, avvia, avviano
    launch/past: ha lanciato, hanno lanciato, ha avviato
    launch/plan: lancerà, lanceranno, avvierà
    introduce/now: introduce, introducono
    introduce/past: ha introdotto, hanno introdotto
    introduce/plan: introdurrà
    open/now: apre, aprono
    open/past: ha aperto
    open/plan: aprirà
    hold/now: organizza, organizzano
    hold/past: ha organizzato, hanno organizzato
    hold/plan: organizzerà
    develop/now: sviluppa, sviluppano
    develop/past: ha sviluppato, hanno sviluppato
    create/now: crea, creano
    create/past: ha creato, hanno creato
    demand/now: chiede, chiedono
    demand/past: ha chiesto, hanno chiesto
    train/now: forma, formano
    train/past: ha formato
    train/plan: formerà
    learn/now: impara, imparano
    learn/past: hanno imparato
    learn/plan: impareranno
    recognise/now: riconosce
    recognise/past: ha riconosciuto
    commit/now: punta su, punta sull', puntano sull', promuove, promuovono
    commit/past: ha promosso, hanno promosso
  `),
  impersonal: table('launch/now: al via'),
  where: table(`
    学校: a scuola, nelle scuole
    大学: nelle università, all'università
    空港: in aeroporto, negli aeroporti
    ミュージアム: nei musei, al museo
    議会: in parlamento
    テレビ: in tv
  `),
  contact: table(`
    との意思疎通の強化: per rafforzare la comunicazione con
    との意思疎通の改善: per migliorare la comunicazione con
    との意思疎通の円滑化: per facilitare la comunicazione con
    との意思疎通: per comunicare con
  `),
  purposes: table(`
    インクルージョンの推進: per promuovere l'inclusione, per l'inclusione
    アクセシビリティの向上: per migliorare l'accessibilità
  `),
  values: table(`
    インクルージョン: inclusione, l'inclusione
    アクセシビリティ: accessibilità, l'accessibilità
  `),
  as: list('come lingua ufficiale'),
  topics: table(`
    アート: arte
    演劇: teatro
    映画: cinema
    音楽: musica
    文化: cultura
    文学: letteratura
    詩: poesia
    歴史: storia
    科学: scienza
    ダンス: danza
  `),
  labels: table(`
    インクルージョン: inclusione
    アクセシビリティ: accessibilità
    文化: cultura
  `),
};

const de = {
  normalize: german, spaced: true, nationFirst: true,
  sign: table(`
    手話: gebärdensprache
    ドイツ手話: deutsche gebärdensprache, deutscher gebärdensprache, dgs
  `),
  det: list('der, die, das, den, dem, ein, eine, einen'),
  in: list('in, in der'),
  for: list('für'),
  inSign: list('in'),
  trainIn: list('in'),
  links: table(`
    in: in
    für: für
  `),
  names: brands,
  nations: table(`
    ドイツ: deutsche, deutscher, deutsches
    オーストリア: österreichische, österreichischer, österreichisches
    メキシコ: mexikanische, mexikanischer, mexikanisches
  `),
  places: table(`
    ドイツ: deutschland
    オーストリア: österreich
    スイス: schweiz
    ベルリン: berlin
    ハンブルク: hamburg
    ミュンヘン: münchen
    ケルン: köln
    フランクフルト: frankfurt
    ウィーン: wien
    チューリヒ: zürich
  `),
  bodies: table(`
    連邦政府: bundesregierung
    連邦議会: bundestag
    警察: polizei
    市当局: stadt, stadtverwaltung
  `),
  sites: table(`
    ミュージアム: museum, museen
    市立図書館: stadtbibliothek
    図書館: bibliothek, bibliotheken
    大学: universität, universitäten
    学校: schule, schulen
    ろう学校: gehörlosenschule
    劇場: theater
    空港: flughafen
    動物園: zoo
  `),
  groups: table(`
    ろう者: gehörlose, gehörlose menschen
    難聴者: schwerhörige, schwerhörige menschen
    ろう者・難聴者: gehörlose und schwerhörige, gehörlose und schwerhörige menschen
    ろう児: gehörlose kinder
    子ども: kinder
    児童・生徒: schüler
    学生: studierende, studenten
    教員: lehrkräfte, lehrer
    警察官: polizisten
    来場者: besucher
  `),
  before: table(`
    新しい: neue, neuer, neues, neuen
    無料の: kostenlose, kostenloser, kostenloses, kostenlosen
    初の: erste, erster, erstes, ersten
  `),
  things: table(`
    ガイドツアー/event/in: führung, führungen
    公演/event/in: aufführung, aufführungen
    動画/item/in: video, videos
    アプリ/item/für: app
  `),
  objects: table(`
    手話講座/class: gebärdensprachkurs, gebärdensprachkurse
    手話通訳者/person: gebärdensprachdolmetscher
    字幕/caption: untertitel
  `),
  verbs: table(`
    provide/now: bietet an, bieten an
    introduce/now: führt ein, führen ein
    launch/now: startet, starten
    hold/now: organisiert, organisieren, veranstaltet, veranstalten
    develop/now: entwickelt, entwickeln
    demand/now: fordert, fordern
    learn/now: lernt, lernen
  `),
  where: table(`
    学校: in schulen, an schulen
    ミュージアム: im museum, in museen
    議会: im parlament
    テレビ: im fernsehen
  `),
};

const ar = {
  normalize: arabic, spaced: true,
  sign: table(`
    手話: لغة الإشارة
    エジプト手話: لغة الإشارة المصرية
  `),
  in: list('في'),
  trainIn: list('على, في'),
  nations: table(`
    エジプト: المصرية, المصري
    サウジアラビア: السعودية, السعودي
    アラブ首長国連邦: الإماراتية, الإماراتي
    カタール: القطرية, القطري
    クウェート: الكويتية, الكويتي
    ヨルダン: الأردنية, الأردني
    モロッコ: المغربية, المغربي
    チュニジア: التونسية, التونسي
    アルジェリア: الجزائرية, الجزائري
  `),
  places: table(`
    エジプト: مصر
    サウジアラビア: السعودية
    アラブ首長国連邦: الإمارات
    カタール: قطر
    クウェート: الكويت
    ヨルダン: الأردن
    モロッコ: المغرب
    チュニジア: تونس
    アルジェリア: الجزائر
    カイロ: القاهرة
    アレクサンドリア: الإسكندرية
    ドバイ: دبي
  `),
  names: table(`
    ドバイ警察: شرطة دبي
    アレクサンドリア図書館: مكتبة الإسكندرية
    行政検察庁: النيابة الإدارية
  `),
  bodies: table(`
    ワクフ（イスラム宗教財産）当局: الأوقاف
    ワクフ（イスラム宗教財産）省: وزارة الأوقاف
    政府: الحكومة
    議会: البرلمان
    教育省: وزارة التعليم, وزارة التربية والتعليم
    文化省: وزارة الثقافة
    内務省: وزارة الداخلية
    司法省: وزارة العدل
    社会連帯省: وزارة التضامن, وزارة التضامن الاجتماعي
    警察: الشرطة
  `),
  sites: table(`
    学校: المدرسة, المدارس
    大学: الجامعة, الجامعات
    図書館: المكتبة
    ミュージアム: المتحف, المتاحف
  `),
  university: list('جامعة'),
  groups: table(`
    ろう者: الصم
    難聴者: ضعاف السمع
    ろう者・難聴者: الصم وضعاف السمع, ضعاف السمع والصم
    聴覚障害のある人: ذوي الإعاقة السمعية, الأشخاص ذوي الإعاقة السمعية
    ろうの生徒・学生: الطلاب الصم
    ろう児: الأطفال الصم
    女性説教師: الواعظات
    説教師: الواعظين
    イマーム: الأئمة
    教員: المعلمين, المعلمون
    女性教員: المعلمات
    生徒・学生: الطلاب
    職員: الموظفين, موظفيها
    警察官: ضباط الشرطة
    ボランティア: المتطوعين, المتطوعون
    保護者: أولياء الأمور
  `),
  objects: table(`
    手話講座/class: دورة لغة الإشارة, دورة في لغة الإشارة, دورة لتعليم لغة الإشارة, دورات لغة الإشارة, دورات في لغة الإشارة, دورات لتعليم لغة الإشارة
    手話研修/class: دورة تدريبية على لغة الإشارة, دورة تدريبية في لغة الإشارة, دورات تدريبية على لغة الإشارة
    手話ワークショップ/class: ورشة عمل في لغة الإشارة, ورشة عمل لتعليم لغة الإشارة
    手話通訳/service: ترجمة بلغة الإشارة, الترجمة بلغة الإشارة
    手話通訳サービス/service: خدمة الترجمة بلغة الإشارة, خدمات الترجمة بلغة الإشارة
    手話アプリ/item: تطبيقا للغة الإشارة, تطبيق للغة الإشارة
    手話学習アプリ/item: تطبيقا لتعليم لغة الإشارة, تطبيق لتعليم لغة الإشارة
    手話辞書/item: قاموسا للغة الإشارة, قاموس لغة الإشارة
    手話による映像ガイド/item: دليلا مرئيا بلغة الإشارة, دليل مرئي بلغة الإشارة
  `),
  verbs: table(`
    train/now: تدرب, يدرب
    train/past: دربت
    train/plan: ستدرب, سيدرب
    provide/now: تقدم, يقدم, توفر, يوفر, تتيح, يتيح
    provide/past: قدمت, وفرت
    provide/plan: ستقدم, سيقدم, ستوفر, سيوفر
    launch/now: تطلق, يطلق
    launch/past: أطلقت, أطلق
    launch/plan: ستطلق, سيطلق
    hold/now: تنظم, ينظم
    hold/past: نظمت
    hold/plan: ستنظم, سينظم
    learn/now: يتعلمون, يتعلم, تتعلم
  `),
  // Verbal nouns: "Training of teachers in sign language".
  impersonal: table(`
    train/now: تدريب
    launch/now: إطلاق
    hold/now: تنظيم
  `),
  audiences: table(`
    ろう者: للصم
    難聴者: لضعاف السمع
    ろう者・難聴者: للصم وضعاف السمع, لضعاف السمع والصم
    聴覚障害のある人: لذوي الإعاقة السمعية, للأشخاص ذوي الإعاقة السمعية
    ろうの生徒・学生: للطلاب الصم
    ろう児: للأطفال الصم
    教員: للمعلمين
    生徒・学生: للطلاب
    職員: للموظفين, لموظفيها
    警察官: لضباط الشرطة
    保護者: لأولياء الأمور
  `),
  where: table(`
    学校: في المدارس, بالمدارس
    大学: في الجامعات, بالجامعات
    空港: في المطارات, بالمطارات
    モスク: في المساجد, بالمساجد
    ミュージアム: في المتاحف, بالمتاحف
  `),
  contact: table(`
    との意思疎通の強化: لتعزيز التواصل مع
    との意思疎通の改善: لتحسين التواصل مع
    との意思疎通の円滑化: لتسهيل التواصل مع, لتيسير التواصل مع
    との意思疎通: للتواصل مع
    の支援: لدعم
  `),
  purposes: table('インクルージョンの推進: لتعزيز الدمج, لدعم الدمج'),
};

const ko = {
  normalize: unspaced, spaced: false,
  sign: table(`
    手話: 수어, 수화
    韓国手話: 한국수어
  `),
  names: table(`
    ソウル市: 서울시, 서울특별시
    釜山市: 부산시
    大邱市: 대구시
    仁川市: 인천시
    大田市: 대전시
    蔚山市: 울산시
    世宗市: 세종시
    水原市: 수원시
    華城市: 화성시, 화성특례시
    京畿道: 경기도
    済州道: 제주도
    政府: 정부
    教育省: 교육부
    文化体育観光省: 문체부, 문화체육관광부
    教育庁: 교육청
    ソウル市教育庁: 서울시교육청, 서울교육청
    警察: 경찰
    警察庁: 경찰청
    消防庁: 소방청
    図書館: 도서관
    博物館: 박물관
    国立中央博物館: 국립중앙박물관
    美術館: 미술관
    国立現代美術館: 국립현대미술관
    大学: 대학, 대학교
    ろう者協会: 농아인협회
    韓国ろう者協会: 한국농아인협회
    手話通訳センター: 수어통역센터
    ソウル交通公社: 서울교통공사
    釜山交通公社: 부산교통공사
    大邱交通公社: 대구교통공사
    韓国鉄道公社: 한국철도공사, 코레일
    仁川空港: 인천공항
  `),
  particles: [[',', '-'], ...list('가, 이, 은, 는')],
  channels: table(`
    手話で: 수어로
    字幕で: 자막으로
    手話と字幕で: 수어·자막으로, 수어와 자막으로
    AIによる手話と字幕で: AI 수어·자막으로
  `),
  activities: table(`
    災害時の避難: 재난 대피
    緊急避難: 긴급 대피
    意思疎通: 의사소통
  `),
  objectMarks: list('을, 를'),
  groups: table(`
    ろう者: 농인, 농아인
    難聴者: 난청인
    聴覚障害のある人: 청각장애인
    聴覚・言語障害のある人: 청각·언어장애인, 청각언어장애인
    聴覚障害のある生徒・学生: 청각장애학생
    生徒・学生: 학생
    子ども: 어린이
    教員: 교사, 교원
    職員: 직원
    役職員: 임직원
    公務員: 공무원
    警察官: 경찰관
    消防士: 소방관
    市民: 시민
    住民: 주민
    来館者: 관람객
  `),
  for: list('을위한, 를위한, 위한, 대상, 대상으로, 을대상으로, 를대상으로, 에게'),
  before: table(`
    無料の: 무료
    オンライン: 온라인
  `),
  compounds: table(`
    教育/class: 교육
    教室/class: 교실
    講座/class: 강좌, 강습
    ワークショップ/class: 워크숍
    通訳/service: 통역
    通訳サービス/service: 통역 서비스
    解説/service: 해설
    展示解説/service: 전시 해설
    通訳士/person: 통역사
    動画/item: 영상, 동영상
    案内動画/item: 안내 영상
    アプリ/item: 앱
    辞書/item: 사전
  `),
  objects: table(`
    字幕/caption: 자막
    リアルタイム字幕/caption: 실시간 자막
    字幕サービス/service: 자막 서비스
  `),
  verbs: [...table(`
    provide: 제공
    conduct: 실시
    operate: 운영
    open: 개설
    introduce: 도입
    expand: 확대
    add: 추가
    hold: 개최
    launch: 출시
    publish: 공개
    distribute: 배포
    develop: 개발
    support: 지원
    deploy: 배치
  `).flatMap(([noun, verb]) => [['', 'now'], ['한다', 'now'], ['했다', 'past'], ['예정', 'plan'], ['하기로', 'plan'], ['계획', 'intend']]
    .map(([end, status]) => [noun + end, `${verb}/${status}`])), ...table(`
    learn/now: 배운다, 배워
    learn/past: 배웠다
  `)],
  where: table(`
    学校: 학교에, 학교에서
    空港: 공항에, 공항에서
    投票所: 투표소에, 투표소에서
    官公庁: 관공서에, 관공서에서
    地下鉄駅: 지하철역에, 지하철역에서
    図書館: 도서관에서
    博物館: 박물관에서
  `),
};

const zh = {
  normalize: unspaced, spaced: false,
  sign: table(`
    手話: 手語, 手语
    台湾手話: 台灣手語, 臺灣手語
    香港手話: 香港手語, 香港手语
  `),
  places: table(`
    台湾: 台灣, 臺灣, 台湾
    香港: 香港
    マカオ: 澳門, 澳门
    シンガポール: 新加坡
    マレーシア: 馬來西亞, 马来西亚
    北京: 北京
    上海: 上海
    広州: 廣州, 广州
    深圳: 深圳
  `),
  bodies: table(`
    政府: 政府
    市当局: 市政府
    教育省: 教育部
    教育局: 教育局
    文化省: 文化部
    立法院: 立法院
    警察: 警方, 警察局
    図書館: 圖書館, 图书馆
    博物館: 博物館, 博物馆
    美術館: 美術館, 美术馆
    大学: 大學, 大学
    学校: 學校, 学校
    空港: 機場, 机场
    劇場: 劇場, 剧场, 劇院, 剧院
    ろう者協会: 聾人協會, 聋人协会
  `),
  groups: table(`
    ろう者: 聾人, 聋人
    聴覚障害のある人: 聽障者, 听障者, 聽障人士, 听障人士
    聴覚障害のある生徒・学生: 聽障學生, 听障学生
    生徒・学生: 學生, 学生
    教員: 教師, 教师, 老師, 老师
    職員: 員工, 员工
    警察官: 警察, 警員, 警员
    公務員: 公務員, 公务员
    ボランティア: 志工, 志願者, 志愿者
    市民: 市民
  `),
  for: list('為, 为, 向'),
  modals: table(`
    plan: 將, 将, 將會, 将会
    intend: 計劃, 計畫, 计划
  `),
  before: table(`
    無料の: 免費, 免费
    オンライン: 線上, 线上, 在线
    初の: 首個, 首个
  `),
  compounds: table(`
    講座/class: 課程, 课程
    教育/class: 教學, 教学
    ワークショップ/class: 工作坊
    通訳/service: 傳譯, 传译, 翻譯, 翻译
    通訳サービス/service: 翻譯服務, 翻译服务, 傳譯服務, 传译服务
    サービス/service: 服務, 服务
    通訳者/person: 翻譯員, 翻译员, 傳譯員, 传译员
    ガイドツアー/event: 導覽, 导览
    辞書/item: 辭典, 词典, 字典
    動画/item: 影片, 视频
    アプリ/item: app, 應用程式, 应用程序
  `),
  objects: table(`
    字幕/caption: 字幕
    リアルタイム字幕/caption: 即時字幕, 实时字幕
  `),
  infinitives: table(`
    launch: 推出
    provide: 提供
    open: 開設, 开设
    hold: 舉辦, 举办
    add: 新增
    introduce: 引進, 引进, 導入, 导入
    expand: 擴大, 扩大
    develop: 開發, 开发, 研發, 研发
    publish: 發布, 发布
  `),
  learning: list('學, 学, 學習, 学习'),
  where: table(`
    学校: 在學校, 在学校
    空港: 在機場, 在机场
    図書館: 在圖書館, 在图书馆
    投票所: 在投票所
  `),
};

// Every candidate language of a script is tried. Two different readings hold the item.
export const LANGUAGES = { latin: [en, es, pt, fr, it, de], ar: [ar], ko: [ko], zh: [zh] };
