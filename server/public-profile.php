<?php
declare(strict_types=1);
// Public presentation is an allowlist, deliberately separate from admin fields.
function official_link_items(array $p,bool $compact=false):array {
    $links=[];$seen=[];
    foreach(['official_url'=>$compact?'公式サイト':'公式サイト（HP）','instagram_url'=>'Instagram','x_url'=>'X','facebook_url'=>'Facebook','line_url'=>'LINE','youtube_url'=>'YouTube'] as $key=>$label){
        $url=trim($p[$key]??'');if($url===''||isset($seen[rtrim($url,'/')]))continue;
        $seen[rtrim($url,'/')]=true;
        $links[]=['url'=>$url,'label'=>$label];
    }
    return $links;
}
function official_links(array $p,bool $compact=false):string {
    $items=official_link_items($p,$compact);
    if(!$items)return '';
    $links=array_map(fn($item)=>'<a href="'.e(safe_url($item['url'])).'" target="_blank" rel="noopener noreferrer" aria-label="'.e($p['name'].'の'.$item['label']).'（別タブで開きます）">'.e($item['label']).'</a>',$items);
    return '<div class="dn-official-links'.($compact?' is-compact':'').'">'.($compact?'':'<p class="dn-link-heading">公式サイト・SNS</p><p class="dn-muted">最新のお知らせは、お店や運営元の発信をご確認ください。</p>').'<nav aria-label="'.e($p['name']).'の公式サイト・SNS">'.implode('',$links).'</nav></div>';
}
function visitor_facts(array $p,array $fields):string {
    $out='';foreach($fields as $key=>$label)if(isset($p[$key])&&$p[$key]!=='')$out.='<dt>'.e($label).'</dt><dd>'.nl2br(e($p[$key])).'</dd>';
    return $out===''?'':'<dl class="dn-visitor-facts">'.$out.'</dl>';
}
function visitor_profile(array $p,string $actions='',array $history=[]):string {
    $activity=($p['shop_type']??'')==='event';
    $visitInfo=cafe_has_visit_info($p);
    $related=in_array(cafe_listing_group($p),['spots','organizations'],true);
    $out='<article class="dn-visitor-profile"><p class="dn-location">'.e(implode(' / ',array_filter([$p['country_code']!=='JP'?(($p['country_name']??'')?:'海外'):'',$p['prefecture']??'',$p['city']??''],fn($v)=>trim((string)$v)!==''))).'</p>';
    if(!empty($p['name_kana']))$out.='<p class="dn-muted">'.e($p['name_kana']).'</p>';
    if($related)$out.='<p class="dn-notice">'.e(($p['shop_type']??'')==='related_organization'?'手話の講座・交流を行う団体です。店舗型のカフェではありません。':'手話や筆談で交流できるスポットです。飲食店の営業とは区別して掲載しています。').'</p>';
    $showEventTime=$activity&&$p['country_code']==='JP';
    if($showEventTime)$out.=cafe_schedule_html($p);
    if($activity){
        $notice=cafe_activity_state($p)==='date_elapsed'?(!empty($p['event_reported'])?'過去の開催報告です。次回の開催予定は未確認です。':'過去の日付の告知です。実際に開催されたか・次回の日程は未確認です。'):cafe_status_label($p).'。単発イベントの告知情報です。';
        $out.='<p class="dn-notice">'.e($notice).'会場の通常営業・常時手話対応を示すものではありません。</p>';
    }
    elseif($p['status']!=='open')$out.='<p class="dn-notice">'.e(cafe_status_label($p)).'。訪問前に運営元の最新の案内をご確認ください。</p>';
    $out.=($p['country_code']!=='JP'?'<link rel="stylesheet" href="/world-cafes.css?v=1">'.world_badges($p):'');
    $out.=($p['country_code']==='JP'?cafe_badges($p).($showEventTime?'':cafe_schedule_html($p)):'');
    if(!$visitInfo&&$p['country_code']==='JP'&&!empty($p['notes']))$out.='<p class="dn-notice">'.nl2br(e($p['notes'])).'</p>';
    $out.='<p class="dn-profile-intro">'.nl2br(e($p['description']??'')).'</p>'.official_links($p);
    if($visitInfo)$out.=cafe_visit_information($p);
    $out.='<section class="dn-visitor-section"><h2>'.($activity?'開催・参加の案内':($related?'活動・利用の案内':'営業時間・ご利用案内')).'</h2>';
    $scheduleUnconfirmed=$p['country_code']==='JP'&&in_array($p['status'],['needs_review','unknown'],true);
    $scheduledCafe=!empty($p['public_cafe_schedule']);
    $fields=['business_hours'=>$related?'活動時間':($scheduledCafe?'開催時間':'営業時間'),'event_schedule'=>$related?'活動日':($scheduledCafe?'日程':'営業日'),'holidays'=>'お休み'];
    if($scheduledCafe&&($p['event_schedule']??'')===CAFE_SCHEDULE_PENDING)unset($fields['business_hours']);
    if(!$visitInfo)$fields['reservation']='予約・参加について';
    $facts=$activity?(cafe_activity_state($p)==='date_unknown'?'<p>開催日・時刻は確認中です。主催者の最新案内をご確認ください。</p>':visitor_facts($p,['activity_date'=>!empty($p['event_reported'])?'開催日（報告）':'開催日（告知）','business_hours'=>'開催時刻（告知）','reservation'=>'参加について'])):($scheduleUnconfirmed?'<p>現在の営業日・営業時間は確認中です。過去の案内を訪問予定に使わず、公式の最新情報をご確認ください。</p>':visitor_facts($p,$fields));
    $out.=($facts?:'<p>営業時間・営業日は、お店の最新の案内をご確認ください。</p>').'</section>'.cafe_schedule_history_html($history);
    if(!$visitInfo&&!empty($p['sign_support']))$out.='<section class="dn-visitor-section"><h2>手話でのコミュニケーション</h2><p>'.nl2br(e($p['sign_support'])).'</p></section>';
    $out.='<section class="dn-visitor-section"><h2>アクセス</h2>'.visitor_facts($p,['address'=>'現在所在地','previous_address'=>'旧所在地（現在の会場ではありません）','moved_at'=>'移転年月','venue_name'=>'開催会場','venue_address'=>'会場所在地']);
    if(!empty($p['map_url'])||!empty($p['address'])){
        $map=($p['map_url']??'')?:'https://www.google.com/maps/search/?api=1&query='.rawurlencode($p['address'].' '.$p['name']);
        $out.='<p><a class="dn-action-link" href="'.e(safe_url($map)).'" target="_blank" rel="noopener noreferrer">'.ui_icon('map').'<span>地図・行き方を確認する</span></a></p>';
    }else $out.='<p>詳しい場所は、お店の案内をご確認ください。</p>';
    $out.='</section>';
    if(!empty($p['operator']))$out.='<section class="dn-visitor-section"><h2>運営について</h2><p>'.e($p['operator']).'</p></section>';
    return $out.'<section class="dn-visitor-section"><h2>掲載情報について</h2><p>営業日や内容は変更される場合があります。訪問前に公式サイト・SNSの最新情報をご確認ください。</p>'.sources_html($p,array_column(official_link_items($p),'url')).'</section>'.$actions.'</article>';
}
function visitor_event_details(array $p):string {
    return '<section class="dn-visitor-section"><h2>参加について</h2>'.visitor_facts($p,['end_time'=>'終了時刻','event_schedule'=>'開催日程','conditions'=>'参加条件','application'=>'参加・申込方法','organizer'=>'主催','partners'=>'協力']).(!empty($p['official_url'])?'<p>'.ext_link($p['official_url'],'開催案内を見る').'</p>':'').'</section>';
}
