<?php
declare(strict_types=1);
require_once __DIR__.'/admin-icons.php';

// Overview counts for the public /events.html list: general events plus dated domestic cafe events.
// Periods are judged per request like eventRowPeriod in src/event-cafe-feed.js, never from the
// period baked into the feed. null means a source could not be read and is shown as 未取得, not 0.

function admin_event_feed_path():string {
    return (getenv('DEAFNAVI_LOCAL_TEST')==='1'?__DIR__.'/../docs':'/srv/deafnavi/current').'/app/v1/events.json';
}
function admin_event_feed(string $path):?array {
    $json=is_file($path)?@file_get_contents($path):false;
    $feed=$json===false?null:json_decode($json,true);
    if(!is_array($feed)||($feed['schemaVersion']??null)!=='deaf-navi-events.v1')return null;
    $events=$feed['events']??null;
    return is_array($events)&&array_is_list($events)&&($feed['count']??null)===count($events)?$events:null;
}
function admin_event_valid_date(mixed $value):bool {
    return is_string($value)&&preg_match('/\A(\d{4})-(\d{2})-(\d{2})\z/',$value,$m)===1&&checkdate((int)$m[2],(int)$m[3],(int)$m[1]);
}
// An offset is required, so the server time zone never decides the instant.
function admin_event_instant(mixed $value):?DateTimeImmutable {
    if(!is_string($value)||preg_match('/\A(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})\z/',$value,$m)!==1||!admin_event_valid_date($m[1]))return null;
    return date_create_immutable($value)?:null;
}
// null: the record is malformed. A closed application does not end the event.
function admin_event_is_upcoming(mixed $event,DateTimeImmutable $now):?bool {
    if(!is_array($event)||!is_string($event['status']??null)||!is_string($event['verification']??null))return null;
    $start=$event['startDate']??null;$end=$event['endDate']??$start;
    if($end==='')$end=$start;
    if(!admin_event_valid_date($start)||!admin_event_valid_date($end)||$end<$start)return null;
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
    if($end<$today||in_array($event['status'],['cancelled','ended'],true))return false;
    if($event['verification']!=='verified'&&!($event['verification']==='needs_review'&&($event['listingRetained']??false)===true))return false;
    // validUntil is the next source review, not the end of a published event.
    $verified=admin_event_instant($event['verifiedAt']??null);
    return $verified ? $verified<=$now : null;
}
// One malformed record makes the upcoming count unknown; the verified total still stands.
function admin_general_event_counts(?array $events,DateTimeImmutable $now):array {
    if($events===null)return ['upcoming'=>null,'total'=>null];
    $states=array_map(fn(mixed $event):?bool=>admin_event_is_upcoming($event,$now),$events);
    return ['upcoming'=>in_array(null,$states,true)?null:count(array_filter($states)),'total'=>count($events)];
}
// Takes domestic_cafe_event_records(). Cafe listings do not expire with their last check.
function admin_cafe_event_counts(array $records,DateTimeImmutable $now):array {
    $events=[];foreach($records as $p)$events[$p['id']]??=$p;
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'));
    return ['upcoming'=>count(array_filter($events,fn(array $p):bool=>cafe_event_period($p,$today)==='upcoming')),'total'=>count($events)];
}
function admin_event_counts(?DateTimeImmutable $now=null,?string $path=null,?array $cafes=null):array {
    $now??=new DateTimeImmutable();
    $general=admin_general_event_counts(admin_event_feed($path??admin_event_feed_path()),$now);
    $cafe=admin_cafe_event_counts($cafes??domestic_cafe_event_records(),$now);
    $sum=fn(string $key):?int=>$general[$key]===null?null:$general[$key]+$cafe[$key];
    return ['all'=>['upcoming'=>$sum('upcoming'),'total'=>$sum('total')],'general'=>$general,'cafe'=>$cafe];
}
function admin_event_summary(?array $counts=null):string {
    ['all'=>$all,'general'=>$general,'cafe'=>$cafe]=$counts??admin_event_counts();
    $count=fn(?int $value):string=>$value===null?'未取得':number_format($value).'件';
    $items=[
        ['イベント登録数','/events.html?period=upcoming',$all['upcoming'],
            '一般 '.$count($general['upcoming']).' ＋ 手話カフェ '.$count($cafe['upcoming']),
            '過去分を含む総数 '.$count($all['total']).'（一般 '.$count($general['total']).'）','event'],
        ['うち手話カフェイベント','/events.html?period=upcoming&kind=cafe',$cafe['upcoming'],
            '開催日が決まった国内の公開分','過去分を含む総数 '.$count($cafe['total']),'cafe-events'],
    ];
    $out='<h2 class="dn-visually-hidden">イベントの登録数</h2><div class="admin-metrics admin-event-counts">';
    foreach($items as [$label,$url,$value,$detail,$total,$icon]) {
        $out.='<a href="'.e($url).'">'.admin_icon($icon).'<span><b>'.e($label).'</b> 開催中・開催予定</span>'
            .($value===null?'<strong class="is-text">未取得</strong>':'<strong>'.number_format($value).'<small>件</small></strong>')
            .'<small><span>'.e($detail).'</span><span>'.e($total).'</span></small></a>';
    }
    return $out.'</div>';
}
