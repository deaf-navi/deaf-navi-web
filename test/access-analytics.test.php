<?php
declare(strict_types=1);
// Synthetic data only. Never reads production logs or uses a real visitor identity.
$dir=sys_get_temp_dir().'/dn-analytics-'.bin2hex(random_bytes(6));
mkdir($dir); mkdir($dir.'/logs'); mkdir($dir.'/visitors');
putenv('DEAFNAVI_LOCAL_TEST=1'); putenv('DEAFNAVI_DATA_DIR='.$dir);
putenv('DEAFNAVI_ACCESS_LOG_DIR='.$dir.'/logs'); putenv('DEAFNAVI_VISITOR_DIR='.$dir.'/visitors');
require __DIR__.'/../server/core.php';
require __DIR__.'/../server/admin-dashboard.php';
require __DIR__.'/../server/access-logs.php';
require_once __DIR__.'/../server/access-analytics-view.php';
$n=0;
function check(bool $value,string $message):void {global $n;if(!$value)throw new RuntimeException($message);$n++;}
check(access_content('/connect/sign-circle/area/nara/')==='circles','prefecture directory');
check(access_content('/connect/sign-circle/area/osaka/page/2/index.html')==='circles','paginated directory');
check(access_content('/connect/sign-circle/area/unknown/')===null,'unknown circle page');
check(access_content('/connect/sign-circle/area/osaka/page/999/')===null,'missing circle page');
// Count seeks instead of depending on the speed or cache state of the CI disk.
class AnalyticsLogStream {
    public $context;
    public static string $data;
    public static int $seeks=0;
    private int $pos=0;
    public function stream_open($path,$mode,$options,&$opened):bool {return true;}
    public function stream_stat():array {return ['size'=>strlen(self::$data)];}
    public function stream_read($length):string {
        $part=substr(self::$data,$this->pos,$length);
        $this->pos+=strlen($part);
        return $part;
    }
    public function stream_eof():bool {return $this->pos>=strlen(self::$data);}
    public function stream_tell():int {return $this->pos;}
    public function stream_seek($offset,$whence):bool {
        self::$seeks++;
        $this->pos=match($whence){SEEK_END=>strlen(self::$data)+$offset,SEEK_CUR=>$this->pos+$offset,default=>$offset};
        return true;
    }
}
stream_wrapper_register('analyticsfixture',AnalyticsLogStream::class);

// The traffic purpose and HTTP response remain independent, including errors on suspected probes.
function traffic_fixture(string $path, int $status, array $extra=[]): array {
    return access_entry(json_encode($extra+['ts'=>1700000000,'status'=>$status,'request'=>['host'=>'deafnavi.com','uri'=>$path,'method'=>'GET']]));
}
foreach ([['/',200,'normal'],['/events/no-entry/',404,'error'],['/wp-admin/',404,'probe'],['/.git/HEAD',200,'probe'],
    ['/stories/wordpress-news/',200,'normal'],['/.well-known/security.txt',200,'normal'],['/wp-admin-news/',404,'error'],
    ['/stories/wp-admin/',200,'normal'],['/events/alpha/',503,'error']] as [$path,$status,$group]) {
    check(traffic_fixture($path,$status)['traffic']===$group,'Traffic grouping: '.$path);
}
$probe=traffic_fixture('/wp-login.php',503);
check($probe['traffic']==='probe' && !$probe['guarded'],'A historical path match never proves rejection');
check(traffic_fixture('/wp-admin/',404,['traffic_guard'=>'unused-path-v1'])['guarded'],'Edge decision is recorded separately');
check(in_array('@unused_software path_regexp unused_software '.ACCESS_GUARD_PATTERN,file(__DIR__.'/../deploy/deafnavi-traffic-guard.caddy',FILE_IGNORE_NEW_LINES),true),'Edge and historical path rules agree');
$fixtureOptions=['start'=>0,'end'=>1800000000,'q'=>'','mode'=>'requests','group'=>'all','status'=>'5xx','traffic'=>'all'];
$counts=access_report_empty();
check(access_aggregate_row($counts,$probe,$fixtureOptions),'All 5xx includes suspected probes');
check(!access_aggregate_row($counts,$probe,['status'=>'404']+$fixtureOptions),'404 filter is exact');
check(access_aggregate_row($counts,$probe,['traffic'=>'probe_review']+$fixtureOptions),'Unexpected probe response visible');
$internal=traffic_fixture('/missing/',404,['referrer_host'=>'deafnavi.com']);
check(access_aggregate_row($counts,$internal,['status'=>'404','traffic'=>'internal404']+$fixtureOptions),'Internal 404 selected');
check(!access_aggregate_row($counts,traffic_fixture('/missing/',404),['status'=>'404','traffic'=>'internal404']+$fixtureOptions),'Unrecorded referrer is not internal');

$records=[];
for($i=0;$i<9000;$i++) $records[]=$i.' '.str_repeat('x',600);
AnalyticsLogStream::$data=implode("\n",$records)."\n\nunfinished";
$fixture=fopen('analyticsfixture://log','rb');
stream_set_chunk_size($fixture,65536);
$reader=access_reverse_lines($fixture);
check(iterator_to_array($reader,false)===array_reverse($records)&&!$reader->getReturn(),'multi-window scan preserves newest-first order, split lines and partial tail');
check(AnalyticsLogStream::$seeks<10,'weekly rotation should need only a few sequential read windows');
fclose($fixture);
stream_wrapper_unregister('analyticsfixture');
unset($records, $reader);
function row(string $path,float $ts,int $status=200,array $extra=[]):string {
    return json_encode(array_replace_recursive(['ts'=>$ts,'request'=>['host'=>'deafnavi.com','method'=>'GET','uri'=>$path],
        'status'=>$status,'client_kind'=>'human','duration'=>.01,'referrer_host'=>'www.Google.co.jp.',
        'user_agent'=>'Mozilla/5.0 (iPhone; Mobile) Fixture'], $extra),JSON_THROW_ON_ERROR);
}
$from=new DateTimeImmutable('2026-10-20',new DateTimeZone('Asia/Tokyo'));
$start=$from->getTimestamp();
$o=['from'=>'2026-10-20','to'=>'2026-10-20','start'=>$start,'end'=>$start+86400,'mode'=>'views','content'=>'all','group'=>'all','client'=>'human','status'=>'','q'=>'','page'=>1,'limit'=>25,'compare'=>'previous'];
$lines=[row('/', $start-86401),row('/', $start-86400),row('/about.html',$start-1),
    row('/', $start),row('/about.html',$start+2,304),row('/about.html',$start+3,404),row('/about.html',$start+4,500),
    row('/news/support/',$start+5,200,['referrer_host'=>'none-or-invalid']),
    row('/news/accessibility/',$start+6,200,['referrer_host'=>'deafnavi.com']),
    row('/about.html',$start+7,200,['client_kind'=>'ai']),row('/', $start+86400)];
file_put_contents($dir.'/logs/access.log',implode("\n",$lines)."\n");
$r=access_report($o);
$_GET=['limit'=>'25','page'=>'101'];
check(access_options()['page']===101,'25-row history can reach beyond page 100');
$_GET=['limit'=>'25','page'=>'401'];
check(access_options()['page']===400,'history stays bounded to 10000 rows');
$_GET=[];
check(access_csv_rows($o,$r,['available'=>false])[3][1]==='group','CSV preserves request group condition');
check($r['total']===4&&$r['pages']===4,'200/304 eligible views share one definition');
check($r['previous']['total']===2,'same-day-count preceding comparison and JST boundaries');
check($r['channels']['search']===2&&$r['channels']['unattributed']===1&&$r['channels']['internal']===1,'request referrers distinguish unavailable vs internal');
check($r['devices']['mobile']===4&&$r['hours'][0]===4&&$r['weekdays'][2]===4,'device/time dimensions use matching rows only');
check(access_comparison_state($o,$r,$r['previous'],new DateTimeImmutable('2026-10-25',new DateTimeZone('Asia/Tokyo')))['available'],'completed periods with observed boundaries compare');
$error=access_report(array_replace($o,['mode'=>'requests','content'=>'about','status'=>'5xx']));
check($error['total']===1&&$error['errors']===1,'content filter does not discard failed requests');
check(access_delta(2,0,true)['percent']===null&&access_delta(2,0,true)['difference']===2,'zero denominator is not infinity');
check(access_delta(2,1,false)['difference']===null,'incomplete comparisons remain unknown');
$legacy=$r;$legacy['channels']=array_fill_keys(array_keys(ACCESS_CHANNELS),0);$legacy['channels']['unrecorded']=$legacy['total'];
check(!access_referrer_coverage($legacy)['available'],'all legacy referrers are unmeasured, not zero');
$mixed=$r;$mixed['channels']['search']--;$mixed['channels']['unrecorded']=1;
check(access_referrer_coverage($mixed)['partial']&&access_referrer_coverage($mixed)['recorded']===3,'partial referrer coverage counts known records');
$priorLegacy=$r;$priorLegacy['previous']=$legacy;
$sourceHtml=access_sources($o,$priorLegacy,[],['available'=>true,'from'=>'2026-10-19']);
check(str_contains($sourceHtml,'未取得の記録があるため')&&!str_contains($sourceHtml,'前期間0件'),'legacy previous period cannot fabricate referrer growth');
$legacyCsv=access_csv_rows($o,$legacy,['available'=>false]);
$searchCsv=array_values(array_filter($legacyCsv,fn($v)=>$v[0]==='request_referrers'&&$v[1]==='search'))[0];
check($searchCsv[2]==='UNKNOWN'&&$searchCsv[6]==='unavailable','CSV referrers before measurement are UNKNOWN');
$mixedCsv=access_csv_rows($o,$mixed,['available'=>false]);
$searchCsv=array_values(array_filter($mixedCsv,fn($v)=>$v[0]==='request_referrers'&&$v[1]==='search'))[0];
check($searchCsv[2]==='1'&&$searchCsv[6]==='referrer_records_partial','CSV marks counts from partial referrer records');
check(access_report(array_replace($o,['q'=>'/','match'=>'exact']))['total']===1,'exact root filter does not match every page');
check(access_report(array_replace($o,['q'=>'/news/','match'=>'prefix']))['total']===2,'prefix path filter matches only its subtree');
check(access_referrer('evilgoogle.com')['channel']==='referral','domain suffix boundary');
check(access_referrer('news.instagram.com')['channel']==='social','social subdomain');
check(access_referrer(null)['channel']==='unrecorded'&&access_referrer('none-or-invalid')['channel']==='unattributed','legacy absence is not a known direct visit');
check(access_referrer('https://secret.example/?token=secret')['host']===null,'reject full referrer URLs');
check(access_device('Mozilla/5.0 (iPad)')==='tablet'&&access_device(null)==='unknown','missing UA not a desktop');
check(access_csv_cell('=1+1')==="'=1+1"&&access_csv_cell("\t@SUM(1)")[0]==="'",'CSV formula safety');
$series=access_chart_series($o,[],$start-86400,false);
check($series['2026-10-20']===null,'unscanned missing day not zero');
file_put_contents($dir.'/logs/access.log',"not-json\n",FILE_APPEND);
$broken=access_report($o);
check($broken['invalid']===1&&!access_comparison_state($o,$broken,$broken['previous'])['available'],'malformed record suppresses exact change');
$limited=array_replace($r,['partial'=>true,'reasons'=>['time-limit'=>true]]);
$reason=access_comparison_state($o,$limited,$r['previous'])['reason'];
check(str_contains($reason,'約4秒')&&!str_contains($reason,'形式不明'),'a timeout reports its actual cause without implying malformed records');
$unsafe=access_entry(row("/\x01invalid",$start+12));
check($unsafe!==null&&$unsafe['unsafe_path']&&access_exclusion($unsafe)==='probe'&&!str_contains(json_encode($unsafe),'invalid\\u0001'),'unsafe path is explicitly excluded with redacted display');
file_put_contents($dir.'/logs/access.log',implode("\n",$lines)."\n");
file_put_contents($dir.'/logs/access-v3-2026-10-19T01-00-00-time.log',row('/guide/life/',$start+20)."\n");
touch($dir.'/logs/access-v3-2026-10-19T01-00-00-time.log',time()-100);
$sorted=access_report(array_replace($o,['limit'=>2]));
check($sorted['rows'][0]['ts']===$start+20.0&&$sorted['rows'][1]['ts']===$start+6.0,'global timestamp order does not use file mtime');
$page=access_report(array_replace($o,['page'=>2,'limit'=>2]));
check($page['rows'][0]['ts']===$start+5.0&&$page['rows'][1]['ts']===$start+2.0,'stable global pagination');
access_visitor_init();
$at=new DateTimeImmutable('2026-10-20T01:00:00+09:00');
access_record_visit('/','192.0.2.1','Mozilla/5.0 Fixture',$at);
access_record_visit('/about.html','192.0.2.1','Mozilla/5.0 Fixture',$at);
access_record_visit('/about.html','192.0.2.1','Mozilla/5.0 Fixture',$at);
$u=access_unique_report($o);check($u['total']===1&&array_sum($u['contents'])===2,'UU one person-day across pages, category totals overlap');
$co=access_covisits($o);check($co['available']&&count($co['pairs'])===1&&(int)$co['pairs'][0]['count']===1,'same-day co-reading counted once without direction');
check(!str_contains(json_encode($co),'visitor'),'co-reading has no identifiers');
$db=access_visitor_db(true);$db->exec("INSERT INTO excluded_visitors SELECT day,visitor,'ai' FROM visits LIMIT 1");
check(access_covisits($o)['pairs']===[]&&access_unique_report($o)['total']===0,'explicit exclusion applies equally to UU and co-reading');
mkdir($dir.'/stories');$stories=new PDO('sqlite:'.$dir.'/stories/stories.sqlite');
$stories->exec("CREATE TABLE stories(slug TEXT,status TEXT,published_at TEXT); INSERT INTO stories VALUES('public-story','published','2020-01-01'),('private-story','draft',NULL),('future-story','published','2099-01-01')");
check(access_public_story_path('/stories/')&&access_public_story_path('/stories/public-story/'),'dynamic published stories accepted');
check(!access_public_story_path('/stories/private-story/')&&!access_public_story_path('/stories/future-story/')&&!access_public_story_path('/stories/missing/'),'draft, future, unknown stories rejected');
$edb=engagement_db(true);$edb->exec("INSERT INTO counts VALUES('2026-10-20','cafe','related_view',100000)");
$eng=engagement_report($o);check($eng['saturated']&&$eng['total']===100000&&$eng['first_day']==='2026-10-20','saturation and earliest saved day are explicit');
check(count(array_filter($eng['rows'],fn($r)=>$r['hits']===null))===2,'new click metrics without start metadata are unknown');
$actionCsv=access_csv_rows($o,access_report_empty(),access_unique_report($o),$eng);
$newClicks=array_values(array_filter($actionCsv,fn($r)=>$r[0]==='actions_date_only'&&in_array($r[1],['stories/story_open','guesthouses/booking_click'],true)));
check(count($newClicks)===2&&array_column($newClicks,2)===['UNKNOWN','UNKNOWN'],'CSV does not invent zero for new historical click metrics');
$actionHtml=access_actions($o);
check(str_contains($actionHtml,'一覧から記事を開く')&&str_contains($actionHtml,'公式予約案内を開く')&&str_contains($actionHtml,'未取得'),'action table shows both new metrics and unknown state');
check(str_contains($actionHtml,'過去のクリックは再判定できません'),'action table explains aggregate-only historical limitation');
$before=['available'=>true,'total'=>0,'started_at'=>'2026-10-23T00:00:00Z','stories_started_at'=>null];
check(access_uu_value($o,$before,0)===null,'UU before measurement start is unknown, not zero');
$before['started_at']='2026-10-01T00:00:00Z';
check(access_uu_value($o,$before,0,'stories')===null,'stories without a measurement start stay unknown');
$empty=access_report_empty();$empty['previous']=access_report_empty();
$csv=access_csv_rows(array_replace($o,['content'=>'stories']),$empty,$before);
foreach($csv as $record)if(in_array($record[0],['totals','request_referrers','device_estimate','hour_JST','excluded_all_contents'],true))check($record[2]==='UNKNOWN','CSV missing metric is UNKNOWN: '.$record[1]);
$uuExact=access_unique_report(array_replace($o,['q'=>'/','match'=>'exact']));
check(count($uuExact['paths'])===0,'UU exact filter preserves existing exclusion');
$history=[];for($i=0;$i<2501;$i++)$history[]=row('/history-fixture/'.$i,$start+100+$i);
file_put_contents($dir.'/logs/access.log',implode("\n",$history)."\n");
$deep=access_report(array_replace($o,['mode'=>'requests','q'=>'/history-fixture/','page'=>101,'limit'=>25]));
check($deep['total']===2501&&count($deep['rows'])===1&&!$deep['history_limited'],'25-row page 101 retains the 2501st request');
$closed=$dir.'/logs/access-v3-2026-10-16T00-00-00-time.log';
$older=row('/',$start-4*86400,200,['padding'=>str_repeat('x',1100)])."\n";
file_put_contents($closed,str_repeat($older,7000));
// Closed logs must be older than the filesystem's one-second stat resolution.
sleep(1);
// A completed full scan can teach the next short dashboard scan this file's range.
$full=access_report($o);
check(!$full['partial'],'full report covers the closed fixture');
$repeat=access_report($o);
check($repeat['scanned_lines']===$full['scanned_lines']-7000 && $repeat['days']===$full['days'] && $repeat['previous']['days']===$full['previous']['days'],'repeat period comparison skips only the unrelated rotation');
$short=access_report(array_replace($o,['summary'=>true]));
check(!$short['partial']&&$short['total']===$full['total'],'unrelated closed logs do not exhaust the dashboard read budget after a complete scan');
file_put_contents($closed,row('/',$start+30)."\n".$older,FILE_APPEND);
$changed=access_report($o);
check(!$changed['partial']&&$changed['total']===$full['total']+1,'a changed closed log is re-read, including out-of-order timestamps');
file_put_contents($closed,$older."broken-json\n".$older);
sleep(1);
$broken=access_report($o);
check($broken['invalid']===1&&access_report($o)['invalid']===1,'unknown timestamps never disappear behind a cached range');
require_once __DIR__.'/../server/views.php';
$overview=$o+['tab'=>'paths','match'=>'contains'];
$unique=access_unique_report($overview);
$renderRetry=fn($report,$opts)=>str_contains(access_analytics_view($opts,$report,$unique),'data-retry-oldest=');
check($renderRetry($limited,$overview),'time-limited weekly overview can reread cold logs');
check(!$renderRetry($r,$overview)&&!$renderRetry($broken,$overview),'complete or invalid logs do not trigger retries');
check(!$renderRetry(array_replace($limited,['reasons'=>['time-limit'=>true,'byte-limit'=>true]]),$overview),'mixed limits do not trigger retries');
check(!$renderRetry($limited,array_replace($overview,['mode'=>'requests'])),'investigation mode does not trigger retries');
$month=array_replace($o,['from'=>'2026-10-30','to'=>'2026-11-28','start'=>strtotime('2026-10-30T00:00:00+09:00'),'end'=>strtotime('2026-11-29T00:00:00+09:00'),'tab'=>'days']);
check(access_monthly_options($month)&&!access_monthly_options(array_replace($month,['q'=>'/private'])),'only default monthly views use the checkpoint');
$directory=new PDO('sqlite:'.$dir.'/directory.sqlite');
$directory->exec('CREATE TABLE IF NOT EXISTS records(slug TEXT,kind TEXT,country_code TEXT)');
$oldFiles=glob($dir.'/logs/access*.log');
foreach ($oldFiles as $oldFile) unlink($oldFile);
$begin=$month['start']-30*86400;
$synthetic=[];
for ($day=8;$day<=60;$day++) {
    $synthetic[]=row('/', $begin+$day*86400+123);
    $synthetic[]=row('/', $begin+$day*86400+124,200,['client_kind'=>'ai']);
}
file_put_contents($dir.'/logs/access-v3.log',implode("\n",$synthetic)."\n");
$state=null; $part=access_monthly_step($month,$state,9);
check($part['partial']&&$part['resume_progress']>0,'time sliced monthly report checkpoints real completed rows');
check(!str_contains(json_encode($state),'Mozilla')&&!str_contains(json_encode($state),'user_agent'),'no individual request is retained');
for($k=0;$k<20&&$part['partial'];$k++)$part=access_monthly_step($month,$state,9);
$ref=access_report($month);
check(!$part['partial']&&$part['total']===30&&$part['previous']['total']===22&&$part['days']==$ref['days']&&$part['previous']['days']==$ref['previous']['days'],'chunked monthly raw totals equal full single pass at every date');
check(!access_comparison_state($month,$part,$part['previous'])['available'],'missing start of previous month prevents overall difference');
$priorSeries=access_report_series(access_previous_options($month),$part['previous']);
check(count($priorSeries)===30&&count(array_filter($priorSeries,'is_int'))===21&&$priorSeries['2026-10-08']===null,'first partial day and missing days are unknown');
$priorRows=[row('/',$begin-1)];
for ($day=0;$day<8;$day++) $priorRows[]=row('/',$begin+$day*86400+55);
file_put_contents($dir.'/logs/access-v3-new.log',''); // Does not match the production log naming rules.
file_put_contents($dir.'/logs/access-2026-09-30-time.log',implode("\n",$priorRows)."\n");
$fullMonth=access_monthly_step($month,$state);
check(access_comparison_state($month,$fullMonth,$fullMonth['previous'])['available']&&$fullMonth['previous']['total']===30,'new rotation restores full 30-to-30 comparison only with complete dates');
file_put_contents($dir.'/logs/access-v3.log',row('/', $month['start']+1)."\n");
$reset=access_monthly_step($month,$state);
check(!$reset['partial']&&$reset['total']===1,'truncated file invalidates monthly snapshot');

echo json_encode(['result'=>'ANALYTICS_OK','checks'=>$n,'productionWrites'=>false])."\n";
