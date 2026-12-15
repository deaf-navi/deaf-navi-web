(() => {
  // Only explicit editorial associations. Never infer relationships from keywords.
  const path=location.pathname.replace(/index\.html$/,'');if(path.startsWith('/admin')||path.startsWith('/stories'))return;
  const main=document.querySelector('main');if(!main)return;
  const englishCafe = document.documentElement.lang === 'en' && !!document.querySelector('.cf-language');
  const guides = {
    '/stories/sign-cafe-types-revision/': [
      'Choosing a café or a signing meetup',
      'Compare regular cafés and scheduled meetups, check fees and reservations, and find out whether you can sign or use written notes.'
    ],
    '/stories/sign-cafe-guide/': [
      'Your first visit to a sign café',
      'Learn what to check before going, how to ask about signing or writing, and how to explain your preferences when you arrive.'
    ]
  };
  const css=document.createElement('link');css.rel='stylesheet';css.href='/stories.css?v=20261019c';document.head.append(css);
  const footer=document.querySelector('body > footer');
  const hasStories=footer&&[...footer.querySelectorAll('a[href]')].some(a=>{try{const u=new URL(a.href,location.href);return u.origin===location.origin&&u.pathname.replace(/index\.html$/,'')==='/stories/';}catch{return false;}});
  if(footer&&!hasStories){const p=document.createElement('p'),a=document.createElement('a');a.href='/stories/';a.textContent=englishCafe?'Stories':'読みもの';p.append(a);(footer.querySelector('.container')||footer).append(p);}
  fetch('/stories/feed.json?page='+encodeURIComponent(path),{credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
    if(!Array.isArray(data.articles)||!data.articles.length)return;
    const section=document.createElement('section');
    section.className='stories-related';
    const h=document.createElement('h2');
    h.textContent=englishCafe?'Related guides in Japanese':path==='/'?'おすすめの読みもの':'関連する読みもの';
    const list=document.createElement('ul');
    for(const item of data.articles.slice(0,3)){
      if(!/^\/stories\/[a-z0-9-]+\/$/.test(item.url))continue;
      // Translate only the selected links, leaving editorial selection and article pages intact.
      const copy=englishCafe?guides[item.url]:[item.title,item.summary];
      if(!copy)continue;
      const li=document.createElement('li'),a=document.createElement('a'),p=document.createElement('p');
      a.href=item.url+(new URLSearchParams(location.search).get('dn_client')==='codex'?'?dn_client=codex':'');
      if(englishCafe)a.hreflang='ja';
      a.textContent=copy[0];
      p.textContent=copy[1];
      li.append(a,p);
      list.append(li);
    }
    if(list.childElementCount){section.append(h,list);main.append(section);}
  }).catch(()=>{});
})();
