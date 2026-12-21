<?php
declare(strict_types=1);
require_once __DIR__.'/cafe-event-registry.php';
require_once __DIR__.'/content-share.php';

const CAFE_EVENTS_PATH='/connect/sign-cafe/events/';
const CAFE_EVENTS_DESCRIPTION='単発の手話カフェ・交流イベントを開催日と地域から探せます。今後の開催告知と過去の開催情報を分け、会場・参加条件・公式情報を紹介します。';

function cafe_event_date(array $p):string {return (string)(($p['kind']??'')==='event'?($p['event_date']??''):($p['activity_date']??''));}
function cafe_event_period(array $p,?DateTimeImmutable $today=null):string {
    $today??=new DateTimeImmutable('today',new DateTimeZone(($p['timezone']??'')?:'Asia/Tokyo'));
    $date=cafe_event_date($p);
    if(($p['observation_only']??'0')==='1'||in_array($p['status']??'',['ended','cancelled','closed','permanently_closed'],true)||($date!==''&&$date<$today->format('Y-m-d')))return 'past';
    return 'upcoming';
}
function cafe_event_has_schedule(array $p):bool {
    if(($p['kind']??'')==='event')return cafe_event_date($p)!==''&&in_array($p['status'],['scheduled','ongoing'],true);
    return in_array(cafe_activity_state($p),['scheduled','today','date_elapsed'],true);
}
function cafe_event_detail_noindex(array $p):bool {
    return cafe_event_period($p)==='upcoming'&&!cafe_event_has_schedule($p);
}
function cafe_event_label(array $p):string {
    if(($p['observation_only']??'0')==='1')return '日時未確認の開催実績';
    if($p['status']==='cancelled')return '中止の告知';
    if(in_array($p['status'],['closed','permanently_closed'],true))return '活動終了';
    if(cafe_event_period($p)==='past')return !empty($p['event_reported'])?'開催報告あり':'過去の開催告知';
    return cafe_event_has_schedule($p)?'開催予定':'日程確認中';
}
function cafe_event_source_notice(array $p):string {
    $fresh=cafe_event_freshness($p);
    $verified=$fresh['verified_at']??$fresh['last_checked_at']??null;
    $label='未記録';
    if($verified){
        $checked=(new DateTimeImmutable($verified))->setTimezone(new DateTimeZone('Asia/Tokyo'));
        $dateOnly=$fresh['date_only']??false;
        $label='<time datetime="'.e($checked->format($dateOnly?'Y-m-d':'c')).'">'.e($checked->format($dateOnly?'Y-m-d':'Y-m-d H:i').' JST').'</time>';
    }
    $out='<p class="dn-event-history-note">最終確認：'.$label.'</p>';
    if(cafe_event_period($p)==='past'||$fresh['status']==='verified')return $out;
    return $out.'<p class="dn-event-history-note" data-cafe-source-status="'.e($fresh['status']).'">開催日時・参加条件は、主催者の最新案内をご確認ください。</p>';
}
function cafe_event_records():array {
    $all=visible_records();$stores=[];foreach($all as $p)if($p['kind']==='store')$stores[$p['id']]=$p;
    $events=[];
    foreach($all as $p){
        if($p['kind']==='event'){
            if($p['status']==='recurring'||!isset($stores[$p['store_id']??'']))continue;
            $store=$stores[$p['store_id']];
            foreach(['country_name','address','venue_address'] as $key)$p[$key]=$store[$key]??'';
            $p['venue_name']=$store['name'];
        }elseif(($p['shop_type']??'')!=='event')continue;
        $events[]=$p;
    }
    return $events;
}
function cafe_event_filters():array {
    $f=[];foreach(['q'=>200,'country'=>2,'region'=>40,'prefecture'=>100,'period'=>20,'page'=>8] as $key=>$limit)$f[$key]=input($_GET,$key,$limit);
    $f['region']=cafe_filter_region($f['region'],$f['prefecture']);
    // Previously shared review-list URLs now open the upcoming list.
    $f['period']=choice($f['period']?:'upcoming',['upcoming'=>1,'past'=>1,'unconfirmed'=>1]);
    if($f['period']==='unconfirmed')$f['period']='upcoming';
    return $f;
}
function cafe_event_matches(array $p,array $f):bool {
    foreach(['country'=>'country_code','prefecture'=>'prefecture'] as $filter=>$key)if(($f[$filter]??'')!==''&&$f[$filter]!==$p[$key])return false;
    if(!cafe_region_match($f['region']??'',$p['prefecture'],$p['country_code']))return false;
    $words=domestic_search_terms($f);
    if(!$words)return true;
    $search=normalized(implode(' ',array_map(fn($key)=>(string)($p[$key]??''),['name','prefecture','city','address','country_name','venue_name','description','sign_support','operator','reservation','notes'])));
    foreach($words as $word)if(!str_contains($search,$word))return false;
    return true;
}
function cafe_event_date_label(string $date):string {
    $day=DateTimeImmutable::createFromFormat('!Y-m-d',$date);
    return str_replace('-','.',$date).($day?'（'.['日','月','火','水','木','金','土'][(int)$day->format('w')].'）':'');
}
function cafe_event_period_links(array $f,array $counts):string {
    $out='<nav class="dn-event-periods" aria-label="開催時期">';
    foreach(['upcoming'=>'今後の開催','past'=>'過去の開催情報'] as $key=>$label){
        $params=array_filter($f,fn($value)=>$value!=='');unset($params['page']);$params['period']=$key;
        $current=$f['period']===$key;
        $href='?'.http_build_query($params).($current?'':'#cafe-events');
        $out.='<a href="'.e($href).'"'.($current?' aria-current="page"':'').'>'.e($label).'<span>'.$counts[$key].'</span></a>';
    }
    return $out.'</nav>';
}
function cafe_event_filter_form(array $f,array $all):string {
    $countries=[];foreach($all as $p)$countries[$p['country_code']]=($p['country_name']??'')?:$p['country_code'];asort($countries);
    $prefectures=array_combine(explode(' ',JP_PREFECTURES),explode(' ',JP_PREFECTURES));
    foreach($all as $p)if($p['country_code']!=='JP'&&$p['prefecture']!=='')$prefectures[$p['prefecture']]=$p['prefecture'];
    return '<form method="get" action="/connect/sign-cafe/events/#cafe-events" id="cafe-search" class="dn-event-filter" aria-label="手話カフェイベントを絞り込む"><input type="hidden" name="period" value="'.e($f['period']).'"><div class="dn-search-primary">'.cafe_icon('search').field('q','イベント名・会場・キーワード',$f['q'],'search').select_field('country','国・地域',[''=>'国・地域']+$countries,$f['country']).select_field('region','開催地域',[''=>'開催地域']+cafe_finder_regions($f['region'])+['海外'=>'海外'],$f['region']).select_field('prefecture','都道府県・州',[''=>'都道府県・州']+$prefectures,$f['prefecture']).'<button class="dn-search-button">'.cafe_icon('search').'<span>検索</span></button></div><div class="dn-filter-bottom"><a href="'.CAFE_EVENTS_PATH.'">条件をクリア</a></div></form>';
}
function cafe_event_card(array $p):string {
    $date=cafe_event_date($p);$venue=($p['venue_name']??'')?:'会場未確認';
    $location=($p['country_code']==='JP'?'':(($p['country_name']??'')?:$p['country_code']).' / ').$p['prefecture'].' '.$p['city'];
    $time=($p['kind']==='event')?trim(($p['start_time']??'').'〜'.($p['end_time']??'')):($p['business_hours']??'');
    if($time==='〜')$time='';
    $out='<article class="dn-card dn-place-card dn-event-card" data-event-id="'.e($p['id']).'"><div class="dn-event-heading"><div class="dn-event-date">'.cafe_icon('calendar').($date!==''?'<time datetime="'.e($date).'">'.e(cafe_event_date_label($date)).'</time>':'<span>日付未確認</span>').'</div><span class="dn-badge">'.e(cafe_event_label($p)).'</span></div>'.cafe_card_intro($p,$location).'<dl class="dn-facts"><dt>会場</dt><dd>'.e($venue).'</dd><dt>開催時間</dt><dd>'.e($time?:'未確認').'</dd></dl><p class="dn-card-intro">'.nl2br(e($p['description']??'')).'</p>';
    if(!empty($p['notes']))$out.='<p class="dn-visit-note">'.nl2br(e($p['notes'])).'</p>';
    if(cafe_event_period($p)==='past'&&empty($p['event_reported'])&&($p['observation_only']??'0')!=='1')$out.='<p class="dn-event-history-note">過去の日付の告知情報です。実施済み・次回開催を示すものではありません。</p>';
    return $out.cafe_event_source_notice($p).official_links($p,true).sources_html($p,array_column(official_link_items($p),'url')).cafe_event_share($p).'</article>';
}
function cafe_events_page():string {
    $all=cafe_event_records();$f=cafe_event_filters();$matched=array_values(array_filter($all,fn($p)=>cafe_event_matches($p,$f)));
    $counts=['upcoming'=>0,'past'=>0];foreach($matched as $p)$counts[cafe_event_period($p)]++;
    $list=array_values(array_filter($matched,fn($p)=>cafe_event_period($p)===$f['period']));
    usort($list,function($a,$b)use($f){
        $left=cafe_event_date($a);$right=cafe_event_date($b);
        $comparison=$f['period']==='past'?strcmp($right,$left):strcmp($left?:'9999-12-31',$right?:'9999-12-31');
        return $comparison?:strcmp($a['name'],$b['name']);
    });
    $total=count($list);$size=24;$page=min(max(1,(int)$f['page']),max(1,(int)ceil($total/$size)));$list=array_slice($list,($page-1)*$size,$size);
    $body='<div class="dn-cafe-navigation">'.tabs(false,false,false,true).'</div><div class="dn-directory-layout">'.cafe_finder(cafe_event_filter_form($f,$all),$all,$f,'events').'<section id="cafe-events" class="dn-directory-results" aria-labelledby="event-list-heading"><h2 id="event-list-heading" class="dn-visually-hidden">手話カフェイベントを探す</h2>'.cafe_event_period_links($f,$counts).'<div class="dn-result-bar"><p class="dn-result" role="status">'.cafe_icon('calendar').'<span>'.e($f['prefecture']?:$f['region']?:'すべて').'</span><strong>'.$total.'件</strong></p></div>';
    $body.='<details class="cf-event-notes"><summary>一覧の見方・イベント情報を送る</summary><p class="dn-event-intro">単発開催を日付ごとに掲載しています。<a href="/connect/sign-cafe/">常設店・定期開催はカフェ一覧へ</a>。</p>'.'<p class="cf-event-tip"><a href="/submit/?form=event">イベント情報を送る</a>（ポスターの写真・告知URLも可）</p></details>';
    $researched=cafe_registry_public_update();if($researched!=='')$body.='<p class="dn-event-coverage">開催情報の調査：<time datetime="'.e($researched).'">'.e(str_replace('-','.',$researched)).'</time></p>';
    if($f['period']==='past')$body.='<p class="dn-event-history-note">過去の告知・開催報告を掲載しています。日付の経過だけで、実際に開催されたと判断していません。</p>';
    $body.=$list?'<div class="dn-place-grid dn-event-grid">'.implode('',array_map('cafe_event_card',$list)).'</div>':'<section class="dn-empty"><h2>この条件のイベント情報はまだありません</h2><p>開催時期や検索条件を変えると、ほかの掲載情報を確認できます。掲載がないことは、その地域で開催がないことを意味しません。</p></section>';
    $params=array_filter($f,fn($value)=>$value!=='');unset($params['page']);$body.='<nav class="dn-pagination" aria-label="手話カフェイベントのページ">';
    if($page>1)$body.='<a href="?'.e(http_build_query($params+['page'=>$page-1])).'#cafe-events">← 前のページ</a>';
    $body.='<span>全'.$total.'件中 '.($total?($page-1)*$size+1:0).'〜'.min($page*$size,$total).'件</span>';
    if($page*$size<$total)$body.='<a href="?'.e(http_build_query($params+['page'=>$page+1])).'#cafe-events">次のページ →</a>';
    $body.='</nav></section></div><p class="dn-guide-note">'.cafe_icon('edit').'<span>新しい開催情報や変更は<a href="/submit/?form=event">イベント情報を送る</a>からお知らせください。</span></p>';
    $schema=['@context'=>'https://schema.org','@type'=>'CollectionPage','url'=>BASE.CAFE_EVENTS_PATH,'name'=>'手話カフェイベント','mainEntity'=>['@type'=>'ItemList','numberOfItems'=>$total,'itemListElement'=>array_map(fn($p,$i)=>['@type'=>'ListItem','position'=>($page-1)*$size+$i+1,'name'=>$p['name'],'url'=>BASE.record_path($p)],$list,array_keys($list))]];
    $filtered=$f['period']!=='upcoming'||$f['q']!==''||$f['country']!==''||$f['region']!==''||$f['prefecture']!=='';
    $canonical=BASE.CAFE_EVENTS_PATH.($page>1?'?page='.$page:'');
    return page('手話カフェイベント',$body,CAFE_EVENTS_PATH,CAFE_EVENTS_DESCRIPTION,[$schema],false,['canonical'=>$canonical,'robots'=>$filtered?'noindex,follow':'index,follow']);
}
