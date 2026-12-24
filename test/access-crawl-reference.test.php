<?php
declare(strict_types=1);
require_once __DIR__.'/../server/access-lifetime.php';
require_once __DIR__.'/../server/admin-dashboard.php';
require_once __DIR__.'/../server/access-analytics-view.php';

function crawl_check(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}

$fixture=sys_get_temp_dir().'/deafnavi-crawl-reference-'.bin2hex(random_bytes(8));
mkdir($fixture,0700,true);
mkdir($fixture.'/visitors');
mkdir($fixture.'/logs');
putenv('DEAFNAVI_LOCAL_TEST=1');
putenv('DEAFNAVI_ACCESS_LOG_DIR='.$fixture.'/logs');
putenv('DEAFNAVI_VISITOR_DIR='.$fixture.'/visitors');
access_visitor_init();
access_visitor_db(true)->exec("UPDATE metadata SET value='2026-11-01T00:00:00+09:00' WHERE key='started_at'");
$now=new DateTimeImmutable('2026-12-17T04:30:00+09:00');
$at=new DateTimeImmutable('2026-12-15T19:00:00+09:00');
$ua='Mozilla/5.0 Fixture private browsing';
$paths=['/','/events.html','/guide.html','/otomado/','/about.html','/connect/','/connect/sign-cafe/',
    '/connect/sign-cafe/events/','/connect/sign-cafe/overseas/','/deaf-navi-world-jp.html','/news/support/','/guide/life/'];
$make=static fn(float $ts, string $ip, string $path, array $extra=[])=>$extra+[
    'ts'=>$ts,'status'=>200,'client_kind'=>'human','user_agent'=>$ua,
    'referrer_host'=>'none-or-invalid','fetch_dest'=>'unknown','fetch_mode'=>'unknown','fetch_user'=>'absent','purpose'=>'none',
    'request'=>['remote_ip'=>$ip,'uri'=>$path,'host'=>'deafnavi.com','method'=>'GET'],
];
$rows=[
    $make($at->setTime(0,0)->getTimestamp()-1,'192.0.2.90','/',['client_kind'=>'bot']),
    $make($now->setTime(0,0)->getTimestamp()+1,'192.0.2.90','/',['client_kind'=>'bot']),
];
$cases=[
    ['192.0.2.10',60,12,[],0],
    ['192.0.2.11',65,12,[],0], // JS confirmation for this daily identity.
    ['192.0.2.12',65,12,['fetch_dest'=>'document','fetch_mode'=>'navigate','fetch_user'=>'activated'],0],
    ['192.0.2.13',59,12,[],0],
    ['192.0.2.14',70,2,[],0], // Private-browser reloads.
    ['192.0.2.15',65,12,['referrer_host'=>'www.google.com'],0],
    ['192.0.2.16',65,12,['user_agent'=>'GPTBot','client_kind'=>'ai'],0],
    ['192.0.2.17',60,12,[],20], // Slow, despite no Referrer / JS.
];
$expectedPv=1;
foreach ($cases as [$ip,$count,$distinct,$extra,$gap]) {
    if (!$extra || !isset($extra['client_kind'])) $expectedPv+=$count;
    for ($i=0;$i<$count;$i++) $rows[]=$make($at->getTimestamp()+$i*($gap?:1),$ip,$paths[$i%$distinct],$extra);
}
$rows[]=$make($at->getTimestamp()+1800,'192.0.2.10','/'); // Same connection, outside the window.
$rows[]=$make($at->modify('+1 day')->getTimestamp(),'192.0.2.11','/',['fetch_dest'=>null]);
$rows[]=$make($now->getTimestamp(),'192.0.2.10','/'); // Current day is not assessed.
access_record_visit('/','192.0.2.11',$ua,$at);
access_record_visit('/','192.0.2.11',$ua,$at->modify('+1 day'));
$log=$fixture.'/logs/access-v3.log';
$encode=static fn(array $rows)=>implode("\n",array_map(fn($r)=>json_encode($r,JSON_THROW_ON_ERROR),$rows))."\n";
file_put_contents($log,$encode(array_reverse($rows))); // Log rotation/order is not a signal.
$snapshot=lifetime_build($now);
crawl_check(($snapshot['crawl_reference']['days']['2026-12-15']??null)===60,'Add an independent count of only the qualified window');
crawl_check($snapshot['days']['2026-12-15']['views']===$expectedPv && $snapshot['days']['2026-12-15']['requests']===count($rows)-4,'Existing measurements remain unchanged');
crawl_check(!isset($snapshot['crawl_reference']['days']['2026-12-16'])&&!isset($snapshot['crawl_reference']['days']['2026-12-17']),'Missing headers and today do not become zero');
crawl_check(!preg_match('/192\.0\.2|Fixture private|sign-cafe|[a-f0-9]{64}/',json_encode($snapshot['crawl_reference'])),'New aggregate contains no identities, addresses, user agents or paths');
$panel=access_crawl_reference_view($snapshot,'2026-12-15','2026-12-17',$now);
crawl_check(str_contains($panel,'自動巡回疑い')&&str_contains($panel,'参考PV')&&str_contains($panel,'未判定'),'Panel distinguishes existing PV, flagged counts, reference PV and unavailable days');
crawl_check(str_contains($panel,'<td class="aa-number">60</td>')&&str_contains($panel,'<td class="aa-number">'.number_format($expectedPv-60).'</td>'),'Panel renders unchanged and comparison counts');
$range=['from'=>'2026-12-15','to'=>'2026-12-17'];
crawl_check(access_reference_series($snapshot,$range,$now)===['2026-12-15'=>$expectedPv-60,'2026-12-16'=>null,'2026-12-17'=>null],'Chart and table share the same confirmed days');
$bad=$snapshot;
$bad['crawl_reference']['days']['2026-12-15']=$expectedPv+1;
crawl_check(access_reference_series($bad,$range,$now)['2026-12-15']===null,'Bad subtraction is not a measured zero');
$bad['crawl_reference']['days']['2026-12-15']=$expectedPv;
crawl_check(access_reference_series($bad,$range,$now)['2026-12-15']===0,'Fully discounted traffic is a measured zero');
$bad['crawl_reference']['rule']='obsolete';
crawl_check(access_reference_series($bad,$range,$now)['2026-12-15']===null,'Unsupported rule stays unassessed');
$yesterday=(new DateTimeImmutable('yesterday',new DateTimeZone('Asia/Tokyo')));
$dates=[];
foreach ([170,312,438,347,664,2383,487,451,1027,1078,682,766,23263,8114] as $i=>$pv) {
    $day=$yesterday->modify('-'.(13-$i).' days')->format('Y-m-d');
    $dates[]=$day;
    $pair['days'][$day]['views']=$pv;
    $pair['crawl_reference']['days'][$day]=[4=>356,5=>1836,12=>22699,13=>7329][$i]??0;
}
$pair['crawl_reference']['rule']=ACCESS_CRAWL_REFERENCE_RULE;
$opts=['from'=>$dates[7],'to'=>$dates[13],'compare'=>'previous'];
$trend=access_trend($opts,['partial'=>true,'days'=>[$dates[12]=>23263]],[],$pair);
crawl_check(substr_count($trend,'class="admin-chart-bar"')===14 && !str_contains($trend,'admin-chart-unknown'),'Both weeks survive interrupted live scans');
foreach ([170,312,438,347,308,547,487,451,1027,1078,682,766,564,785] as $i=>$n)
    crawl_check(str_contains($trend,'<title>'.$dates[$i].'：'.number_format($n).'件</title>'),'Corrected daily bar '.$i);
crawl_check(!str_contains($trend,'>30,000<') && !str_contains($trend,'：23,263件'),'Raw peaks cannot distort the shared chart scale');
crawl_check(str_contains($trend,'5,353件') && str_contains($trend,'2,609件'),'Both totals match the bars');
$period=access_period_daily_chart($opts+['days'=>$pair['days']],access_reference_series($pair,$opts,new DateTimeImmutable()));
crawl_check(substr_count($period,'class="admin-chart-bar"')===7 && str_contains($period,$dates[12].'：564件') && !str_contains($period,'23,263件'),'Long-period chart uses the same adjusted figures');
unset($snapshot['crawl_reference']);
crawl_check(str_contains(access_crawl_reference_view($snapshot,'2026-12-15','2026-12-17',$now),'未判定'),'Older snapshots remain usable');
file_put_contents($log,$encode($rows)."{bad}\n");
crawl_check(empty(lifetime_build($now)['crawl_reference']['days']),'Incomplete log never publishes a tentative zero or a partial reference');
file_put_contents($log,$encode($rows));
access_visitor_db(true)->exec("DELETE FROM visits WHERE day='2026-12-15'");
crawl_check(!isset(lifetime_build($now)['crawl_reference']['days']['2026-12-15']),'No evidence the visit tracker operated that day means unknown, not no visits');

// A sustained site-internal crawl is different from a burst of reloads.
$ten=array_fill(0,10,30);
crawl_check(count(crawl_sustained_minutes($ten,[0=>3]))===10,'300 views, <=1% notifications');
crawl_check(!crawl_sustained_minutes($ten,[0=>4]),'More than one percent notified');
crawl_check(!crawl_sustained_minutes([0=>29]+$ten,[]),'299 is below threshold');
crawl_check(!crawl_sustained_minutes(array_fill(0,7,100),[]),'Short bursts are not sustained');
crawl_check(!crawl_sustained_minutes(array_fill(0,5,50)+array_fill(20,5,60),[]),'Idle gaps split windows');
crawl_check(count(crawl_sustained_minutes([10=>1]+$ten,[]))===10,'An isolated visit after a crawl stays counted');

$old=$at->modify('-30 days');
$t=$old->getTimestamp();
access_record_visit('/','192.0.2.90',$ua,$old);
$nav=['referrer_host'=>'deafnavi.com','fetch_dest'=>'document','fetch_mode'=>'navigate','fetch_user'=>'activated'];
$post=static function(int $ts,string $ip)use($make){
    $r=$make($ts,$ip,'/_access/visit',['status'=>204]);
    $r['request']['method']='POST';
    return $r;
};
$rows=[$make($t-86400,'192.0.2.90','/',['client_kind'=>'bot']),$make($t+86400,'192.0.2.90','/',['client_kind'=>'bot'])];
for($i=0;$i<22699;$i++)$rows[]=$make($t+$i*0.63,'192.0.2.20',$paths[$i%2?6:8],$nav);
$rows[]=$make($t-3600,'192.0.2.20','/',$nav);
for($i=0;$i<300;$i++){
    $rows[]=$make($t+$i*2,'192.0.2.21',$paths[$i%12]); // Both rules apply.
    $rows[]=$make($t+$i*2,'192.0.2.22',$paths[6],$nav);
    $rows[]=$make($t+$i*2,'192.0.2.23',$paths[6],$nav+['user_agent'=>'PageIndexer/1.0']);
}
file_put_contents($log,$encode($rows));
crawl_check(!isset(lifetime_build($now)['crawl_reference']['days']['2026-11-15']),'No successful POSTs in log despite DB rows: skip rate finding');
for ($i=0;$i<4;$i++) $rows[]=$post($t+40*$i,'192.0.2.22');
$rows[]=$post($t+5,'192.0.2.20');
file_put_contents($log,$encode(array_reverse($rows)));
$report=lifetime_build($now);
$suspected=$report['crawl_reference']['days']['2026-11-15']??null;
crawl_check($suspected===22699+300,'Detect large internal crawl and count overlapping criteria only once');
crawl_check($report['days']['2026-11-15']['views']-$suspected===301,'Notified browsing, isolated visits and bot exclusions');
crawl_check(str_contains(access_crawl_reference_view($report,'2026-11-15','2026-11-15',$now),'22,999'),'History beyond 14 days in selected range');
crawl_check(!preg_match('/192\.0\.2|Fixture private|sign-cafe|[a-f0-9]{64}/',json_encode($report['crawl_reference'])),'Only aggregate integers published after backfill');
echo "CRAWL_REFERENCE_OK\n";

$state=[];
$tick=600000;
for ($minute=0;$minute<10;$minute++) {
    for ($i=0;$i<30;$i++) crawl_check(!cafe_check_transition($state,'get',$tick+$minute*60+$i),'No challenge before enough completed minutes');
    if ($minute<3) cafe_check_transition($state,'notice',$tick+$minute*60+35);
}
$gate=cafe_check_transition($state,'get',$tick+600);
crawl_check($gate['wait']===3 && isset($gate['token']),'Confirmed sustained request threshold');
crawl_check(isset(cafe_check_transition($state,'answer',$tick+601,$gate['token'])['token']),'Short wait enforced without JavaScript');
crawl_check(empty(cafe_check_transition($state,'answer',$tick+604,'invalid')['confirmed']),'Incorrect response does not reset');
crawl_check(!empty(cafe_check_transition($state,'answer',$tick+604,$gate['token'])['confirmed']),'Manual continuation');
crawl_check(empty(cafe_check_transition($state,'answer',$tick+605,$gate['token'])['confirmed']),'No replay');
crawl_check(!cafe_check_transition($state,'get',$tick+606),'Normal return to the list');
$state=['issued'=>$tick,'token'=>'old'];
crawl_check(!cafe_check_transition($state,'get',$tick+600),'Automatic expiry after ten minutes');
$state=['issued'=>$tick,'token'=>'old','until'=>$tick+900];
$renew=cafe_check_transition($state,'get',$tick+600);
crawl_check(isset($renew['token']) && $renew['token']!=='old','Continued traffic renews the check after expiry');
$state=['views'=>array_fill(10000,10,30),'posts'=>[10000=>4]];
crawl_check(!cafe_check_transition($state,'get',$tick+600),'Normal notification rate avoids the check');
echo "CAFE_BROWSE_CHECK_OK\n";
