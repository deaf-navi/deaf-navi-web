<?php
declare(strict_types=1);
require_once __DIR__.'/../server/access-lifetime.php';
require_once __DIR__.'/../server/access-lifetime-view.php';
require_once __DIR__.'/../server/access-analytics-view.php';

function lifetime_check(bool $ok,string $message): void {
    if (!$ok) throw new RuntimeException($message);
}

function archive_fixture(string $root,string $name,string $bytes,array $meta): string {
    $dir=$root.'/archive/2025-H2';
    if (!is_dir($dir)) mkdir($dir,0700,true);
    $base=$dir.'/'.$name;
    file_put_contents($base.'.gz',gzencode($bytes));
    file_put_contents($base.'.json',json_encode($meta+['verified'=>true,'bytes'=>strlen($bytes),'sha256'=>hash('sha256',$bytes)]));
    return $base;
}

$dir=sys_get_temp_dir().'/deafnavi-lifetime-'.bin2hex(random_bytes(8));
$logs=$dir.'/logs';
$visitors=$dir.'/visitors';
mkdir($logs,0700,true);
mkdir($visitors);
putenv('DEAFNAVI_LOCAL_TEST=1');
putenv('DEAFNAVI_ACCESS_LOG_DIR='.$logs);
putenv('DEAFNAVI_VISITOR_DIR='.$visitors);
access_visitor_init();

$at=new DateTimeImmutable('2025-07-01T00:00:00+09:00');
$ua='Mozilla/5.0 Fixture';
$ip='192.0.2.15';
$record=['ts'=>$at->getTimestamp(),'status'=>200,'client_kind'=>'human','request'=>['uri'=>'/','host'=>'deafnavi.com','method'=>'GET']];
$excluded=$record;
$excluded['request']['remote_ip']=$ip;
$excluded['user_agent']=$ua;
[$day,$id]=access_visitor_identity($ip,$ua,$at);
archive_fixture($visitors,'excluded-visitors-'.$day.'.jsonl',json_encode(['day'=>$day,'visitor'=>$id,'reason'=>'ai'])."\n",['day'=>$day]);
$old=$record;
$old['ts']--;
$old['status']=304;
$name='access-v2-2025-07-01T01-00-00-time.log';
$oldBytes=json_encode($old)."\n".json_encode($excluded)."\n";
$archive=archive_fixture($logs,$name,$oldBytes,['source'=>$name]);
file_put_contents($logs.'/'.$name,$oldBytes);
file_put_contents($logs.'/access-v3.log',json_encode($record)."\n".json_encode(array_replace($record,['status'=>500]))."\n{bad}\n".'{"ts":');
lifetime_publish();
$snapshot=$visitors.'/lifetime.json';
$expected=file_get_contents($snapshot);
$r=json_decode($expected,true,16,JSON_THROW_ON_ERROR);
$jst=new DateTimeZone('Asia/Tokyo');
$today=new DateTimeImmutable('2025-07-01',$jst);
$whole=access_period_report($r,'lifetime',$today);
lifetime_check($r['version']===3 && $whole['traffic']===['normal'=>3,'error'=>1,'probe'=>0,'guarded'=>0],'Traffic classes partition requests');
$oldDaily=['version'=>2]+$r;
file_put_contents($snapshot,json_encode($oldDaily));
lifetime_check(access_lifetime_snapshot()===$oldDaily && access_period_report($oldDaily,'lifetime',$today)['traffic']===null,'Older daily snapshots have unknown traffic counts');
$invalidCounts=$r;
$invalidCounts['days']['2025-07-01']['probe']++;
file_put_contents($snapshot,json_encode($invalidCounts));
lifetime_check(access_lifetime_snapshot()===null,'Reject inconsistent classification totals');
lifetime_check($whole['months']===['2025-07'=>['views'=>1,'requests'=>3,'4xx'=>0,'5xx'=>1],'2025-06'=>['views'=>1,'requests'=>1,'4xx'=>0,'5xx'=>0]],'Archived exclusions, duplicate sources and JST boundary');
$legacy=['version'=>1,'months'=>$whole['months']]+$r;
unset($legacy['days']);
file_put_contents($snapshot,json_encode($legacy));
lifetime_check(access_lifetime_snapshot()===$legacy && access_period_report($legacy,'lifetime',$today)['total']===$whole['total'],'Version 1 remains available until the next successful build');
$broken=['days'=>['2025-02-31'=>$r['days']['2025-07-01']]]+$r;
file_put_contents($snapshot,json_encode($broken));
lifetime_check(access_lifetime_snapshot($problem)===null && $problem!=='','Broken snapshot is unavailable, not zero');
file_put_contents($snapshot,$expected);
$month=access_period_report($r,'1m',$today);
lifetime_check($month['total']['requests']===1 && $month['missing']===29,'Exclude today and distinguish days without records');
$monthSeries=access_period_daily_series($month);
lifetime_check(count($monthSeries)===30 && $monthSeries['2025-06-30']===1 && $monthSeries['2025-06-01']===null,'Chart covers every selected date, preserving missing days');
$dailyFixture=['version'=>2,'days'=>[
    '2026-11-09'=>['views'=>0,'requests'=>5,'4xx'=>0,'5xx'=>0],
    '2026-11-18'=>['views'=>1293,'requests'=>7130,'4xx'=>370,'5xx'=>0],
    '2026-12-07'=>['views'=>201,'requests'=>4689,'4xx'=>673,'5xx'=>1],
    '2026-12-09'=>['views'=>999,'requests'=>999,'4xx'=>0,'5xx'=>0]
]];
foreach (['1m'=>30,'3m'=>91,'6m'=>183,'12m'=>365] as $period=>$length) {
    $periodReport=access_period_report($dailyFixture,$period,new DateTimeImmutable('2026-12-09',$jst));
    $series=access_period_daily_series($periodReport);
    lifetime_check(count($series)===$length && array_sum($series)===$periodReport['total']['views'],'Chart dates and total match selected period '.$period);
    lifetime_check($series['2026-11-09']===0 && $series['2026-12-08']===null && !array_key_exists('2026-12-09',$series),'Measured zero, stale snapshot and today remain distinct '.$period);
    $chart=access_period_daily_chart($periodReport);
    lifetime_check(substr_count($chart,'<title>')===$length && str_contains($chart,'2026-11-18：1,293件') && str_contains($chart,'2026-12-08：未取得'),'Each bar exposes the correct date/count and links to its table row '.$period);
    lifetime_check(!str_contains($chart,'period=') && !str_contains($chart,'tab=requests'),'Chart links never reset the selected period or imply raw-log retention '.$period);
}
$emptyPeriod=access_period_report($dailyFixture,'1m',new DateTimeImmutable('2025-01-01',$jst));
lifetime_check(!str_contains(access_period_daily_chart($emptyPeriod),'<svg') && str_contains(access_period_daily_chart($emptyPeriod),'0件という意味ではありません'),'Empty period is not a zero chart');
lifetime_check(access_period_daily_chart($whole)==='','Lifetime keeps its existing monthly view');
foreach (['1m'=>'2024-02-29','3m'=>'2023-12-31','6m'=>'2023-09-30','12m'=>'2023-03-31'] as $period=>$start) {
    $periodReport=access_period_report($r,$period,new DateTimeImmutable('2024-03-31',$jst));
    lifetime_check($periodReport['from']===$start && $periodReport['to']==='2024-03-30' && !$periodReport['months'],'Calendar boundary and unavailable range');
}
lifetime_check($r['invalid']===1 && !str_contains($expected,$ip) && !str_contains($expected,$id),'Partial quality and private aggregate');
unlink($logs.'/'.$name);
lifetime_publish();
$expected=file_get_contents($snapshot);
lifetime_check(json_decode($expected,true)['days']===$r['days'],'Retention and rebuild produce identical totals');

// Previously recorded human pages must use the current classifier in saved charts too.
$indexerRecord=array_replace($record,['ts'=>strtotime('2026-11-18T15:00:00+09:00'),'user_agent'=>'Mozilla/5.0 PageIndexer/1.0']);
$readerRecord=array_replace($indexerRecord,['user_agent'=>'Mozilla/5.0 RealReader']);
$indexerFixture=json_encode($indexerRecord)."\n".json_encode($readerRecord)."\n";
file_put_contents($logs.'/access-v3.log',$indexerFixture);
lifetime_publish();
$expected=file_get_contents($snapshot);
$reclassified=json_decode($expected,true);
lifetime_check($reclassified['days']['2026-11-18']['views']===1 && $reclassified['days']['2026-11-18']['requests']===2,'Indexer excluded from PV but retained in request totals');
lifetime_check(file_get_contents($logs.'/access-v3.log')===$indexerFixture,'Reclassification leaves raw logs intact');
foreach (['1m','3m'] as $period) {
    $reclassifiedPeriod=access_period_report($reclassified,$period,new DateTimeImmutable('2026-12-10',$jst));
    lifetime_check(access_period_daily_series($reclassifiedPeriod)['2026-11-18']===1,'Corrected daily value reaches period chart '.$period);
}

foreach (['bad-checksum','missing-archive'] as $failure) {
    if ($failure==='bad-checksum') file_put_contents($archive.'.gz',gzencode(json_encode($record)."\n"));
    else unlink($archive.'.gz');
    $failed=false;
    try { lifetime_publish(); }
    catch (RuntimeException) { $failed=true; }
    lifetime_check($failed && file_get_contents($snapshot)===$expected,'Keep last report on '.$failure);
}
echo "LIFETIME_OK\n";
