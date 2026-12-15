import { SITE_URL } from '../../config/site.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { renderHead, renderGlobalHeader, renderSkipLink, renderFooter, jsonLdScript } from './partials.mjs';
const nav={newsHref:'/',worldHref:'/deaf-navi-world-jp.html',eventsHref:'/events.html',connectHref:'/connect/sign-cafe/',guideHref:'/guide.html',toolHref:'/otomado/',aboutHref:'/about.html'};
export function renderReaderPage({path,title,searchTitle=title,description,lead,current='guide',section='暮らしのガイド',sectionPath='/guide.html',body,schemas=[],robots='index,follow,max-image-preview:large',scripts=''}) {
 const url=new URL(path,SITE_URL).href;
 const parents=sectionPath==='/' ? [[section,'/']] : [['ホーム','/'],[section,sectionPath]];
 const crumbs={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[...parents,[title,path]].map(([name,p],i)=>({'@type':'ListItem',position:i+1,name,item:new URL(p,SITE_URL).href}))};
 const leadHtml=lead
   ? lead.map(paragraph=>`<p class="reader-lead">${paragraph.split('\n').map(e).join('<br>')}</p>`).join('')
   : `<p class="reader-lead">${e(description)}</p>`;
 return `<!doctype html><html lang="ja"><head>${renderHead({title:searchTitle+' | Deaf Navi',description,canonical:url,basePath:'/',robots,jsonLd:jsonLdScript([crumbs,...schemas])})}<link rel="stylesheet" href="/reader.css?v=${path==='/guide/guesthouses/'?'20261026details':path==='/guide/hearing-disaster/'?'20261026disaster':current==='news'?'20261019reading':'20261019search'}">${current==='events'?'<link rel="stylesheet" href="/events.css?v=20261216calendar">':''}</head><body class="reader-page ${current==='events'?'events-page':''}">${renderSkipLink()}${renderGlobalHeader({current,homeHref:'/',nav})}<main id="main" class="container reader"><nav class="site-breadcrumb" aria-label="パンくず">${parents.map(([name,p])=>`<a href="${e(p)}">${e(name)}</a>`).join(' / ')}</nav><h1>${e(title)}</h1>${leadHtml}${body}</main>${renderFooter({year:new Date().getFullYear(),links:[{href:sectionPath,label:section+'へ戻る'},{href:'/about.html',label:'掲載方針・運営者'}]})}<script src="/ui-controls.js" defer></script>${scripts}</body></html>`;
}
