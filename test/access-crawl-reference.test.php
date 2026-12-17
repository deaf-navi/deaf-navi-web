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
unset($snapshot['crawl_reference']);
crawl_check(str_contains(access_crawl_reference_view($snapshot,'2026-12-15','2026-12-17',$now),'未判定'),'Older snapshots remain usable');
file_put_contents($log,$encode($rows)."{bad}\n");
crawl_check(empty(lifetime_build($now)['crawl_reference']['days']),'Incomplete log never publishes a tentative zero or a partial reference');
file_put_contents($log,$encode($rows));
access_visitor_db(true)->exec("DELETE FROM visits WHERE day='2026-12-15'");
crawl_check(!isset(lifetime_build($now)['crawl_reference']['days']['2026-12-15']),'No evidence the visit tracker operated that day means unknown, not no visits');
echo "CRAWL_REFERENCE_OK\n";
