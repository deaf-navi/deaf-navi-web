// Whole clauses only. Neither captured text nor model output goes into Japanese.
const grammars = [
  [
    {City:'市', 'City council':'市議会', 'Public library':'公共図書館', Library:'図書館', Museum:'博物館', University:'大学', 'Community center':'コミュニティセンター'},
    {
      'opens registration for beginner sign language classes':'が初心者向け手話教室の申し込み受付を開始',
      'opens registration for sign language classes':'が手話教室の申し込み受付を開始',
      'offers sign language workshops':'が手話講座を開催',
      'offers free sign language classes':'が無料の手話教室を開催',
      'launches sign language interpreting service at its front desk':'が受付窓口で手話通訳サービスを開始',
      'launches sign language interpreting service':'が手話通訳サービスを開始',
      'adds live captions to its meeting broadcasts':'が会議の中継にリアルタイム字幕を導入',
      'adds captions to its videos':'が動画に字幕を追加',
      'offers guided tours with sign language interpretation':'が手話通訳付きのガイドツアーを実施',
    }, ' ',
  ],
  [
    {'시':'市','시립박물관':'市立博物館','공공도서관':'公共図書館','시립도서관':'市立図書館','박물관':'博物館','도서관':'図書館','시의회':'市議会','서울시':'ソウル市'},
    {
      '초급 수어 교실 수강생 모집 시작':'が初級手話教室の受講生の募集を開始',
      '수어 교실 수강생 모집':'が手話教室の受講生を募集',
      '안내 창구에서 수어 통역 서비스 시작':'が案内窓口で手話通訳サービスを開始',
      '수어 통역 서비스 도입':'が手話通訳サービスを導入',
      '모든 전시 영상에 자막 제공':'がすべての展示映像で字幕を提供',
    }, ', ',
  ],
  [
    {'Prefeitura':'市','Museu municipal':'市立博物館','Biblioteca municipal':'市立図書館','Universidade':'大学'},
    {
      'abre inscrições para curso básico de língua de sinais':'が手話の初級講座の申し込み受付を開始',
      'abre inscrições para curso de Libras':'がブラジル手話講座の申し込み受付を開始',
      'abre inscrições para curso gratuito de Libras':'が無料のブラジル手話講座の申し込み受付を開始',
      'oferece visitas guiadas com intérprete de língua de sinais':'が手話通訳付きのガイドツアーを実施',
      'oferece curso gratuito de Libras':'が無料のブラジル手話講座を開講',
    }, ' ',
  ],
  [
    {'El municipio':'自治体','El centro cultural':'文化センター','La biblioteca pública':'公共図書館','El museo':'博物館','La universidad':'大学'},
    {
      'abre la inscripción para un taller inicial de lengua de señas':'が手話の入門講座の申し込み受付を開始',
      'abre inscripciones para el curso de lengua de señas':'が手話講座の申し込み受付を開始',
      'ofrece cursos gratuitos de lengua de signos':'が無料の手話講座を開講',
      'incorpora intérpretes de lengua de señas en su mostrador de atención':'が受付窓口に手話通訳者を配置',
      'añade subtítulos a sus videos informativos':'が案内動画に字幕を追加',
    }, ' ',
  ],
];
const readings = new Map();
for(const [subjects,actions,joiner] of grammars)
  for(const [actor,who] of Object.entries(subjects))
    for(const [action,what] of Object.entries(actions))
      readings.set((actor+joiner+action).toLowerCase(),who+what);
export function publicNotice(text){
  return readings.get(text.toLowerCase().replace(/\.$/u,'')) ?? null;
}
