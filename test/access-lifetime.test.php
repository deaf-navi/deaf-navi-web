<?php
declare(strict_types=1);
require_once __DIR__.'/../server/access-lifetime.php';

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
lifetime_check($r['months']===['2025-07'=>['views'=>1,'requests'=>3,'4xx'=>0,'5xx'=>1],'2025-06'=>['views'=>1,'requests'=>1,'4xx'=>0,'5xx'=>0]],'Archived exclusions, duplicate sources and JST boundary');
lifetime_check($r['invalid']===1 && !str_contains($expected,$ip) && !str_contains($expected,$id),'Partial quality and private aggregate');
unlink($logs.'/'.$name);
lifetime_publish();
$expected=file_get_contents($snapshot);
lifetime_check(json_decode($expected,true)['months']===$r['months'],'Retention and rebuild produce identical totals');

foreach (['bad-checksum','missing-archive'] as $failure) {
    if ($failure==='bad-checksum') file_put_contents($archive.'.gz',gzencode(json_encode($record)."\n"));
    else unlink($archive.'.gz');
    $failed=false;
    try { lifetime_publish(); }
    catch (RuntimeException) { $failed=true; }
    lifetime_check($failed && file_get_contents($snapshot)===$expected,'Keep last report on '.$failure);
}
echo "LIFETIME_OK\n";
