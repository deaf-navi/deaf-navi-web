import { SITE_URL } from '../../config/site.mjs';
import { GUIDE_TOPICS, GUIDE_TOPIC_REVIEWED } from '../guide-topics.mjs';
import { escapeHtml as e } from '../lib/text.mjs';
import { renderReaderPage } from './reader.mjs';
function renderSection(section, index) {
 const {title, example, text, items} = section;
 const id = 'guide-example-' + index;
 const sample = example ? `<p class="reader-example" id="${id}">${e(example)}</p>
   <button type="button" class="filter" data-copy-example="${id}" aria-label="文例をコピー（${e(title)}）" hidden>文例をコピー</button>
   <span class="reader-note" role="status"></span>` : '';
 const body = [
  sample,
  text ? `<p>${e(text)}</p>` : '',
  items ? `<ul>${items.map(t => `<li>${e(t)}</li>`).join('')}</ul>` : '',
 ].filter(Boolean).join('\n');
 return `<section><h2>${e(title)}</h2>\n${body}\n</section>`;
}

export function renderGuideTopics(clientAssetVersion = '20261212'){
 return GUIDE_TOPICS.map(topic=>{
  const path=`/guide/${topic.slug}/`;
  const body=`<p class="reader-note">Deaf Navi編集 · 情報源の確認：<time datetime="${GUIDE_TOPIC_REVIEWED}">${GUIDE_TOPIC_REVIEWED}</time>${topic.updated ? ` · 文例の更新：<time datetime="${topic.updated}">${topic.updated}</time>` : ''}</p>${topic.sections.map(renderSection).join('')}<section><h2>公式情報・相談先</h2><ul class="reader-resources">${topic.sources.map(s=>`<li><h3><a href="${e(s.url)}" target="_blank" rel="noopener noreferrer">${e(s.name)}（新しいタブ）</a></h3><p>${e(s.summary)}</p></li>`).join('')}</ul></section><section><h2>あわせて確認する</h2><nav class="reader-links" aria-label="関連ガイド">${GUIDE_TOPICS.filter(t=>t!==topic).map(t=>`<a href="/guide/${t.slug}/">${e(t.label)}</a>`).join('')}<a href="/news/support/">制度・支援</a><a href="/news/accessibility/">字幕・手話通訳</a><a href="/events.html">国内の手話イベント</a><a href="/guide.html">すべてのガイド</a></nav></section>`;
  return {file:`guide/${topic.slug}/index.html`,html:renderReaderPage({path,title:topic.title,description:topic.description,body,scripts:`<script src="/guide.js?v=${e(clientAssetVersion)}" defer></script>`,schemas:[{'@context':'https://schema.org','@type':'Article',headline:topic.title,description:topic.description,url:new URL(path,SITE_URL).href,dateModified:topic.updated ?? GUIDE_TOPIC_REVIEWED,author:{'@type':'Organization',name:'Deaf Navi',url:SITE_URL+'about.html'},citation:topic.sources.map(s=>s.url)}]})};
 });
}
