import {confirmedFacts} from './world-confirmed-facts.mjs';
import {createHash} from 'node:crypto';

// Reviewed records, not publisher permissions. See dev-docs/world-review-37.md.
// Fingerprints bind the unmodified headline, full article URL and timestamp.
// Neither the URL nor any captured text is copied to the translation payload.
const notices = [
  // 3 · 2026-12-22
  ["https://deafaction.org/", "official-feed", "一般",
    "555c8b006a568f3bd41fc1aba8ec3ce35bea704d187f76717ce9d5fcb43842be",
    "subject = British Sign Language and Deaf visibility. perspective = Scotland as a pioneer over two centuries"],
  // 19 · 2026-12-24
  ["https://www.nn.de", "regional-fresh", "アクセシビリティ・情報保障",
    "258b79c0010177a922b3928c36cdf30866f9de9d1a6c7f8d8961dfed969c0c71",
    "school = Martini School in Freystadt. subject = introduction to sign language and Deaf culture"],
  // 48 · 2026-12-21
  ["https://jornalatual.com.br", "regional-fresh", "アクセシビリティ・情報保障",
    "61351d2f5e79c9d2cdfd6a81aab26cd37b1b1b486046d2fbc7f1fc6e09a94f86",
    "place = Mangaratiba. action = certification of education staff in Brazilian Sign Language"],
  // 52 · 2026-12-06
  ["https://www.geo.fr", "regional-fresh", "一般",
    "4ce60b7a212a848af29fe321feaaddbeb6b8b73a86c52331975cd2a997eda2f8",
    "place = Nigeria. community initiative = preserving sign languages passed down across generations"],
  // 77 · 2026-12-03
  ["https://www.telecolore.it", "regional-fresh", "アクセシビリティ・情報保障",
    "c7756ab84d440694915091cde23092538d7501e0abd5a743adde2c1a1ee18b69",
    "actors = Italian national deaf association and Autostrade per l’Italia. action = start sign language trial at the Salerno toll station"],
  // 80 · 2026-12-03
  ["https://www.affaritaliani.it", "regional-fresh", "アクセシビリティ・情報保障",
    "2c87721664cda027b0b09ba9d7d536fbf73591af2f4c9328cb8547a414bff6c5",
    "actors = Autostrade per l’Italia and Italian national deaf association. action = start sign language trial at toll stations"],
  // 107 · 2026-12-18
  ["https://www.enetnews.co.kr", "regional-fresh", "教育",
    "78b91a03306a9532f78b98b4926f4cc0d75d905768fe3d881a895a452b4a79dc",
    "actors = 모두의교육그룹 and 아쿠아브릿지. action = partnership to support employment of deaf people"],
  // 120 · 2026-12-17
  ["https://www.ntn24.com", "regional-fresh", "アクセシビリティ・情報保障",
    "00df2416afc0aca673022b17d971b68ee9fc6b6dcce482d66425d88f4b3821bd",
    "programme = new Harry Potter series. plan = versions in sign languages"],
  // 157 · 2026-12-14
  ["https://www.shorouknews.com", "regional-fresh", "アクセシビリティ・情報保障",
    "9e36f6edabb664090a2f8bef98208672c82bf878a154f97014144431872b14b9",
    "institution = Al Azhar. action = start of second phase of sign language training for preachers"],
  // 170 · 2026-12-13
  ["https://www.citizen.co.za", "regional-fresh", "アクセシビリティ・情報保障",
    "2e7145ae22bad15cbccaeceab728f8b99feb2664441523e695ae40639bf417f3",
    "reported issue = shortage of sign language interpreters creates barriers for the deaf community"],
  // 232 · 2026-12-08
  ["https://www.almasryalyoum.com", "regional-fresh", "一般",
    "aac71ef45b26e1302cb1ad88e2ba5e4c40bb885bd8e85a45b3913645dd9958c0",
    "question = how the official sign language dictionary helps deaf and hard of hearing people access everyday services"],
  // 247 · 2026-12-06 · Youm7 7638086
  ["https://www.youm7.com", "regional-fresh", "アクセシビリティ・情報保障",
    "2018afed1c1abddf521d79de3f5192ba24912aee58a89055bba00c1f2b55a5c3",
    "event = Episcopal church Christmas mass on December 25. service = sign language"],
  // 251 · 2026-12-06
  ["https://www.urdupoint.com", "regional-fresh", "教育",
    "6581645dffc16b9f781a4b21a7ac24326b0285b82281a61e3ece81d0c22f4ab7",
    "event = school for deaf and hard of hearing students marks Disability Day. place = Rawalpindi"],
  // 254 · 2026-12-05 · Youm7 7643379
  ["https://www.youm7.com", "regional-fresh", "一般",
    "1168a45f2ef1598505ee27c65be872ccc64f3a5b233747edf387b0f97889a955",
    "place = Suez. activity = photography workshops for deaf and hard of hearing students"],
  // 255 · 2026-12-05
  ["https://www.gmilbo.co.kr", "regional-fresh", "一般",
    "9eaa2040fe643f50f4fd4d57e846795632ba78afef6ec45cdcc5d9c2538ffbd2",
    "actors = Gwangmyeong fire station and deaf association. aim = improve fire safety for deaf people"],
  // 259 · 2026-12-04
  ["https://primeirapagina.com.br", "regional-fresh", "アクセシビリティ・情報保障",
    "1d827917eb9830994a1ceb141565b7c9201846c2d51d422cd01338fcbaf5bce5",
    "place = municipality in Mato Grosso. action = establishes Brazilian Sign Language centre for access to public services"],
  // 261 · 2026-12-04
  ["https://www.tl7.fr", "regional-fresh", "アクセシビリティ・情報保障",
    "f7b189c8fbfb7bd1affe784d8a8b057de4e2b8ef11172322ebebd3e7459723e6",
    "actor = 2 Fleuves. action = improving access to customer service for deaf tenants"],
  // 265 · 2026-12-04
  ["https://www.tl7.fr", "regional-fresh", "アクセシビリティ・情報保障",
    "47b9d896ad64bb501cbbe77927377787af2a2faed29dee4eca683aca47b8f581",
    "actor = 2 Fleuves. action = improving access to customer service for deaf and hard of hearing tenants"],
  // 266 · 2026-12-04
  ["https://www.dikgazete.com", "regional-fresh", "アクセシビリティ・情報保障",
    "6ccd16e8317363d96b95b2549e1632e4bd4bcfd5d86b45d56ccf24bf3eff3b2e",
    "place = Sinop. activity = 18 AFAD volunteers learning sign language to communicate with deaf people"],
  // 267 · 2026-12-04
  ["https://www.haberler.com", "regional-fresh", "アクセシビリティ・情報保障",
    "1913a56fc1aedcaee85f4fe57316c948e1d36ea20086ae1dc6dd165bd2190682",
    "place = Sinop. activity = 18 AFAD volunteers learning sign language to communicate with deaf people"],
  // 281 · 2026-12-03
  ["https://www.hospitalityandcateringnews.com", "regional-fresh", "アクセシビリティ・情報保障",
    "3879a1e4ee5ea87380f6760865da35d7cf29c4a300f095fd72a2d2f088bd2716",
    "actor = Compass. action = introduces British Sign Language training. purpose = inclusion of deaf people"],
  // 289 · 2026-12-03 · Youm7 7641924
  ["https://www.youm7.com", "regional-fresh", "一般",
    "68d4e5bbb2b6bb2b92a28e68cde3930831e6c0271a6ed18489ef7402c8ef9dcf",
    "actor = national training academy. action = launches employment support programme for deaf and hard of hearing youth"],
  // 306 · 2026-12-01
  ["https://www.doncasterfreepress.co.uk", "regional-multilingual", "教育",
    "23a2142fbd55c9747337982d602207b1d5ef1b1c4c9e4281ac6d6d015a868e57",
    "place = Doncaster Sheffield Airport. role of deaf students = helping develop accessible travel plans"],
  // 319 · 2026-11-30
  ["https://www.blick-aktuell.de", "regional-fresh", "一般",
    "0f4d1138f6354234653dfa031c11d9ba6426ac8df64edd82a9bae803e769b160",
    "event = nativity presentation in sign language. place = Andernach Christmas village"],
  // 323 · 2026-11-29
  ["https://www.jpost.com", "major-media", "アクセシビリティ・情報保障",
    "d8afb427b115fafa7e594fd6d6968130d09786e8b3f2c71d700af9f09925ea3c",
    "site = Tower of David. reported distinction = first Israeli museum accredited for excellence in accessible culture"],
  // 338 · 2026-11-01
  ["https://www.modernghana.com", "regional-multilingual", "デフスポーツ",
    "6678fce603ff03c71bf16eb061d83f7757f4ac4acde01d1647ff50d8f329c70c",
    "actor = Ghana Deaf Sports Federation. request = more inclusive opportunities in sport"],
  // 352 · 2026-11-27
  ["https://www.greenreport.it", "regional-fresh", "教育",
    "3d118d21324db2b2067270bd18bdd983dd866fba54282134b5c7ca32c3e29603",
    "actor = Plures. activity = waste sorting education in sign language"],
  // 367 · 2026-11-27
  ["https://www.firenzedintorni.it", "regional-fresh", "教育",
    "5df05a282083e335c8a9e922bd0c6c1ec9ac96e43cad530190899a1237ed280f",
    "actor = Plures. activity = waste sorting education in sign language"],
  // 372 · 2026-11-26 · Youm7 7633032
  ["https://www.youm7.com", "regional-fresh", "一般",
    "aaea6d595282ac2a4aa1e66bc2b4ca69cf61b8475b4c4b3f3db37bb0174da884",
    "reported provision = 84 sign language interpreters for 587 deaf and hard of hearing students"],
  // 396 · 2026-11-22
  ["https://alhirak-alikhbari.dz", "regional-fresh", "アクセシビリティ・情報保障",
    "0247d7edb2c39913bc105feb799efd3902f15c54b20937d96e4939ebf9adf56e",
    "activity = sign language training for religious guides and leaders. aim = communication with deaf people"],
  // 429 · 2026-11-16
  ["https://realnewsmagazine.net", "regional-fresh", "教育",
    "4ef9f83cb06b245854f412518a73e529a2e094ec53181f270a7650bb08f1a5f1",
    "event = Bible quiz for deaf students. winning school = Hope Fountain School"],
  // 433 · 2026-11-15
  ["https://www.lemonde.fr", "regional-fresh", "アクセシビリティ・情報保障",
    "823260d0cdb100396b0f15d3d212162d3a4ec8193ecca05bfb109cc52eca1817",
    "subject = chansigne. cultural practice = expressing music in sign language"],
  // 522 · 2026-05-19
  ["https://www.thenationalnews.com", "major-media", "アクセシビリティ・情報保障",
    "8378bb8e203d73e090f4a22931b7c78c527b7cda2fa3d76e7e59ae97ea7523c0",
    "institution = New York University Abu Dhabi. technology = AI speech to sign language conversion"],
];

const byFingerprint = new Map(notices.map(([source,mode,topic,key,facts])=>
  [key,{source,mode,topic,facts}]));

export function reviewedNotice(item) {
  const approved=confirmedFacts(item);
  if(approved)return approved;
  const {world,original_title:title,original_summary:summary,topic}=item;
  if (!world || typeof title!=='string' || title.length>300 || title!==summary ||
      typeof world.url!=='string' || world.url.length>1600 ||
      typeof world.publishedAt!=='string' || world.publishedAt.length>32) return;
  const key=createHash('sha256').update(JSON.stringify([title,world.url,world.publishedAt])).digest('hex');
  const entry=byFingerprint.get(key);
  if (entry && entry.source===world.sourceUrl && entry.mode===world.mode && entry.topic===topic)
    return entry.facts;
}
