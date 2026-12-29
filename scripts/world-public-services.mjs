// Only reviewed source, route, topic and public service combinations.
// Each grammar consumes the complete headline and returns dictionary values.
const access='アクセシビリティ・情報保障';
const services=new Map([
  ['pocosdecaldas.mg.gov.br',['Poços de Caldas','course']],
  ['prefeituradebelfordroxo.rj.gov.br',['Belford Roxo','course']],
  ['lucasdorioverde.mt.gov.br',['Lucas do Rio Verde','course']],
  ['www.pmpf.rs.gov.br',['Passo Fundo','service']],
  ['www.autostrade.it',['Autostrade per l’Italia','toll']],
  ['www.ufficiostampa.provincia.tn.it',['Trento province','desk']],
]);
export const servicePublisher = host => services.has(host) || services.has('www.'+host);
export function permittedService(world,topic) {
  const host=new URL(world.sourceUrl).hostname;
  const scope=services.get(host)?.[1];
  return !!scope && world.mode==='regional-fresh' &&
    [access,...(scope==='course'?['教育']:[])].includes(topic) &&
    [ 'https://'+host, 'https://'+host+'/' ].includes(world.sourceUrl);
}

function municipalCourse(text,city) {
  const course='Brazilian Sign Language course';
  const actor='place = '+city+'. ';
  const graduates=/^Curso de Libras forma ([1-9]\d{1,2}) profissionais da Rede Municipal de (?:Ensino|Educação)$/u.exec(text);
  if (graduates) return actor+'action = '+Number(graduates[1])+' municipal education staff completed a '+course;
  if (/^Profissionais da Rede Municipal de (?:Ensino|Educação) concluem curso de Libras(?: com apresentação musical)?$/u.test(text))
    return actor+'action = municipal education staff completed a '+course+
      (text.endsWith('musical')?'. event = musical performance':'');
  if (city==='Belford Roxo') text=text.replace(/ – Prefeitura de Belford Roxo$/u,'');
  const ceremony=/^Secretaria Municipal de Educação realiza cerimônia de formatura de ([1-9]\d{1,2}) alunos do curso (?:da Língua Brasileira de Sinais \(LIBRAS\)|de Libras)$/u.exec(text);
  if (ceremony) return actor+'actor = municipal education department. event = '+course+
    ' graduation ceremony. students = '+Number(ceremony[1]);
}

export function serviceFacts(world,text) {
  const [actor,scope]=services.get(new URL(world.sourceUrl).hostname);
  if (scope==='course') return municipalCourse(text,actor);
  if (scope==='service' && /^Prefeitura lança programa para ampliar acessibilidade de [Ll]ibras nos serviços municipais$/u.test(text))
    return 'actor = '+actor+'. action = launches programme. aim = expand Brazilian Sign Language access in municipal services';
  if (scope==='toll' && /^ENTE NAZIONALE SORDI E AUTOSTRADE PER L[’']ITALIA: AL VIA LA SPERIMENTAZIONE CON LINGUA DEI SEGNI NEI PRIMI CASELLI$/u.test(text))
    return 'actors = Italian national deaf association and '+actor+'. action = begin sign language trial at initial toll booths';
  if (scope==='desk' && /^Si rafforza lo Sportello Sordità: servizio affidato all[’']Ens fino al 2029$/u.test(text))
    return 'place = '+actor+'. action = deaf support desk service entrusted to ENS through 2029';
}

// English announcements in registered associations' own RSS. Preserve
// proposal vs scheduled start vs actual launch and the target audience.
const actors=new Map([
  ['British Deaf Association','British Deaf Association'],['BDA','British Deaf Association'],
  ['National Association of the Deaf','National Association of the Deaf'],
  ['Deaf Action','Deaf Action'],['RNID','RNID'],['Deaf Aotearoa','Deaf Aotearoa'],
  ['Deafblind UK','Deafblind UK'],['Deafblind International','Deafblind International'],
]);
const actions=new Map([
  ['plans to launch','plans to launch'],['calls for','calls for'],['will launch','will launch'],
  ['launches','launches'],['opens registration for','opens registration for'],
  ['announces','announces'],['offers','offers'],['expands','expands'],
]);
const programmes=new Map([
  ['sign language training','sign language training'],['sign language workshops','sign language workshops'],
  ['sign language interpreting services','sign language interpreting services'],
  ['captioned tours','captioned tours'],['live captioning services','live captioning services'],
  ['deaf awareness training','deaf awareness training'],['sign language classes','sign language classes'],
]);
const audiences=new Map([
  ['',''],['for teachers','teachers'],['for schools','schools'],['for public sector staff','public sector staff'],
  ['for museum staff','museum staff'],['for deaf visitors','deaf visitors'],['for deaf students','deaf students'],
]);
function take(line,values) {
  for (const [word,value] of values)
    if (line===word || line.startsWith(word+' ')) return [value,line.slice(word.length+1)];
  return [null,''];
}
export function associationFacts(text) {
  const [actor,verb]=take(text,actors);
  const [action,subject]=take(verb,actions);
  const [programme,scope]=take(subject,programmes);
  if (!actor || !action || !programme || !audiences.has(scope)) return;
  if (action==='opens registration for' && /services$/.test(programme)) return;
  return 'actor = '+actor+'. action = '+action+' '+programme+(scope?'. audience = '+audiences.get(scope):'');
}
