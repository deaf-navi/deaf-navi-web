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
check(access_monthly_resumable($month)&&access_monthly_resumable(array_replace($month,['q'=>'/private'])),'monthly page views with and without a path search both resume');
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

// Every completed range resumes in the same way. The records are deliberately unordered.
$clearLogs=function() use ($dir):void { foreach (glob($dir.'/logs/access*.log') as $file) unlink($file); };
$week=array_replace($month,['from'=>'2026-11-01','to'=>'2026-11-07','start'=>strtotime('2026-11-01T00:00:00+09:00'),'end'=>strtotime('2026-11-08T00:00:00+09:00'),'tab'=>'paths']);
$weekOff=array_replace($week,['compare'=>'off']);
$weekAbout=array_replace($week,['content'=>'about']);
$oneDay=array_replace($week,['from'=>'2026-11-07','start'=>$week['end']-86400]);
$today=new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo'));
foreach ([$week,$weekOff,$weekAbout,$oneDay] as $options) check(access_monthly_resumable($options),'completed page-view ranges are resumable');
foreach ([[],['tab'=>'requests'],['q'=>'/about'],['tab'=>'requests','q'=>'/about','match'=>'exact']] as $change)
    check(access_monthly_resumable(array_replace($week,$change)),'history and path searches over completed days are resumable');
foreach ([['mode'=>'requests'],['mode'=>'requests','tab'=>'requests'],['tab'=>'requests','end'=>$today->getTimestamp()+86400],['summary'=>true]] as $change)
    check(!access_monthly_resumable(array_replace($week,$change)),'investigation, today and the dashboard are read directly');
$live=$dir.'/logs/access-v3.log'; $rotated=$dir.'/logs/access-v3-2026-11-03T00-00-00-size.log';
$writeWeek=function(array $missing=[]) use ($week,$live,$rotated):void {
    $items=[];
    for ($day=-1;$day<=14;$day++) {
        if (in_array($day,$missing,true)) continue;
        $at=$week['start']+($day-7)*86400;
        $items[]=row('/',$at+123,200,['request'=>['remote_ip'=>'192.0.2.77']]);
        $items[]=row('/about.html',$at+45);
        $items[]=row('/',$at+60,200,['client_kind'=>'ai']);
    }
    mt_srand(20261101); shuffle($items);
    $half=intdiv(count($items),2);
    file_put_contents($rotated,implode("\n",array_slice($items,0,$half))."\n");
    file_put_contents($live,implode("\n",array_slice($items,$half))."\n");
};
$finish=function(array $options,?array &$state,int $lines=7):array {
    $steps=0;
    do { $report=access_monthly_step($options,$state,$lines); $steps++; } while (isset($report['reasons']['monthly-in-progress'])&&$steps<40);
    return [$report,$steps];
};
$clearLogs(); $writeWeek(); $state=null;
$first=access_monthly_step($week,$state,7);
check(strlen($first['resume_batch'])===16,'progress identifies the current snapshot without exposing its files');
check($first['partial']&&isset($first['reasons']['monthly-in-progress'])&&$first['resume_progress']>0&&!access_csv_ready($first),'an unfinished week is partial and not exported');
$stored=json_encode($state);
check(!str_contains($stored,'Mozilla')&&!str_contains($stored,'192.0.2.')&&!str_contains($stored,'remote_ip')&&$state['current']['rows']===[],'weekly checkpoint has no identity or request row');
$second=access_monthly_step($week,$state,7);
check($first['resume_batch']===$second['resume_batch'],'the batch is stable while the same report advances');
check($second['resume_progress']>$first['resume_progress'],'the second request continues instead of starting again');
[$weekly,$steps]=$finish($week,$state);
$direct=access_report($week);
check($steps>2&&!$weekly['partial']&&$weekly['total']===14&&$weekly['previous']['total']===14&&access_csv_ready($weekly),'a resumed week completes with its comparison');
foreach (['total','pages','raw_total','invalid','oldest','latest','excluded','contents','channels','referrers','devices','hours','weekdays','paths','days'] as $key)
    check($weekly[$key]==$direct[$key]&&$weekly['previous'][$key]==$direct['previous'][$key],'resumed week equals a direct read: '.$key);
check(access_comparison_state($week,$weekly,$weekly['previous'])['available'],'complete weeks are comparable');
check(!array_key_exists('search_uu',$weekly),'a resumed report leaves search UU to the saved daily values');
$state=null; $small=access_monthly_step($week,$state); $again=access_monthly_step($week,$state);
check(array_key_exists('search_uu',$small)&&array_key_exists('search_uu',$again)&&!$again['partial']&&$again['total']===14,'a one-step report keeps its search UU measurement');

$state=null; access_monthly_step($weekOff,$state,7); $progress=$state['progress'];
file_put_contents($live,row('/',$today->getTimestamp()+1)."\n",FILE_APPEND);
access_monthly_step($weekOff,$state,7);
check($state['progress']>$progress,'new live records do not restart completed days');
[$off]=$finish($weekOff,$state);
check(!$off['partial']&&$off['previous']===null&&$off['total']===14&&$off['days']==$direct['days'],'a week without comparison is complete');
$offCsv=access_csv_rows($weekOff,$off,['available'=>false]);
check(!in_array('previous_total',array_column($offCsv,1),true)&&in_array(['totals','page_views','14','requests','2026-11-01','2026-11-07','saved_logs_read'],$offCsv,true),'CSV without comparison has the page total only');
[$about]=$finish($weekAbout,$state);
check($about['total']===7&&$about['previous']['total']===7&&$about['days']==access_report($weekAbout)['days'],'content is part of the checkpoint key');
[$single]=$finish($oneDay,$state);
check($single['total']===2&&$single['previous']['total']===2&&access_comparison_state($oneDay,$single,$single['previous'])['available'],'one completed day compares with the day before');

$state=null; access_monthly_step($week,$state,7); access_monthly_step($week,$state,7);
$progress=$state['progress']; $revision=$state['revision'];
$db->exec("INSERT INTO excluded_visitors SELECT '2026-11-03',visitor,'ai' FROM visits LIMIT 1");
access_monthly_step($week,$state,7);
check($state['revision']!==$revision&&$state['progress']<$progress,'a changed exclusion restarts the count');
$next=$dir.'/logs/access-v3-2026-11-09T00-00-00-size.log';
$batch=$state['batch'];
rename($live,$next); file_put_contents($live,row('/',$today->getTimestamp()+2)."\n");
$restarted=access_monthly_step($week,$state,7);
check($restarted['resume_batch']!==$batch,'the browser can distinguish a rotation from stalled progress');
[$turned]=$finish($week,$state);
check(!$turned['partial']&&$turned['total']===14&&$turned['previous']['total']===14,'a rotation during a resumed report is not counted twice');
unlink($next); $writeWeek([10]);
[$gap]=$finish($week,$state); $series=access_report_series($week,$gap);
check(!$gap['partial']&&$gap['total']===12&&$series['2026-11-04']===null&&$series['2026-11-03']===2,'a day without any log is unknown, not zero');
check(!access_comparison_state($week,$gap,$gap['previous'])['available'],'a missing day prevents a weekly difference');
$gapCsv=access_csv_rows($week,$gap,['available'=>false]);
check(in_array(['totals','page_views','UNKNOWN','requests','2026-11-01','2026-11-07','partial'],$gapCsv,true)
    &&in_array(['daily','2026-11-04','UNKNOWN','requests','2026-11-01','2026-11-07','unavailable'],$gapCsv,true)
    &&in_array(['daily','2026-11-03','2','requests','2026-11-01','2026-11-07','saved_logs_read'],$gapCsv,true),'CSV marks the missing day and the incomplete total');
$investigate=array_replace($week,['mode'=>'requests','q'=>'/missing-filter-fixture/']);
$directGap=access_report($investigate);
$directCsv=access_csv_rows($investigate,$directGap,['available'=>false]);
check(access_report_series($investigate,$directGap)['2026-11-04']===null
    &&in_array(['daily','2026-11-04','UNKNOWN','requests','2026-11-01','2026-11-07','unavailable'],$directCsv,true)
    &&in_array(['daily','2026-11-03','0','requests','2026-11-01','2026-11-07','saved_logs_read'],$directCsv,true),
    'direct investigation distinguishes a missing day from no matching rows, including the CSV');
file_put_contents($rotated,'unfinished',FILE_APPEND);
check(access_report($investigate)['invalid']===1,'a closed file with a broken last line is never a complete direct report');
$writeWeek(); file_put_contents($rotated,str_repeat('x',150000)."\n".row('/about.html',$week['start']+99)."\n",FILE_APPEND);
[$long]=$finish($week,$state);
check($long['invalid']===1&&$long['total']===15&&!access_comparison_state($week,$long,$long['previous'])['available'],'an oversized record is one invalid record and does not block the rest');

$writeWeek(); $store=null;
for ($k=0;$k<40;$k++) {
    $one=access_monthly_report($week,$store,7); $two=access_monthly_report($weekOff,$store,7);
    if (!$one['partial']&&!$two['partial']) break;
}
check(!$one['partial']&&!$two['partial']&&$one['total']===14&&$two['total']===14,'two alternating tabs both finish');
foreach (['2026-11-02','2026-11-03','2026-11-04'] as $day) access_monthly_report(array_replace($week,['from'=>$day,'start'=>strtotime($day.'T00:00:00+09:00')]),$store,7);
check(count($store)<=ACCESS_MONTHLY_STATES,'the session keeps a bounded number of checkpoints');
putenv('DEAFNAVI_DATA_DIR='.$dir.'/missing'); $store=null;
$fallback=access_monthly_report($week,$store);
putenv('DEAFNAVI_DATA_DIR='.$dir);
check($fallback['available']&&$fallback['partial']&&isset($fallback['reasons']['read-or-classification-error'])&&$store===[],'an unverifiable snapshot falls back to a partial direct read');

// The history resumes with positions only. Eight equal times cross a page and a file boundary.
$writeWeek(); $history=array_replace($week,['tab'=>'requests','limit'=>5]);
foreach ([$rotated,$live] as $i=>$file) for ($k=0;$k<4;$k++)
    file_put_contents($file,row($k%2?'/about.html?token=private':'/',$week['start']+500.25,200,['size'=>100*$i+$k,'request'=>['remote_ip'=>'192.0.2.78']])."\n",FILE_APPEND);
$state=null; $seen=[]; $scanned=null;
for ($page=1;$page<=6;$page++) {
    $options=array_replace($history,['page'=>$page]);
    [$resumed,$steps]=$finish($options,$state,12); $direct=access_report($options);
    check(!$resumed['partial']&&$resumed['total']===22&&$resumed['rows']===$direct['rows'],'resumed history equals a direct read: page '.$page);
    check($page===1?$steps>5:$steps===1&&$resumed['scanned_lines']===$scanned,'the first page is resumed and later pages do not scan again: page '.$page);
    $scanned=$resumed['scanned_lines']; $seen=array_merge($seen,$resumed['rows']);
}
check(count($seen)===22&&array_column(array_slice($seen,12,8),'size')===[3,2,1,0,103,102,101,100],'equal times are ordered by file name and then by the later record');
foreach (['total','pages','raw_total','excluded','contents','paths','days'] as $key)
    check($resumed[$key]==$direct[$key]&&$resumed['previous'][$key]==$direct['previous'][$key],'resumed history totals equal a direct read: '.$key);
$stored=serialize($state); $positions=base64_decode($state['history'],true);
check(strlen($positions)===22*18&&unpack('Ets/nfile/Joffset',$positions)['ts']===$seen[0]['ts']&&$state['current']['rows']===[],'history keeps one time, file number and offset per page view');
foreach (['Mozilla','192.0.2.','remote_ip','user_agent','token'] as $private) check(!str_contains($stored,$private),'history checkpoint does not contain: '.$private);
file_put_contents($live,row('/',$today->getTimestamp()+1)."\n",FILE_APPEND);
$appended=access_monthly_step($history,$state,12);
check($appended['scanned_lines']===$scanned&&$appended['rows']===array_slice($seen,0,5),'new live records do not move the positions');
$state['history']=base64_encode(access_monthly_position($seen[0]['ts'],0,1));
$moved=access_monthly_step($history,$state,12);
check(!$moved['available']&&$moved['partial']&&$moved['rows']===[]&&$state===null,'a position that is not the counted record is never shown');

access_monthly_step($history,$state,12); access_monthly_step($history,$state,12);
rename($live,$next); file_put_contents($live,row('/',$today->getTimestamp()+2)."\n");
$options=array_replace($history,['page'=>3]);
[$turned]=$finish($options,$state,12);
check(!$turned['partial']&&$turned['total']===22&&$turned['rows']===access_report($options)['rows'],'a rotation restarts the history without duplicate or missing rows');
unlink($next);

// Path searches resume under a digest. The search text itself never enters the session.
$writeWeek(); $drill=array_replace($week,['q'=>'/ABOUT','match'=>'contains']); $store=null; $state=null;
for ($k=0;$k<40;$k++) { $found=access_monthly_report($drill,$store,7); if (!$found['partial']) break; }
$direct=access_report($drill);
check($k>2&&!$found['partial']&&$found['total']===7&&$found['previous']['total']===7,'a path search completes over several requests');
foreach (['total','raw_total','excluded','contents','channels','devices','hours','paths','days'] as $key)
    check($found[$key]==$direct[$key]&&$found['previous'][$key]==$direct['previous'][$key],'resumed path search equals a direct read: '.$key);
access_monthly_report(array_replace($drill,['q'=>'/about.html?token=private']),$store,7);
check(count($store)===2&&!str_contains(serialize($store),'/ABOUT')&&!str_contains(serialize($store),'token'),'the session does not contain the search text');
foreach ([['/ABOUT','contains',7],['/ABOUT','exact',0],['/ABOUT.html','exact',7],['/','exact',7],['/','prefix',14]] as [$q,$match,$total]) {
    $options=array_replace($history,['q'=>$q,'match'=>$match,'page'=>2]);
    [$filtered,$steps]=$finish($options,$state,12);
    check($steps>1&&!$filtered['partial']&&$filtered['total']===$total&&$filtered['rows']===access_report($options)['rows'],'a changed path search starts its own history: '.$match.' '.$q);
}

// However many page views there are and in whatever order, 10000 positions are kept.
$clearLogs(); $many=[];
for ($i=0;$i<12100;$i++) $many[]=row('/',$week['start']+($i*7919)%3001,200,['size'=>$i]);
file_put_contents($live,implode("\n",$many)."\n"); unset($many); $state=null;
foreach ([100,1] as $page) {
    $options=array_replace($history,['compare'=>'off','limit'=>100,'page'=>$page]);
    [$capped]=$finish($options,$state,5000);
    check($capped['total']===12100&&$capped['history_limited']&&count($capped['rows'])===100&&$capped['rows']===access_report($options)['rows'],'a limited history equals a direct read: page '.$page);
}
check(strlen($state['history'])===ACCESS_MONTHLY_HISTORY*24&&strlen(serialize($state))<300000,'a full history checkpoint stays compact');
$positions=[]; for ($i=0;$i<20000;$i++) $positions[]=access_monthly_position(1.0+($i*7919)%20000,0,$i);
$positions=access_monthly_newest($positions);
check(count($positions)===ACCESS_MONTHLY_HISTORY&&unpack('E',$positions[0])[1]===20000.0&&unpack('E',$positions[9999])[1]===10001.0,'only the newest positions survive');
unset($positions); $clearLogs(); $writeWeek();

// Parts outside the period are learned once and then skipped, in closed and live logs.
$old=row('/',$week['start']-40*86400,200,['padding'=>str_repeat('x',1100)])."\n";
file_put_contents($dir.'/logs/access-v3-2026-10-01T00-00-00-size.log',str_repeat($old,3000));
sleep(1);
$state=null; $cold=access_monthly_step($week,$state);
$state=null; $warm=access_monthly_step($week,$state);
check($cold['scanned_lines']-$warm['scanned_lines']===3000&&$warm['total']===$cold['total']&&$warm['oldest']===$cold['oldest'],'a completed step teaches the next report which rotation to skip');
$clearLogs(); $at=$today->getTimestamp(); $day=$today->format('Y-m-d');
$dash=['from'=>$day,'to'=>$day,'start'=>$at,'end'=>$at+86400,'mode'=>'views','content'=>'all','group'=>'all','client'=>'human','status'=>'','q'=>'','page'=>1,'limit'=>5,'summary'=>true];
file_put_contents($live,str_repeat($old,7000).implode("\n",[row('/',$at+1),row('/about.html',$at+2),row('/',$at+3,200,['client_kind'=>'ai'])])."\n");
$dashboard=access_report($dash);
check($dashboard['partial']&&$dashboard['total']===2,'an unknown old part larger than the dashboard budget is reported as partial');
for ($k=0;$k<10&&$dashboard['partial'];$k++) $dashboard=access_report($dash);
check(!$dashboard['partial']&&$dashboard['total']===2&&array_sum($dashboard['excluded'])===1,'later dashboard reads skip the known old part and complete');
file_put_contents($live,row('/',$at+4)."\n",FILE_APPEND);
$fresh=access_report($dash);
check(!$fresh['partial']&&$fresh['total']===3&&$fresh['rows'][0]['ts']===$at+4.0,'today stays fresh while old parts are skipped');
$cache=file_get_contents($dir.'/visitors/access-log-ranges.json');
check(!str_contains($cache,'Mozilla')&&!str_contains($cache,'192.0.2.')&&!str_contains($cache,'deafnavi.com'),'the range cache holds only file metadata');
file_put_contents($live,str_repeat(row('/',$at+9,200,['padding'=>str_repeat('x',1100)])."\n",7000));
check(access_report($dash)['total']>100,'a rewritten live log never reuses the old ranges');

echo json_encode(['result'=>'ANALYTICS_OK','checks'=>$n,'productionWrites'=>false])."\n";
