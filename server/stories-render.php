<?php
declare(strict_types=1);
require_once __DIR__.'/ios-app-promotion.php';
// A deliberately small Markdown dialect. Raw HTML is always text, never executed.
function story_link_valid(string $url):bool {return str_starts_with($url,BASE.'/')||str_starts_with($url,'/')?story_internal($url):story_url($url);}
function story_invalid_links(string $body):array {
    preg_match_all('/(?<!!)\[([^\]\n]+)\]\(([^\s)]+)\)/u',$body,$matches,PREG_SET_ORDER);$out=[];
    foreach($matches as $m)if(!story_link_valid($m[2]))$out[]=$m[1].' ('.$m[2].')';
    return array_values(array_unique($out));
}
function story_link_warning(string $body):string {
    $links=story_invalid_links($body);return $links?'<div class="stories-notice" role="status"><strong>無効なリンク（未公開の記事など）</strong><ul>'.implode('',array_map(fn($l)=>'<li>'.e($l).'</li>',$links)).'</ul></div>':'';
}
function story_inline(string $text,int $depth=0):string {
    if($depth>3)return e($text);
    $pattern='/`([^`\n]+)`|~~([^~\n]+)~~|\[([^\]\n]+)\]\(([^\s)]+)\)|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/u';
    $out='';$pos=0;preg_match_all($pattern,$text,$matches,PREG_SET_ORDER|PREG_OFFSET_CAPTURE);
    foreach($matches as $m){$out.=e(substr($text,$pos,$m[0][1]-$pos));$pos=$m[0][1]+strlen($m[0][0]);
        if(($m[1][0]??'')!=='')$out.='<code>'.e($m[1][0]).'</code>';
        elseif(($m[2][0]??'')!=='')$out.='<del>'.story_inline($m[2][0],$depth+1).'</del>';
        elseif(($m[3][0]??'')!==''){$url=$m[4][0];$out.=story_link_valid($url)?'<a href="'.e($url).'" rel="noopener noreferrer">'.e($m[3][0]).'</a>':e($m[3][0]);}
        elseif(($m[5][0]??'')!=='')$out.='<strong>'.story_inline($m[5][0],$depth+1).'</strong>';
        else $out.='<em>'.story_inline($m[6][0],$depth+1).'</em>';
    }return $out.e(substr($text,$pos));
}
// Split only unescaped pipes. Escaped pipes stay literal inside each cell.
function story_table_cells(string $line):array {
    $line=trim($line);if(str_starts_with($line,'|'))$line=substr($line,1);
    if(str_ends_with($line,'|')&&!str_ends_with($line,'\\|'))$line=substr($line,0,-1);
    return array_map(fn($s)=>trim(str_replace('\\|','|',$s)),preg_split('/(?<!\\\\)\|/u',$line));
}
function story_table_alignment(string $line):?array {
    if(!str_contains($line,'|'))return null;
    $cells=story_table_cells($line);$align=[];
    foreach($cells as $cell){if(!preg_match('/^:?-{3,}:?$/',$cell))return null;
        $align[]=str_starts_with($cell,':')?(str_ends_with($cell,':')?'center':'left'):(str_ends_with($cell,':')?'right':'left');}
    return $align;
}
function story_markdown(string $body,bool $reserveImages=false):array {
    $lines=explode("\n",str_replace("\r",'',story_cut($body,50000)));$out='';$toc=[];$paragraph=[];$list='';$items=[];$heading=0;
    $flush=function()use(&$out,&$paragraph,&$list,&$items){if($paragraph){$text=implode("\n",array_map('trim',$paragraph));$text=preg_replace('/(?<=[\p{Han}\p{Hiragana}\p{Katakana}])\n(?=[\p{Han}\p{Hiragana}\p{Katakana}])/u','',$text);$out.='<p>'.story_inline(str_replace("\n",' ',$text)).'</p>';$paragraph=[];}if($items){$out.='<'.$list.'>'.implode('',$items).'</'.$list.'>';$list='';$items=[];}};
    for($i=0,$n=count($lines);$i<$n;$i++){
        $line=$lines[$i];
        if(preg_match('/^ {0,3}(`{3,}|~{3,})[^`]*$/',$line,$f)){
            $flush();$code=[];$marker=$f[1][0];$size=strlen($f[1]);
            while(++$i<$n){if(preg_match('/^ {0,3}'.preg_quote($marker,'/').'{'.$size.',}\s*$/',$lines[$i]))break;$code[]=$lines[$i];}
            $out.='<pre><code>'.e(implode("\n",$code)).'</code></pre>';continue;
        }
        $align=$i+1<$n?story_table_alignment($lines[$i+1]):null;
        if($align!==null&&str_contains($line,'|')&&count(story_table_cells($line))===count($align)){
            $flush();$out.='<div class="story-table-wrap" tabindex="0" role="region" aria-label="表（横にスクロールできます）"><table><thead><tr>';
            foreach(story_table_cells($line) as $c=>$cell)$out.='<th scope="col" class="story-align-'.$align[$c].'">'.story_inline($cell).'</th>';
            $out.='</tr></thead><tbody>';$i++;
            while($i+1<$n&&trim($lines[$i+1])!==''&&str_contains($lines[$i+1],'|')){
                $cells=story_table_cells($lines[++$i]);$out.='<tr>';
                foreach($align as $c=>$a)$out.='<td class="story-align-'.$a.'">'.story_inline($cells[$c]??'').'</td>';
                $out.='</tr>';
            }$out.='</tbody></table></div>';continue;
        }
        if(trim($line)===''){$flush();continue;}
        if(preg_match('/^(#{2,6})\s+(.+)$/u',$line,$m)){$flush();$id='section-'.(++$heading);$level=strlen($m[1]);if($level===2)$toc[]=['id'=>$id,'title'=>$m[2],'level'=>$level];$out.='<h'.$level.' id="'.$id.'">'.story_inline($m[2]).'</h'.$level.'>';continue;}
        if(preg_match('#^!\[([^\]]+)\]\((/stories/media/[a-f0-9]{32}\.webp)(?: "([^"\n]*)")?\)$#u',$line,$m)){
            $flush();
            // Reserve the local image's space before a reader jumps to a later chapter.
            $dimensions='';
            if($reserveImages){
                $file=stories_dir().'/media/'.basename($m[2]);
                $size=is_file($file)&&!is_link($file)?@getimagesize($file):false;
                if($size&&$size[0]>0&&$size[1]>0)$dimensions=' width="'.$size[0].'" height="'.$size[1].'"';
            }
            $out.='<figure><img src="'.e($m[2]).'" alt="'.e($m[1]).'"'.$dimensions.' loading="lazy" decoding="async">'.(!empty($m[3])?'<figcaption>'.e($m[3]).'</figcaption>':'').'</figure>';
            continue;
        }
        if(preg_match('/^(?:([-*]) |(\d+)\. )(.+)$/u',$line,$m)){$type=$m[1]?'ul':'ol';if($paragraph||($list&&$list!==$type))$flush();$list=$type;$items[]='<li>'.story_inline($m[3]).'</li>';continue;}
        if(str_starts_with($line,'> ')){$flush();$out.='<blockquote><p>'.story_inline(substr($line,2)).'</p></blockquote>';continue;}
        if(trim($line)==='---'){$flush();$out.='<hr>';continue;}
        if($list)$flush();$paragraph[]=$line;
    }$flush();return ['html'=>$out,'toc'=>$toc];
}
function story_tag_links(array $row,?int $limit=null):string {
    $tags=array_slice(json_decode($row['tags']??'[]',true)?:[],0,$limit);
    if(!$tags)return '';
    $links=array_map(fn($tag)=>'<a href="/stories/?tag='.rawurlencode($tag).'">'.e($tag).'</a>',$tags);
    return '<div class="story-tags" role="group" aria-label="タグで探す">'.implode(' ',$links).'</div>';
}
function story_cards(array $rows):string {
    $out='<div class="stories-grid">';$cats=stories_categories();
    foreach($rows as $r){
        $url='/stories/'.e($r['slug']).'/';
        $out.='<article class="story-card">';
        if($r['cover'])$out.='<a class="story-picture" href="'.$url.'" tabindex="-1" aria-hidden="true"><img src="'.story_media_url($r['cover']).'" alt="" width="640" height="400" loading="lazy"></a>';
        $out.='<p class="story-meta"><span>'.e($cats[$r['category']]??'').'</span><time datetime="'.e($r['published_at']).'">'.e(story_date($r['published_at'])).'</time></p>';
        $out.='<h3><a href="'.$url.'">'.e($r['title']).'</a></h3><p class="story-excerpt">'.e($r['summary']).'</p>'.story_tag_links($r,2).'</article>';
    }
    return $out.'</div>';
}
// Count the text readers see, using the same Markdown renderer as the article.
function story_character_count(string $body):int {
    $text=html_entity_decode(strip_tags(story_markdown($body)['html']),ENT_QUOTES|ENT_HTML5,'UTF-8');
    $text=preg_replace('/[\s\p{Z}]+/u','',$text);
    return preg_match_all('/./us',$text);
}
function stories_shell(string $title,string $body,string $path,string $summary='',array $article=[],bool $private=false):string {
    $canonical=BASE.$path;$image=BASE.(!empty($article['cover'])?story_media_url($article['cover']):'/og-image.png');
    $crumbs=[['@type'=>'ListItem','position'=>1,'name'=>'ホーム','item'=>BASE.'/'],['@type'=>'ListItem','position'=>2,'name'=>'読みもの','item'=>BASE.'/stories/']];
    if($article)$crumbs[]=['@type'=>'ListItem','position'=>3,'name'=>$title,'item'=>$canonical];
    $schema=[['@context'=>'https://schema.org','@type'=>'BreadcrumbList','itemListElement'=>$crumbs]];
    if($article)$schema[]=['@context'=>'https://schema.org','@type'=>'Article','headline'=>$title,'citation'=>array_values(array_column(json_decode($article['sources'],true)?:[],'url')),'description'=>$summary,'image'=>$image,'datePublished'=>$article['published_at'],'dateModified'=>$article['updated_at'],'mainEntityOfPage'=>$canonical,'author'=>['@type'=>'Organization','name'=>$article['author']?:'Deaf Navi編集部'],'publisher'=>['@type'=>'Organization','name'=>'Deaf Navi']];
    $ld=ios_app_banner($path, $private?'noindex,nofollow':'index,follow');if(!$private)foreach($schema as $s)$ld.='<script type="application/ld+json">'.json_encode($s,JSON_HEX_TAG|JSON_UNESCAPED_UNICODE).'</script>';
    return '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.e($title).' | Deaf Navi'.($title==='読みもの'?'':' 読みもの').'</title><meta name="description" content="'.e($summary).'"><meta name="robots" content="'.($private?'noindex,nofollow':'index,follow').'"><link rel="canonical" href="'.e($canonical).'"><meta property="og:title" content="'.e($title).'"><meta property="og:description" content="'.e($summary).'"><meta property="og:type" content="'.($article?'article':'website').'"><meta property="og:url" content="'.e($canonical).'"><meta property="og:image" content="'.e($image).'"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/favicon.ico?v=20261028logo"><link rel="stylesheet" href="/styles.css?v=20260909ui2"><link rel="stylesheet" href="/stories.css?v=20261216chapters">'.site_shell_head(true).$ld.'<script src="/access-visit.js" defer></script><script src="/access-engagement.js?v=20261025b" defer></script><script src="/stories.js?v=20261216chapters" defer></script></head><body class="stories-page"><a class="skip-link" href="#main">本文へ</a>'.site_shell_header('stories').'<main id="main" class="stories-main">'.($article?'<nav class="story-return" aria-label="パンくず"><a href="/stories/"><span aria-hidden="true">←</span> 読みもの一覧</a></nav>':'').$body.'</main><footer class="stories-footer"><a href="/stories/">読みもの</a> · <a href="/about.html">Deaf Naviについて</a><p>© '.date('Y').' TAMA.</p></footer></body></html>';
}
function stories_index():string {
    $q=input($_GET,'q',200);$cat=input($_GET,'category',64);$tag=input($_GET,'tag',100);$where=["status='published'","datetime(published_at)<=datetime(?)"];$args=[now()];
    // A phrase may span the title, body and published tags. Keep SQL metacharacters literal.
    $terms=array_unique(preg_split('/[\s\p{Z}]+/u',$q,-1,PREG_SPLIT_NO_EMPTY)?:[]);
    foreach($terms as $term){
        $where[]="(title LIKE ? ESCAPE '!' OR summary LIKE ? ESCAPE '!' OR body LIKE ? ESCAPE '!' OR EXISTS(SELECT 1 FROM json_each(tags) WHERE value LIKE ? ESCAPE '!'))";
        $pattern='%'.strtr($term,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
        array_push($args,$pattern,$pattern,$pattern,$pattern);
    }
    $filtered=!!$terms||$cat!==''||$tag!=='';
    if($cat!==''){$where[]='category=?';$args[]=$cat;}
    if($tag!==''){$where[]='EXISTS(SELECT 1 FROM json_each(tags) WHERE value=?)';$args[]=$tag;}
    $clause=implode(' AND ',$where);$total=(int)stories_query('SELECT COUNT(*) FROM stories WHERE '.$clause,$args)->fetchColumn();$pg=max(1,min((int)($_GET['page']??1),max(1,(int)ceil($total/12))));
    $cardColumns='id,slug,cover,category,published_at,title,summary,tags';
    $rows=stories_query('SELECT '.$cardColumns.' FROM stories WHERE '.$clause.' ORDER BY datetime(published_at) DESC,id LIMIT 12 OFFSET '.(($pg-1)*12),$args)->fetchAll();
    $body=<<<'HTML'
    <header class="stories-intro">
        <div><h1>読みもの</h1><p>暮らしの工夫や、ろう文化を<br>深く知るための特集と解説。</p></div>
        <svg viewBox="0 0 260 135" aria-hidden="true" width="260" height="135" fill="none" stroke="#204750" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
          <path fill="#f9dc9e" stroke="none" d="M26 113c-32-42 7-87 53-73C111-7 177 3 194 51c59-8 76 51 37 65z"/>
          <path d="M14 119h221m6 0h9" stroke="#317869"/>
          <g transform="rotate(-7 90 82)">
            <path d="M146 82H37a15 15 0 0 0 0 30h109v-6H39a9 9 0 1 1 0-18h107z" fill="#50b7a1"/>
            <path d="M144 88H39a9 9 0 1 0 0 18h105q-4-9 0-18z" fill="#fffdf2"/>
            <path d="M43 95h72m-55 5h79" stroke-width="2" stroke="#adc2b2"/>
            <path d="M36 55h93a13 13 0 0 1 0 27H36v-5h91a8 8 0 0 0 0-17H36z" fill="#ff955d"/>
            <path d="M39 60h87a8 8 0 0 1 0 17H39q4-8 0-17z" fill="#fffdf2"/>
            <path d="M58 67v25l9-6 9 6V67z" fill="#ed7052"/>
            <path d="M108 33H49a11 11 0 0 0 0 22h59z" fill="#9bcfe1"/>
            <path d="M56 34v20m8-20v20M94 34v20" stroke-width="2.4"/>
          </g>
          <path d="M213 70c38-13 29 30-4 27" stroke-width="8"/><path d="M213 70c38-13 29 30-4 27" stroke="#e9fff6" stroke-width="3"/>
          <path d="M153 64h65q-1 45-21 49h-23q-20-3-21-49z" fill="#f7fbf1"/>
          <ellipse cx="185.5" cy="64" rx="32.5" ry="6" fill="#c7874b"/>
          <path d="M166 80q18 13 39 1l-5 14q-14 8-29-1z" fill="#4ab6a5" stroke="none"/>
          <path d="M146 111q38 14 80 0z" fill="#fff"/><path d="M177 47c-19-12 11-19-2-34m16 33c-10-9 11-12 5-22" stroke="#388979"/>
          <path d="m132 12 4 11 10 4-10 4-4 11-4-11-11-4 11-4z" fill="#ffc353" stroke-width="2.4"/>
          <path d="m23 40-8-6m20-7-3-9m183 25 11-10m-4 19 12-2" stroke="#e67d42" stroke-width="4"/>
        </svg>
    </header>
    HTML;
    $body.='<form class="stories-search" role="search" aria-label="読みものを検索" method="get" action="/stories/">';
    $body.='<div class="story-query"><input type="search" aria-label="キーワード" maxlength="200" placeholder="記事名・本文・タグ" name="q" enterkeyhint="search" value="'.e($q).'">';
    $body.='<button type="submit" name="category" value="'.e($cat).'">検索</button></div>';
    if($tag!=='')$body.='<input type="hidden" name="tag" value="'.e($tag).'">';
    $publishedCategories=stories_query("SELECT DISTINCT category FROM stories WHERE status='published' AND datetime(published_at)<=datetime(?)",[now()])->fetchAll(PDO::FETCH_COLUMN);
    $body.='<div class="story-categories" role="group" aria-label="カテゴリ">';
    foreach([''=>'すべて']+stories_categories() as $id=>$label){
        if($id!==''&&!in_array($id,$publishedCategories,true))continue;
        $body.='<button type="submit" name="category" value="'.e($id).'" aria-pressed="'.($cat===$id?'true':'false').'">'.e($label).'</button>';
    }
    $body.='</div></form>';
    if($filtered){
        $body.='<div class="story-filters">'.($tag!==''?'<span>タグ　#'.e($tag).'</span>':'').'<a href="/stories/">条件を解除</a></div>';
    }
    if(!$filtered&&$pg===1&&$total>3){
        $featured=stories_query('SELECT '.$cardColumns.' FROM stories WHERE '.$clause.' AND featured=1 ORDER BY datetime(published_at) DESC,id LIMIT 3',$args)->fetchAll();
        if($featured){
            // Remove repeated cards on this page only. Page offsets stay chronological.
            $rows=array_diff_key(array_column($rows,null,'id'),array_column($featured,null,'id'));
            $body.='<section class="story-feature"><h2><svg aria-hidden="true" width="20" height="22" viewBox="0 0 20 22"><path d="M3 2h14v18l-7-5-7 5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="#ffb65e"/></svg>おすすめの読みもの</h2>'.story_cards($featured).'</section>';
        }
    }
    $heading=$filtered?'検索結果':'新着の読みもの';
    $body.='<section><div class="stories-results" id="story-results"><h2>'.$heading.'</h2><p>'.($filtered?'該当 ':'公開中 全').$total.'件</p></div>';
    if($rows)$body.=story_cards($rows);else $body.='<p class="story-empty">'.($filtered?'条件に合う記事はありません。条件を変えてお試しください。':'記事の公開を準備しています。それまで、ニュースや手話カフェの情報をご覧ください。').'</p><p><a href="/">ニュースへ</a> · <a href="/connect/sign-cafe/">手話カフェを探す</a></p>';
    $body.='</section><nav class="stories-pager" aria-label="記事一覧のページ">';foreach([$pg-1=>'前のページ',$pg+1=>'次のページ'] as $n=>$label)if($n>=1&&$n<=ceil($total/12))$body.='<a href="/stories/?'.e(http_build_query(['q'=>$q,'category'=>$cat,'tag'=>$tag,'page'=>$n])).'">'.$label.'</a> ';
    return stories_shell('読みもの',$body.'</nav>','/stories/','暮らし・制度、ろう文化・交流、世界・テクノロジーを深く知る、Deaf Naviの編集記事。');
}
function story_detail(array $r,bool $preview=false):string {
    $render=story_markdown($r['body'],true);$cats=stories_categories();$body=$preview?'<p class="stories-notice">管理者プレビューです。公開状態：'.e($r['status']).'</p>':'';
    $body.=($preview?story_link_warning($r['body']):'').'<article class="story-body"><header><p><a href="/stories/?category='.e($r['category']).'">'.e($cats[$r['category']]??'').'</a></p><h1>'.e($r['title']).'</h1><p class="story-meta">'.($r['published_at']?'公開 '.e(story_date($r['published_at'])).' · ':'').'更新 '.e(story_date($r['updated_at'])).($r['author']?' · '.e($r['author']):'').'</p><p class="stories-lead">'.e($r['summary']).'</p>'.($r['cover']?'<img class="story-cover" src="'.story_media_url($r['cover']).'" alt="'.e($r['alt']).'" width="1440" height="900">':'').'</header>';
    $hasToc=count($render['toc'])>=2;
    if($hasToc){
        $body.='<div class="story-chapters"><details class="story-contents" id="story-toc"><summary><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h1m4 0h11M2 10h1m4 0h11M2 16h1m4 0h11" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"/></svg>目次<span class="story-chapter-label" aria-hidden="true">全'.count($render['toc']).'項目</span></summary>';
        $body.='<nav class="story-toc" aria-label="目次"><ol>';
        foreach($render['toc'] as $t)$body.='<li><a href="#'.$t['id'].'">'.e($t['title']).'</a></li>';
        $body.='</ol></nav></details>';
    }
    $body.='<div class="story-prose">'.$render['html'].'</div>';
    if($hasToc)$body.='</div><p><a class="story-back" href="#story-toc">目次に戻る</a></p>';
    foreach(['sources'=>'参考資料・出典','related'=>'関連するDeaf Naviの情報'] as $key=>$heading){$links=json_decode($r[$key],true)?:[];$valid=array_filter($links,fn($l)=>$key==='related'?story_internal($l['url']):story_url($l['url']));if($valid){$body.='<section><h2>'.$heading.'</h2><ul>';foreach($valid as $l)$body.='<li><a href="'.e($l['url']).'" rel="noopener noreferrer">'.e($l['label']).'</a></li>';$body.='</ul></section>';}}
    if($r['checked_at'])$body.='<p>情報確認日：'.e($r['checked_at']).'</p>';
    $body.=story_tag_links($r);
    if(!$preview){
        $url=BASE.'/stories/'.$r['slug'].'/';
        $body.='<section class="story-sharing" aria-label="この記事を共有" data-story-sharing data-title="'.e($r['title']).'"><div class="story-share"><button type="button" data-story-share>この記事を共有</button> <a href="https://x.com/intent/post?url='.rawurlencode($url).'&text='.rawurlencode($r['title']).'" rel="noopener noreferrer" target="_blank">Xで共有</a>';
        $body.='<details class="story-instagram" data-instagram-help><summary>Instagramで共有</summary><div class="story-instagram-content"><p>記事のリンクをコピーして、InstagramのDMに貼り付けられます。ストーリーズでは、アプリで写真や動画を選び、「リンク」スタンプに貼り付けてください。</p><label>記事のリンク<input type="text" readonly data-share-link value="'.e($url).'" autocomplete="off" spellcheck="false"></label><div class="story-share-actions"><button type="button" data-story-copy>リンクをコピー</button><a href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Instagramを開く（別タブ）</a></div><p class="story-meta">投稿の作成・送信はInstagram側で行います。リンクスタンプの利用可否はアカウントやアプリによって異なります。</p></div></details></div><p role="status" data-share-status></p></section>';
    }
    $body.='</article>';$others=stories_query("SELECT * FROM stories WHERE status='published' AND datetime(published_at)<=datetime(?) AND category=? AND id!=? ORDER BY datetime(published_at) DESC LIMIT 3",[now(),$r['category'],$r['id']])->fetchAll();if($others)$body.='<section><h2>同じカテゴリの読みもの</h2>'.story_cards($others).'</section>';
    return stories_shell($r['title'],$body.'<p><a href="/stories/">読みもの一覧へ戻る</a></p>','/stories/'.$r['slug'].'/',$r['summary'],$r,$preview);
}
