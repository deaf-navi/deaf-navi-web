// Complete public announcements. Each language has its own word order,
// inflection and closed vocabulary. Never pass captures or unknown words on.
// Status remains attached to the action even when an announcement is short.
const languages = [
  {
    actors: {'City council':'city council','Public library':'public library','National museum':'national museum',
      'University':'university','Government':'government','Public broadcaster':'public broadcaster'},
    actions: {'opens registration for':'opens registration for','plans to launch':'plans to launch',
      'starts offering':'starts offering','will offer':'will offer','expands':'expands','pilots':'pilots'},
    objects: {'sign language workshops':'sign language workshops','sign language training':'sign language training',
      'captioned tours':'captioned tours','sign language classes':'sign language classes'},
    audiences: {'for teachers':'teachers','for deaf visitors':'deaf visitors','for staff':'staff','for students':'students'},
  },
  {
    actors: {'Prefeitura':'municipal government','Secretaria Municipal de Educação':'municipal education department',
      'Universidade':'university','Museu':'museum','Biblioteca municipal':'municipal library'},
    actions: {'abre inscrições para':'opens registration for','inicia':'starts','anuncia':'announces',
      'oferece':'offers','conclui':'completes','vai oferecer':'will offer'},
    objects: {'curso de Libras':'Brazilian Sign Language course','curso gratuito de Libras':'free Brazilian Sign Language course',
      'oficina de Libras':'Brazilian Sign Language workshop','formação em Libras':'Brazilian Sign Language training'},
    audiences: {'para servidores':'public employees','para professores':'teachers','para profissionais da educação':'education staff'},
  },
  {
    actors: {'El Ayuntamiento':'city council','El museo':'museum','La universidad':'university',
      'La biblioteca municipal':'municipal library','El Gobierno':'government'},
    actions: {'abre inscripciones para':'opens registration for','anuncia':'announces','inicia':'starts',
      'ofrecerá':'will offer','ofrece':'offers'},
    objects: {'un curso de lengua de señas':'sign language course','talleres de lengua de señas':'sign language workshops',
      'un curso de lengua de signos':'sign language course','visitas en lengua de signos':'sign language tours'},
    audiences: {'para docentes':'teachers','para estudiantes':'students','para funcionarios':'public employees'},
  },
  {
    actors: {'La mairie':'municipal government','Le musée':'museum','La bibliothèque':'library','La ville':'city'},
    actions: {'lance':'launches','annonce':'announces','proposera':'will offer','propose':'offers'},
    objects: {'des visites en langue des signes':'sign language tours','des ateliers de langue des signes':'sign language workshops',
      'des visites en LSF':'French Sign Language tours','une formation en langue des signes':'sign language training'},
    audiences: {'pour les enseignants':'teachers','pour le personnel':'staff','pour les élèves':'students'},
  },
  {
    actors: {'Il Comune':'municipality','Il museo':'museum','La biblioteca':'library','La scuola':'school'},
    actions: {'avvia':'starts','annuncia':'announces','offrirà':'will offer','offre':'offers'},
    objects: {'un corso di LIS':'Italian Sign Language course','visite in LIS':'Italian Sign Language tours',
      'un corso di lingua dei segni':'sign language course','visite in lingua dei segni':'sign language tours'},
    audiences: {'per docenti':'teachers','per il personale':'staff','per studenti':'students'},
  },
  {
    actors: {'Die Stadt':'city','Das Museum':'museum','Die Stadtbibliothek':'municipal library','Die Universität':'university'},
    actions: {'plant':'plans','startet':'starts','organisiert':'organises'},
    objects: {'Gebärdensprachkurse':'sign language courses','Führungen in Gebärdensprache':'sign language tours',
      'einen Gebärdensprachkurs':'sign language course'},
    audiences: {'für Lehrkräfte':'teachers','für Mitarbeitende':'staff','für Kinder':'children'},
  },
  {
    actors: {'وزارة التعليم':'ministry of education','الجامعة':'university','البلدية':'municipality','المكتبة':'library'},
    actions: {'تطلق':'launches','تعلن عن':'announces','تنظم':'organises','تخطط لإطلاق':'plans to launch'},
    objects: {'دورة في لغة الإشارة':'sign language course','ورشة لتعليم لغة الإشارة':'sign language workshop',
      'برنامج تعليم لغة الإشارة':'sign language education programme'},
    audiences: {'للمعلمين':'teachers','للموظفين':'staff','للطلاب':'students'},
  },
  {
    order:['actors','audiences','objects','actions'],
    actors: {'서울시':'Seoul city','부산시':'Busan city','대구시':'Daegu city','교육부':'ministry of education',
      '시립도서관':'municipal library','국립중앙박물관':'National Museum of Korea'},
    audiences: {'직원 대상':'staff','공무원 대상':'public employees','교사 대상':'teachers','청각장애인 위한':'deaf people'},
    objects: {'수어교육':'sign language training','수어 교육':'sign language training','수어통역 서비스':'sign language interpreting service',
      '수어 해설':'sign language commentary','수어교실':'sign language class','실시간 자막 서비스':'live captioning service'},
    actions: {'도입':'introduces','확대':'expands','시범 운영':'pilots','도입 예정':'plans to introduce','시작':'starts','운영':'operates'},
    separator:', ',
  },
  {
    order:['actors','audiences','objects','actions'],
    actors: {'Belediye':'municipality','Üniversite':'university','Müze':'museum'},
    audiences: {'personel için':'staff','öğretmenler için':'teachers','öğrenciler için':'students'},
    objects: {'işaret dili kursu':'sign language course','Türk işaret dili eğitimi':'Turkish Sign Language training'},
    actions: {'başlattı':'started','başlatacak':'will start','düzenledi':'organised'},
  },
  {
    join:'',
    actors: {'市立圖書館':'municipal library','博物館':'museum','教育部':'ministry of education',
      '市政府':'municipal government','市立图书馆':'municipal library','博物馆':'museum'},
    actions: {'開辦':'starts','將開辦':'will start','推出':'launches','將推出':'will launch','试行':'pilots','将推出':'will launch'},
    objects: {'手語課程':'sign language course','手語導覽':'sign language tours','手語翻譯服務':'sign language interpreting service',
      '手语课程':'sign language course','手语导览':'sign language tours','手语翻译服务':'sign language interpreting service'},
  },
];

// Consume one complete component at a time. No partial word stripping,
// punctuation deletion, byline removal or fallback to bag-of-words parsing.
export function languageNotice(text) {
  for (const lang of languages) {
    const order=lang.order??['actors','actions','objects','audiences'];
    const fields={};
    let rest=text;
    for (const field of order) {
      const dictionary=lang[field];
      const join=lang.join??' ';
      const key=dictionary && Object.keys(dictionary).filter(word=>
        rest===word || rest.startsWith(word+join) ||
        (field==='actors' && lang.separator && rest.startsWith(word+lang.separator)))
        .sort((a,b)=>b.length-a.length)[0];
      if (!key) {
        if (field==='audiences') continue;
        break;
      }
      fields[field]=dictionary[key];
      const separator=field==='actors' && lang.separator && rest.startsWith(key+lang.separator)?lang.separator:join;
      rest=rest.slice(key.length+separator.length);
    }
    if (!rest && fields.actors && fields.actions && fields.objects)
      return 'actor = '+fields.actors+'. action = '+fields.actions+'. service = '+fields.objects+
        (fields.audiences?'. audience = '+fields.audiences:'');
  }
}
