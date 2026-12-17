<?php
declare(strict_types=1);
require_once __DIR__.'/../server/access-lifetime.php';
require_once __DIR__.'/../server/admin-dashboard.php';
require_once __DIR__.'/../server/access-analytics-view.php';

function search_uu_check(bool $ok, string $message): void {
    if (!$ok) throw new RuntimeException($message);
}

$dir=sys_get_temp_dir().'/deafnavi-search-uu-'.bin2hex(random_bytes(8));
mkdir($dir.'/logs',0700,true);
mkdir($dir.'/visitors');
putenv('DEAFNAVI_LOCAL_TEST=1');
putenv('DEAFNAVI_ACCESS_LOG_DIR='.$dir.'/logs');
putenv('DEAFNAVI_VISITOR_DIR='.$dir.'/visitors');
access_visitor_init();
access_visitor_db(true)->exec("UPDATE metadata SET value='2026-10-01T00:00:00+09:00' WHERE key='started_at'");
$ua='Mozilla/5.0 Search fixture';
$at=new DateTimeImmutable('2026-12-15T12:00:00+09:00');
$last=new DateTimeImmutable('2026-12-17T04:30:00+09:00');
$make=static fn(DateTimeImmutable $t,string $ip,string $path='/',string $ref='www.google.com',array $meta=[])=>$meta+[
    'ts'=>$t->getTimestamp(),'status'=>200,'client_kind'=>'human','user_agent'=>$ua,
    'referrer_host'=>$ref,'fetch_dest'=>'document','fetch_mode'=>'navigate','fetch_site'=>'cross-site',
    'request'=>['remote_ip'=>$ip,'uri'=>$path,'host'=>'deafnavi.com','method'=>'GET'],
];
$log=[
    $make($at->modify('-3 days'),'192.0.2.1','/','none-or-invalid',['client_kind'=>'bot']),
    $make($at->modify('-2 days'),'192.0.2.30','/','www.google.com'),
    $make($at->modify('-1 day'),'192.0.2.10','/','none-or-invalid'),
    $make($at,'192.0.2.10','/index.html'),
    $make($at,'192.0.2.10','/'),
    $make($at,'192.0.2.10','/guide.html','www.bing.com'),
    $make($at,'192.0.2.11','/','search.yahoo.co.jp'),
    $make($at,'192.0.2.12','/guide.html'), // No JS visit for the same page.
    $make($at,'192.0.2.12','/','docs.google.com'),
    $make($at,'192.0.2.12','/','evilgoogle.com'),
    $make($at,'192.0.2.12','/','x.com'),
    $make($at,'192.0.2.12','/','deafnavi.com'),
    $make($at,'192.0.2.12','/','www.google.com',['fetch_site'=>'same-origin']),
    $make($at,'192.0.2.12','/','www.google.com',['fetch_dest'=>'empty']),
    $make($at,'192.0.2.12','/','www.google.com',['fetch_mode'=>null]),
    $make($at,'192.0.2.11','/','www.google.com',['client_kind'=>'ai']),
    $make($at,'192.0.2.18','/','www.google.com'), // Daily identity excluded by existing flags.
    $make($at,'192.0.2.11','/','www.google.com',['status'=>404]),
    $make($at->modify('+1 day'),'192.0.2.10'),
    $make($last,'192.0.2.10')
];
foreach ([['192.0.2.10','/'],['192.0.2.10','/guide.html'],['192.0.2.11','/'],['192.0.2.12','/']] as [$ip,$url])
    access_record_visit($url,$ip,$ua,$at);
foreach ([-2,-1,1] as $d) access_record_visit('/','192.0.2.10',$ua,$at->modify(($d>0?'+':'').$d.' day'));
access_record_visit('/','192.0.2.18',$ua,$at);
access_exclude_visitor('192.0.2.18',$ua,'automation',$at);
$logFile=$dir.'/logs/access-v3.log';
$lines=implode("\n",array_map(fn($row)=>json_encode($row,JSON_THROW_ON_ERROR),$log))."\n";
file_put_contents($logFile,$lines);
$s=lifetime_build($last);
$days=$s['search_uu']['days']??[];
search_uu_check(($days['2026-12-15']??null)===['uu'=>2,'source_pv'=>8,'matched_pv'=>4],'Exact search hosts, path equality, cross-site page navigation, request exclusions and same-day deduplication');
search_uu_check($days['2026-12-16']['uu']===1&&!isset($days['2026-12-17']),'Same client may count on a different day; current day is not finalized');
search_uu_check($days['2026-12-14']===['uu'=>0,'source_pv'=>0,'matched_pv'=>0]&&$days['2026-12-13']['source_pv']===1&&$days['2026-12-13']['matched_pv']===0,'A complete zero differs from a recognized source with no matching visit');
search_uu_check(!preg_match('/192\.0\.2|Search fixture|guide\.html|[a-f0-9]{64}/',json_encode($s['search_uu'])),'New snapshot stores counts, not visitor identities or paths');
$panel=access_search_uu_view($days,'2026-12-15','2026-12-16',$last);
search_uu_check(str_contains($panel,'3人日')&&str_contains($panel,'日ごとの合計'),'Multiday result is explicitly a sum of person-days');
$panel=access_search_uu_view($days,'2026-12-15','2026-12-15',$last);
search_uu_check(str_contains($panel,'2人（推定・確認分）')&&!str_contains($panel,'人日'),'Single-day result is estimated visitors');
search_uu_check(str_contains(access_search_uu_view($days,'2026-12-13','2026-12-13',$last),'未照合')&&str_contains(access_search_uu_view($days,'2026-12-17','2026-12-17',$last),'未判定'),'An unmatched or unfinished result is never labeled zero people');

$options=['from'=>'2026-12-15','to'=>'2026-12-15','start'=>$at->setTime(0,0)->getTimestamp(),'end'=>$at->setTime(0,0)->getTimestamp()+86400,
    'mode'=>'views','content'=>'guide','client'=>'human','group'=>'all','traffic'=>'all','status'=>'','q'=>'/guide','match'=>'prefix','page'=>1,'limit'=>5];
$report=access_report($options);
search_uu_check(($report['search_uu']['days']['2026-12-15']??null)===['uu'=>1,'source_pv'=>2,'matched_pv'=>1],'Live details respect selected URL and content filters');
file_put_contents($logFile,$lines."{bad}\n");
search_uu_check(empty(lifetime_build($last)['search_uu']['days']),'Incomplete logs do not publish a zero or reliable full result');
search_uu_check(access_search_uu_days('broken','legacy')===[]&&access_search_uu_day(['2026-12-15'=>['uu'=>0,'source_pv'=>1,'matched_pv'=>1]],'2026-12-15')===null,'A malformed optional aggregate cannot break or present a false zero in the existing dashboard');
echo "SEARCH_UU_OK\n";
