<?php
declare(strict_types=1);
require_once __DIR__.'/cafe-seo.php';
require_once __DIR__.'/cafe-related.php';
require_once __DIR__.'/cafe-visit.php';
require_once __DIR__.'/cafe-public-schedule.php';
function cafe_display_days(array $p):string {
    $schedule=$p['event_schedule']??'';
    return !empty($p['public_cafe_schedule'])?$schedule:(($p['recurrence']??'')?:$schedule);
}
function cafe_status_label(array $p):string {
    if(in_array(cafe_listing_group($p),['spots','organizations'],true)&&in_array($p['status'],['unknown','needs_review'],true))return '活動日確認中';
    return match(cafe_activity_state($p)){'scheduled'=>'開催予定','today'=>'本日開催予定','date_elapsed'=>'開催予定日経過','ended'=>'活動終了','date_unknown'=>'開催日未確認',default=>STATUSES[$p['status']]??'営業状況未確認'};
}
function cafe_badges(array $p):string {
    $p=cafe_model($p);$out='<div class="dn-badges"><span class="dn-badge">'.e(SHOP_TYPES[$p['shop_type']]).'</span><span class="dn-badge'.(in_array($p['status'],['open','active_recurring'],true)?'':' dn-warning').'">'.e(cafe_status_label($p)).'</span></div>';
    $out.='<p class="dn-support-level">'.e(SIGN_LEVELS[$p['sign_language_level']]).'</p><div class="dn-badges">';
    foreach(CAFE_FEATURES as $k=>$label)if(($p[$k]??null)===true)$out.='<span class="dn-tag">'.e($label).'</span>';
    return $out.'</div>';
}
function cafe_freshness_html(array $p):string {
    return match(cafe_freshness($p)){'stale'=>'<p class="dn-freshness dn-warning">情報が古い可能性があります（6か月以上未確認）</p>','review_due'=>'<p class="dn-freshness dn-warning">再確認が必要です（12か月以上未確認）</p>','unverified'=>'<p class="dn-freshness dn-warning">情報確認日：未確認</p>',default=>''};
}
function cafe_schedule_html(array $p):string {
    $p=cafe_model($p);$recurring=in_array($p['shop_type'],['recurring_program','recurring_popup','public_recurring','facility_cafe'],true);
    if($p['shop_type']==='event')return '<div class="dn-visit-time"><p>開催日（告知情報）</p>'.cafe_table_schedule($p).($p['venue_name']!==''?'<span>会場：'.e($p['venue_name']).'</span>':'').'</div>';
    $days=cafe_display_days($p);
    // Old schedules remain stored, but are not presented as current after a review warning.
    if(in_array($p['status'],['needs_review','unknown'],true))$days=!empty($p['public_cafe_schedule'])?CAFE_SCHEDULE_PENDING:'現在の開催日・営業時間は確認中';
    $out='<div class="dn-visit-time"><p>'.(in_array($p['shop_type'],['community_space','community_program','related_organization'],true)?'活動・利用日':($recurring?'手話で利用できる日':'営業日')).'</p><strong>'.nl2br(e($days?:'営業日未確認・公式情報をご確認ください')).'</strong>';
    if(!in_array($p['status'],['needs_review','unknown'],true)){
        if(!empty($p['public_cafe_schedule'])&&!empty($p['recurrence'])&&$p['recurrence']!==$days)$out.='<span>'.nl2br(e($p['recurrence'])).'</span>';
        if($days!==CAFE_SCHEDULE_PENDING&&(($p['business_hours']??'')!==''||!preg_match('/\d{1,2}:\d{2}/',$days)))$out.='<span>'.nl2br(e(($p['business_hours']??'')?:'時間未確認')).'</span>';
    }
    if($p['venue_name']!=='')$out.='<span>会場：'.e($p['venue_name']).'</span>';
    return $out.'</div>';
}
function cafe_correction_url(array $p):string {return '/submit/?'.http_build_query(['category'=>'correction','record'=>$p['id']]);}
function cafe_table_schedule(array $p):string {
    if(($p['shop_type']??'')==='event'){
        if(cafe_activity_state($p)==='date_unknown')return '<span class="dn-schedule-muted">開催日未確認</span>';
        return '<div class="dn-table-schedule"><span>'.e(($p['activity_date']??'')?:'日付未確認').'</span><span>'.e(($p['business_hours']??'')?:'時間未確認').'</span></div>';
    }
    if(in_array($p['status'],['needs_review','unknown'],true))return '<span class="dn-schedule-muted">日程確認中</span>';
    if($p['status']==='temporarily_closed')return '<span class="dn-schedule-muted">休業中</span>';
    if(in_array($p['status'],['closed','permanently_closed'],true))return '<span class="dn-schedule-muted">営業・活動終了</span>';
    $days=cafe_display_days($p);$hours=$p['business_hours']??'';
    if($days===CAFE_SCHEDULE_PENDING){
        $cadence=trim($p['recurrence']??'');
        return '<div class="dn-table-schedule"><span>'.e($days).'</span>'
            .($cadence!==''&&$cadence!==$days?'<span class="dn-schedule-muted">'.nl2br(e($cadence)).'</span>':'').'</div>';
    }
    if($days===''&&$hours==='')return '<span class="dn-schedule-muted">日程・時間未確認</span>';
    $time=$hours!==''?'<span>'.nl2br(e($hours)).'</span>':(preg_match('/\d{1,2}:\d{2}/',$days)?'':'<span class="dn-schedule-muted">時間未確認</span>');
    return '<div class="dn-table-schedule">'.($days!==''?'<span>'.nl2br(e($days)).'</span>':'').$time.'</div>';
}
function domestic_card(array $p):string {
    $out='<article class="dn-card dn-place-card" data-cafe-id="'.e($p['id']).'">'.cafe_card_intro($p,$p['prefecture'].' '.$p['city']).cafe_badges($p).cafe_schedule_html($p).(!empty($p['description'])?'<p class="dn-card-intro">'.e($p['description']).'</p>':'');
    if(!empty($p['notes']))$out.='<p class="dn-visit-note">'.nl2br(e($p['notes'])).'</p>';
    $out.=cafe_visit_summary($p).official_links($p,true).'<div class="dn-links">';
    $map=($p['map_url']??'')?:(!empty($p['address'])?'https://www.google.com/maps/search/?api=1&query='.rawurlencode($p['address'].' '.$p['name']):'');
    if($map)$out.=ext_link($map,'地図');
    return $out.'</div>'.sources_html($p).'<p><a href="'.e(cafe_correction_url($p)).'">情報を修正・追加する</a></p></article>';
}
function domestic_filter_values():array {
    $out=[];foreach(['listing'=>20,'q'=>200,'region'=>40,'prefecture'=>100,'shop_type'=>40,'status'=>30,'operator_type'=>40,'sign_language_level'=>40,'events'=>1,'history'=>1,'type'=>40,'sort'=>20,'dir'=>4,'view'=>10,'page'=>8,'per_page'=>3]+array_fill_keys(array_keys(CAFE_FEATURES),1) as $k=>$max)$out[$k]=input($_GET,$k,$max);
    foreach(CAFE_FEATURES as $k=>$label)if($out[$k]!==''&&$out[$k]!=='1')fail('特徴の選択値が不正です。');
    $out['listing']=choice($out['listing'],[''=>1,'cafes'=>1,'spots'=>1,'organizations'=>1,'all'=>1]);
    if($out['listing']==='cafes')$out['listing']='';
    $out['region']=cafe_filter_region($out['region'],$out['prefecture']);
    $out['view']=$out['view']==='cards'?'cards':'table';
    return $out;
}
function domestic_search_terms(array $filters):array {
    $parts=preg_split('/[\s\p{Z}]+/u',$filters['q']??'',-1,PREG_SPLIT_NO_EMPTY)?:[];
    return array_filter(array_map('normalized',$parts),fn($word)=>$word!=='');
}
function domestic_matches(array $p,array $f,?array $words=null):bool {
    $p=cafe_model($p);
    if(cafe_listing_group($p)==='events')return false;
    $listing=$f['listing']??'';
    if($listing!==''&&$listing!=='all'&&cafe_listing_group($p)!==$listing)return false;
    if($listing===''&&empty($f['shop_type'])&&cafe_listing_group($p)!=='cafes')return false;
    foreach(['prefecture','shop_type','operator_type','sign_language_level'] as $k)if(($f[$k]??'')!==''&&$f[$k]!==$p[$k])return false;
    if(!cafe_region_match($f['region']??'',$p['prefecture'],'JP'))return false;
    $status=$f['status']??'';
    if($status!==''&&($status==='needs_review'?!in_array($p['status'],['needs_review','unknown'],true):($status==='permanently_closed'?!in_array($p['status'],['permanently_closed','closed'],true):$status!==$p['status'])))return false;
    if($status===''&&($f['history']??'')!=='1'&&in_array($p['status'],['closed','permanently_closed'],true))return false;
    if(($f['type']??'')!==''&&$f['type']!==($p['type']??''))return false;
    foreach(CAFE_FEATURES as $k=>$label)if(($f[$k]??'')==='1'&&$p[$k]!==true)return false;
    $words??=domestic_search_terms($f);
    if(!$words)return true;
    $search=normalized(implode(' ',array_map(fn($k)=>(string)($p[$k]??''),['name','name_kana','prefecture','city','address','venue_name','description','sign_support','operator','recurrence','reservation','notes'])));
    foreach(CAFE_FEATURES as $k=>$label)if(($p[$k]??null)===true)$search.=' '.normalized($label);
    foreach($words as $word)if(!str_contains($search,$word))return false;
    return true;
}
function domestic_feature_checks(array $features,array $filters):string {
    $out='';
    foreach($features as $key=>$label){
        $checked=($filters[$key]??'')==='1'?' checked':'';
        $out.='<label class="dn-check"><input type="checkbox" name="'.e($key).'" value="1"'.$checked.'>'.e($label).'</label>';
    }
    return $out;
}

function domestic_filters(array $f,?int $total=null):string {
    $prefs=explode(' ',JP_PREFECTURES);
    $prefRegions=array_combine($prefs,array_map(fn($pref)=>region($pref,'JP'),$prefs));
    // Submitting lands on the result count; the query stays in the URL for back, reload and no-JS use.
    $out='<form method="get" action="/connect/sign-cafe/#cafes" id="cafe-search" data-pref-regions="'.e(json_encode($prefRegions,JSON_UNESCAPED_UNICODE)).'" class="dn-domestic-filter" aria-label="日本の手話カフェを絞り込む">';
    if($total!==null)$out.='<div class="dn-cafe-actions"><a href="#cafes">結果へ（'.$total.'件）</a><a href="/connect/sign-cafe/#cafe-search">条件をクリア</a></div>';
    $out.='<div class="dn-search-primary">'.cafe_icon('search').field('q','店舗名・地域・キーワード',$f['q'],'search').select_field('region','地域',[''=>'全国']+cafe_finder_regions($f['region']),$f['region']).select_field('prefecture','都道府県',[''=>'都道府県']+array_combine($prefs,$prefs),$f['prefecture']).'<button class="dn-search-button">'.cafe_icon('search').'<span>検索</span></button></div>';
    $primaryFeatures=['sign_language_support','writing_support','beginner_welcome'];
    $primary=array_intersect_key(CAFE_FEATURES,array_flip($primaryFeatures));
    $other=array_diff_key(CAFE_FEATURES,$primary);
    $out.='<fieldset class="dn-feature-checks dn-primary-features"><legend>会話の方法・初めての方へ</legend>'.domestic_feature_checks($primary,$f).'</fieldset>';
    if(in_array($f['per_page'],['24','48','96'],true))$out.='<input type="hidden" name="per_page" value="'.$f['per_page'].'">';
    $out.='<p class="dn-filter-tip">選んだ項目をすべて確認できたお店を表示します。未確認は「対応なし」を意味しません。</p>';
    $advanced=array_filter(array_intersect_key($f,array_flip(['listing','shop_type','status','operator_type','sign_language_level','events',...array_keys($other)])));
    $shopTypes=SHOP_TYPES;unset($shopTypes['event']);
    $out.='<details class="dn-search-options dn-filter-more"'.($advanced?' open':'').'><summary>詳しい条件'.($advanced?'（選択中）':'').'</summary><div class="dn-more-fields">'.select_field('listing','掲載区分',[''=>'カフェ・飲食店と定期開催','spots'=>'手話交流スポット','organizations'=>'関連団体・講座','all'=>'すべての区分'],$f['listing']??'').select_field('shop_type','店舗タイプ',[''=>'すべて']+$shopTypes,$f['shop_type']).select_field('status','営業状態',[''=>'閉店を除くすべて','open'=>'営業中','active_recurring'=>'定期開催中','temporarily_closed'=>'一時休業','needs_review'=>'確認中・未確認','permanently_closed'=>'閉店・活動終了'],$f['status']).select_field('operator_type','運営形態',[''=>'すべて']+OPERATOR_TYPES,$f['operator_type']).select_field('sign_language_level','手話対応レベル',[''=>'すべて']+SIGN_LEVELS,$f['sign_language_level']).'</div><p class="dn-filter-related"><a href="?listing=spots">手話交流スポットを見る</a><a href="?listing=organizations">関連団体・講座を見る</a></p><fieldset class="dn-feature-checks"><legend>特徴（公表・確認できた情報のみ）</legend>';
    $out.=domestic_feature_checks($other,$f);
    $out.='</fieldset><button class="dn-options-submit">選んだ条件で探す</button></details><details class="dn-sort-options"><summary>並べ替え</summary><div class="dn-filter-bottom">'.select_field('sort','並べ替え',['confirmed'=>'確認情報を優先','region'=>'所在地','name'=>'店舗名','type'=>'店舗タイプ'],$f['sort']?:'confirmed').select_field('dir','順序',['asc'=>'昇順','desc'=>'降順'],$f['dir']?:'asc').select_field('view','表示方法',['table'=>'比較表','cards'=>'カード'],$f['view']?:'table').'<button>表示を更新</button></div></details></form>';
    return $out;
}
function domestic_empty(array $f):string {
    $prefs=explode(' ',JP_PREFECTURES);$reg=($f['prefecture']??'')!==''?region($f['prefecture'],'JP'):($f['region']??'');
    $neighbors=$f['prefecture']==='奈良県'?['大阪府','京都府','兵庫県']:array_values(array_filter($prefs,fn($p)=>$p!==$f['prefecture']&&cafe_region_match($reg,$p,'JP')));
    $out='<section class="dn-empty"><h2>条件に一致する掲載情報はまだありません</h2><p>未調査・確認待ちの店舗もあります。お店が存在しないという意味ではありません。</p><div class="dn-links">';
    foreach($neighbors as $pref)$out.='<a href="?'.e(http_build_query(['prefecture'=>$pref])).'#cafes">'.e($pref).'を見る</a>';
    return $out.'<a href="?'.e(http_build_query(['region'=>$reg,'shop_type'=>'recurring_program'])).'#cafes">地域の定期開催を見る</a><a href="/connect/sign-cafe/events/">手話カフェイベントを見る</a><a href="/connect/sign-cafe/#cafes">条件をすべて解除</a><a href="/submit/">新しい情報を提供する</a></div></section>';
}
function domestic_pagination(array $f,int $page,int $size,int $total):string {
    $params=array_filter($f,fn($v)=>$v!=='');unset($params['page']);$out='<nav class="dn-pagination" aria-label="日本の手話カフェのページ">';
    if($page>1)$out.='<a href="?'.e(http_build_query($params+['page'=>$page-1])).'#cafes">← 前のページ</a>';
    $out.='<span>全'.$total.'件中 '.($total?($page-1)*$size+1:0).'〜'.min($page*$size,$total).'件</span>';
    if($page*$size<$total)$out.='<a href="?'.e(http_build_query($params+['page'=>$page+1])).'#cafes">次のページ →</a>';
    return $out.'</nav>';
}
// Count, chosen conditions and the first place stay together. Once conditions are
// chosen, the region shortcuts (which start a new search) follow the results instead.
function domestic_results(array $all,array $list,array $f,int $total,int $page,int $size):string {
    $chips=cafe_active_filters($f);$filtered=$chips!=='';$places=cafe_quick_places($all,false,$filtered);
    $pref=$f['prefecture']??'';
    $eventUrl='/events.html?'.http_build_query(array_filter(['kind'=>'cafe','prefecture'=>$pref]));
    $dates='<p class="dn-date-route"><a href="'.e($eventUrl).'">'.e($pref?:'全国').'の手話カフェイベントを日付で探す</a></p>';
    $out='<section id="cafes" tabindex="-1" class="dn-directory-results" aria-labelledby="cafe-list-heading"><h2 id="cafe-list-heading" class="dn-visually-hidden">手話カフェを探す</h2>'.cafe_result_bar($total,false,$f).$chips.$dates.($filtered?'':$places);
    if(!$list)$out.=domestic_empty($f);
    elseif(($f['view']??'table')==='table')$out.=cafe_listing_advice().cafe_table($list);
    else $out.=cafe_listing_advice().'<div class="dn-place-grid">'.implode('',array_map('domestic_card',$list)).'</div><details class="dn-compare"><summary>同じ結果を表で比較する</summary>'.cafe_table($list).'</details>';
    return $out.domestic_pagination($f,$page,$size,$total).($filtered?$places:'').'</section>';
}
// Use published states and dates only; this does not imply a venue is open now.
function cafe_priority_compare(array $a,array $b):int {
    $rank=fn($p)=>in_array($p['status']??'',['open','active_recurring'],true)?0:1;
    return ($rank($a)<=>$rank($b))?:strcmp($b['last_verified_at']??'',$a['last_verified_at']??'')?:strcmp($a['slug'],$b['slug']);
}
function domestic_cafe_page():string {
    $all=array_values(array_filter(visible_records(),fn($p)=>$p['country_code']==='JP'&&($p['kind']==='cafe'||($p['kind']==='store'&&!empty($p['signing_store'])))));
    $f=domestic_filter_values();
    $words=domestic_search_terms($f);
    $list=array_values(array_filter($all,fn($p)=>domestic_matches($p,$f,$words)));
    $sort=in_array($f['sort'],['name','type','region'],true)?$f['sort']:'confirmed';
    $collator=class_exists('Collator')?new Collator('ja_JP'):null;
    usort($list,fn($a,$b)=>($f['dir']==='desc'?-1:1)*($sort==='confirmed'?cafe_priority_compare($a,$b):(($collator?$collator->compare(cafe_sort_key($a,$sort),cafe_sort_key($b,$sort)):strcmp(cafe_sort_key($a,$sort),cafe_sort_key($b,$sort)))?:strcmp($a['slug'],$b['slug']))));
    $total=count($list);$size=in_array($f['per_page'],['24','48','96'],true)?(int)$f['per_page']:24;$page=min(max(1,(int)$f['page']),max(1,(int)ceil($total/$size)));$list=array_slice($list,($page-1)*$size,$size);
    $seo=cafe_directory_seo($f,$list,$total,$page,$size);
    $body='<div class="dn-cafe-navigation">'.tabs(false,false,false).'<details class="dn-guide-menu"><summary>使い方・掲載方針<span aria-hidden="true">＋</span></summary><nav class="dn-section-links" aria-label="手話カフェの探し方">'.cafe_guide_link('#cafe-atlas','地図から探す','pin').cafe_guide_link('#cafe-guide','初めての方へ','book').cafe_guide_link('#cafe-policy','掲載・更新方針','edit').'</nav></details></div><div class="dn-directory-layout">'.cafe_finder(domestic_filters($f,$total),$all,$f,'domestic').domestic_results($all,$list,$f,$total,$page,$size);
    $body.='</div>'.cafe_related_news().cafe_notice_link().cafe_discovery_guide($all).cafe_listing_notice();
    return page(cafe_listing_title($f),$body.cafe_contact_form().submission_form(),'/connect/sign-cafe/',CAFE_DIRECTORY_DESCRIPTION,$seo['structured'],false,$seo);
}
function cafe_admin_fields(array $p):string {
    $p=cafe_model($p);$out='<fieldset class="admin-fieldset"><legend>店舗タイプ・手話対応と再確認</legend><p>不明な属性は未確認。オーナー・スタッフ属性は本人・店舗の公表元URLが必要です。調査しただけの日を情報確認日にしないでください。</p><div class="dn-form-grid">';
    $out.=field('activity_date','単発イベントの開催予定日（店舗営業日は空欄）',$p['activity_date'],'date');
    foreach(['shop_type'=>['店舗タイプ',SHOP_TYPES],'operator_type'=>['運営形態',OPERATOR_TYPES],'sign_language_level'=>['手話対応レベル',SIGN_LEVELS],'confirmation_status'=>['内容の確認状態',['confirmed'=>'確認済み','needs_review'=>'要確認','unknown'=>'不明']]] as $k=>[$label,$choices])$out.=select_field($k,$label,$choices,$p[$k]);
    foreach(CAFE_TRI_FIELDS as $k)$out.=select_field($k,CAFE_FEATURES[$k]??['spoken_language_support'=>'音声対応','reservation_required'=>'予約必須'][$k],['unknown'=>'未確認','true'=>'はい（確認済み）','false'=>'いいえ（確認済み）'],$p[$k]===null?'unknown':($p[$k]?'true':'false'));
    foreach(CAFE_TEXT_FIELDS as $k=>$label)$out.=field($k,$label,$p[$k],in_array($k,['attribute_sources','notes','review_notes'],true)?'textarea':(str_ends_with($k,'_url')?'url':(str_ends_with($k,'_at')&&!in_array($k,['moved_at','started_at'],true)||$k==='latest_source_date'?'date':'text')));
    return $out.'</div></fieldset>';
}
function cafe_admin_metrics():string {
    $rows=array_values(array_filter(array_map('expanded',query("SELECT * FROM records WHERE country_code='JP' AND publication!='deleted' AND (kind='cafe' OR (kind='store' AND json_extract(payload,'$.signing_store')=1))")->fetchAll())));
    $base='/admin/?view=records&kind=cafe&scope=domestic';$out='<h2>日本の手話カフェ・再確認</h2><div class="admin-metrics"><a href="'.$base.'"><span>総登録数</span><strong>'.count($rows).'</strong></a>';
    foreach(['open'=>'営業中','active_recurring'=>'定期開催中','needs_review'=>'確認待ち・営業未確認','temporarily_closed'=>'一時休業','permanently_closed'=>'閉店'] as $status=>$label){$n=count(array_filter($rows,fn($p)=>$status==='needs_review'?in_array($p['status'],['needs_review','unknown'],true):($status==='permanently_closed'?in_array($p['status'],['closed','permanently_closed'],true):$p['status']===$status)));$out.='<a href="'.$base.'&status='.$status.'"><span>'.$label.'</span><strong>'.$n.'</strong></a>';}
    foreach(['6'=>'6か月以上未確認','12'=>'12か月以上未確認','unverified'=>'確認日なし'] as $v=>$label){$n=count(array_filter($rows,fn($p)=>$v==='unverified'?cafe_freshness($p)==='unverified':(!empty($p['last_verified_at'])&&$p['last_verified_at']<=cafe_month_cutoff((int)$v))));$out.='<a href="'.$base.'&freshness='.$v.'"><span>'.$label.'</span><strong>'.$n.'</strong></a>';}
    return $out.'</div>';
}
