<?php
declare(strict_types=1);
require_once __DIR__.'/access-visitors.php';
require_once __DIR__.'/access-engagement.php';
require_once __DIR__.'/access-charts.php';
require_once __DIR__.'/access-pages.php';
require_once __DIR__.'/access-analytics.php';
require_once __DIR__.'/access-monthly.php';
require_once __DIR__.'/access-search-uu.php';

// Read only. Logs are written by Caddy, outside the public root and application DB.
const ACCESS_GROUPS = ['all'=>'すべてのリクエスト','pages'=>'公開ページ','data'=>'API・JSON・RSS等','assets'=>'画像・CSS・JavaScript等','management'=>'管理・情報提供'];
// Only the current Caddy file is eligible for append-only checkpoint reuse.
const ACCESS_LOG_LIVE = 'access-v3.log';
const ACCESS_LOG_SPAN_BYTES = 1048576;

function access_log_dir(): string {
    return getenv('DEAFNAVI_LOCAL_TEST') === '1'
        ? (getenv('DEAFNAVI_ACCESS_LOG_DIR') ?: data_dir().'/access-logs')
        : '/srv/deafnavi/shared/access-logs';
}

// Old installations can still be writing an unversioned or v2 log. A dated
// rotation, or a file superseded by the current format, has no pending write.
function access_log_pending_write(string $name): bool {
    if ($name===ACCESS_LOG_LIVE) return true;
    if (!in_array($name,['access.log','access-v2.log'],true) || is_file(access_log_dir().'/'.ACCESS_LOG_LIVE)) return false;
    return $name==='access-v2.log' || !is_file(access_log_dir().'/access-v2.log');
}

function access_group(string $path): string {
    if (preg_match('#^/(admin|submit)(/|$)#', $path)) return 'management';
    if (preg_match('#^/(app|_access)/|\.(json|xml|webmanifest|csv|rss|atom)$#i', $path)) return 'data';
    if (preg_match('#\.[^/]+$#', $path) && !preg_match('#\.html?$#i', $path)) return 'assets';
    return 'pages';
}

function access_months_before(DateTimeImmutable $today, int $months): DateTimeImmutable {
    $first=$today->modify('first day of this month')->modify('-'.$months.' months');
    return $first->setDate((int)$first->format('Y'),(int)$first->format('m'),min((int)$today->format('d'),(int)$first->format('t')))->setTime(0,0);
}

function access_retention_start(DateTimeImmutable $today): DateTimeImmutable {
    return access_months_before($today,6);
}

function access_options(): array {
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Tokyo'));
    $from = date_value(input($_GET, 'from', 10)) ?: $today->modify('-7 days')->format('Y-m-d');
    $to = date_value(input($_GET, 'to', 10)) ?: $today->modify('-1 day')->format('Y-m-d');
    $start = new DateTimeImmutable($from, new DateTimeZone('Asia/Tokyo'));
    $end = new DateTimeImmutable($to, new DateTimeZone('Asia/Tokyo'));
    if ($end < $start || $start < access_retention_start($today) || $end > $today) fail('直近6か月以内の期間を指定してください。');
    $mode = input($_GET, 'mode', 10) ?: 'views';
    choice($mode, ['views'=>1,'requests'=>1]);
    $content = input($_GET, 'content', 20) ?: 'all';
    choice($content, ['all'=>'すべて']+ACCESS_CONTENTS);
    $client = input($_GET, 'client', 20) ?: 'human';
    choice($client, ACCESS_CLIENTS);
    $group = input($_GET, 'group', 20) ?: 'all';
    choice($group, ACCESS_GROUPS);
    $status = input($_GET, 'status', 3);
    choice($status, [''=>1,'2xx'=>1,'3xx'=>1,'4xx'=>1,'404'=>1,'5xx'=>1]);
    $traffic = input($_GET,'traffic',12) ?: 'all';
    choice($traffic,ACCESS_TRAFFIC_FILTERS);
    $tab = input($_GET, 'tab', 12) ?: 'paths';
    choice($tab, ['paths'=>1,'days'=>1,'requests'=>1,'unique'=>1,'sources'=>1,'actions'=>1,'quality'=>1]);
    $compare=input($_GET,'compare',10)?:'previous';
    choice($compare,['previous'=>1,'off'=>1]);
    $match=input($_GET,'match',10)?:'contains';
    choice($match,['contains'=>1,'prefix'=>1,'exact'=>1]);
    if ($mode==='views') { $client='human'; $group='all'; $status=''; $traffic='all'; }
    $limit=admin_size();
    return ['from'=>$from, 'to'=>$to, 'start'=>$start->getTimestamp(), 'end'=>$end->modify('+1 day')->getTimestamp(),
        'compare'=>$compare, 'match'=>$match, 'mode'=>$mode, 'content'=>$content, 'group'=>$group, 'client'=>$client, 'status'=>$status, 'traffic'=>$traffic, 'q'=>input($_GET, 'q', 200), 'tab'=>$tab,
        'page'=>min((int)ceil(10000/$limit),max(1, (int)input($_GET, 'page', 6))), 'limit'=>$limit];
}

// Snapshot each file's length, then read complete lines newest first in bounded chunks.
// A writer's incomplete final line is deferred until the next refresh.
// Keys are byte offsets. $from and $until select a part that starts and ends at line ends.
function access_reverse_lines($handle, int $remainingBytes=PHP_INT_MAX, int $from=0, ?int $until=null): Generator {
    $position = $until ?? (int)fstat($handle)['size'];
    if ($position <= $from) return false;
    $complete = null;
    $buffer = '';
    $tail = $position;
    while ($position > $from) {
        // Small backwards disk reads defeat sequential readahead on cold rotations.
        // Read a bounded window forwards, then split it newest-first in memory.
        $length = min(4 * 1024 * 1024, $position - $from, max(65536, $remainingBytes));
        $remainingBytes -= $length;
        $position -= $length;
        if (fseek($handle, $position) !== 0) throw new RuntimeException('Log seek failed');
        $window = stream_get_contents($handle, $length);
        if ($window === false || strlen($window) !== $length) throw new RuntimeException('Log read failed');
        if ($complete === null) {
            $complete = str_ends_with($window, "\n");
            $partial = !$complete;
        }
        for ($end = $length; $end > 0; $end = $start) {
            $start = max(0, $end - 65536);
            $lines = explode("\n", substr($window, $start, $end - $start).$buffer);
            $buffer = array_shift($lines);
            for ($i = count($lines)-1; $i >= 0; $i--) {
                $offset = $tail - strlen($lines[$i]);
                $tail = $offset - 1;
                if ($lines[$i] === '') continue;
                if ($partial) { $partial = false; continue; }
                yield $offset => $lines[$i];
            }
            if (strlen($buffer) > 65536) throw new RuntimeException('Oversized log record');
        }
        unset($window);
    }
    if ($buffer !== '' && !$partial) yield $from => $buffer;
    return $complete;
}

// A report only needs a validated timestamp for records outside its two periods.
function access_entry(string $line, ?callable $lookupExclusion=null, float $from=0, float $until=INF, bool $strictIdentity=false): ?array {
    $r = json_decode($line, true, 32);
    if (!is_array($r) || !is_numeric($r['ts'] ?? null) || !is_array($r['request'] ?? null)) return null;
    $req = $r['request'];
    $host = $req['host'] ?? '';
    if (!is_string($host)) return null;
    $host = preg_replace('/:(?:80|443)$/D', '', strtolower($host));
    if (!in_array($host, ['deafnavi.com','www.deafnavi.com'], true)) return null;
    $path = $req['uri'] ?? '';
    if (!is_string($path)) return null;
    $method = $req['method'] ?? '';
    if (!is_string($method) || !preg_match('/^[A-Z]{1,20}$/D', $method)) return null;
    $status = $r['status'] ?? 0;
    if (!is_int($status) || $status < 100 || $status > 599) return null;
    $ts = (float)$r['ts'];
    if (!is_finite($ts) || $ts <= 0 || $ts > 4102444800) return null;
    if ($ts<$from || $ts>=$until) return ['ts'=>$ts];
    $path = explode('?', $path, 2)[0];
    $unsafePath=!str_starts_with($path, '/') || strlen($path)>8192 || preg_match('/[\x00-\x1f\x7f]/',$path) || !preg_match('//u',$path);
    // Preserve valid HTTP metadata for malformed/probing URLs, but never render
    // their control bytes. These are excluded explicitly, not a missing log.
    if ($unsafePath) $path='/[invalid-request-path]';
    $duration = is_numeric($r['duration'] ?? null) ? (float)$r['duration'] : null;
    if ($duration !== null && (!is_finite($duration) || $duration < 0)) $duration = null;
    $client = is_string($r['client_kind']??null) && isset(ACCESS_CLIENTS[$r['client_kind']]) && $r['client_kind']!=='all' ? $r['client_kind'] : 'unknown';
    $ip=is_string($req['remote_ip']??null)&&filter_var($req['remote_ip'],FILTER_VALIDATE_IP)?$req['remote_ip']:null;
    $ua=is_string($r['user_agent']??null)?substr($r['user_agent'],0,2048):null;
    $ref=array_key_exists('referrer_host',$r)?(is_string($r['referrer_host'])?$r['referrer_host']:'none-or-invalid'):null;
    $refInfo=access_referrer($ref);
    $ref=$refInfo['host']??($refInfo['channel']==='unrecorded'?null:'none-or-invalid');
    $originalClient=$client;$classification='記録時の分類';
    if($ua!==null&&in_array($client,['human','unknown'],true)){
        $new=access_client($ua);
        if($new!=='human'&&$new!=='unknown'){$client=$new;$classification='User-Agentによる再判定';}
    }
    if(($r['purpose']??null)==='prefetch'&&$client==='human'){$client='automation';$classification='ブラウザーの先読み';}
    if($client==='human'&&$ip!==null&&$ua!==null){
        $identity=strlen($ua)<512?access_quality_identity($ip,$ua,$ts):null;
        if ($lookupExclusion !== null && $identity === null && $ua !== '' && strlen($ua)<512 && $strictIdentity) {
            throw new RuntimeException('Visitor key unavailable for lifetime report');
        }
        $lookupExclusion??='access_known_exclusion';
        $quality=$identity?$lookupExclusion(...$identity):null;
        if($quality!==null){$client=$quality;$classification=$quality==='suspected'?'同じ接続・ブラウザーの規則的な巡回':'詳細ログ照合による除外';}
    }
    if (preg_match('#^/admin(?:/|$)#',$path) && in_array($client,['human','unknown'],true)) $client='internal';
    if (in_array($path,['/sw.js','/otomado/sw.js'],true) && in_array($client,['human','unknown'],true)) $client='automation';
    $guarded=($r['traffic_guard']??null)==='unused-path-v1' && $status===404;
    return ['ts'=>$ts, 'host'=>$host, 'path'=>$path, 'method'=>$method, 'status'=>$status,
        'traffic'=>access_traffic_group($path,$status,$guarded),'guarded'=>$guarded,
        'duration'=>$duration, 'size'=>is_int($r['size'] ?? null) && $r['size'] >= 0 ? $r['size'] : null,
        'client'=>$client,'original_client'=>$originalClient,'classification'=>$unsafePath?'URL形式不正・パス非表示':$classification,'ip'=>$ip,'user_agent'=>$ua,'referrer_host'=>$ref,'unsafe_path'=>(bool)$unsafePath,
        'group'=>access_group($path)];
}

// The private cache contains only file metadata and observed time ranges.
// It is disposable. A cache miss or a concurrent replacement costs another scan.
function access_saved_ranges(): array {
    $path=access_visitor_dir().'/access-log-ranges.json';
    if (is_link($path)||!is_file($path)||filesize($path)>1048576) return [];
    $ranges=json_decode((string)@file_get_contents($path),true,8);
    return is_array($ranges)?$ranges:[];
}

function access_save_ranges(array $ranges): void {
    $dir=access_visitor_dir();
    if (!is_dir($dir)||is_link($dir)||!is_writable($dir)) return;
    $temp=@tempnam($dir,'.access-ranges-');
    if ($temp===false) return;
    try {
        if (realpath(dirname($temp))!==realpath($dir)) return;
        $json=json_encode($ranges,JSON_THROW_ON_ERROR|JSON_PRESERVE_ZERO_FRACTION);
        // Larger files are ignored when read. Whole-file ranges are the part worth keeping.
        if (strlen($json)>1048576) $json=json_encode(array_map(fn($r)=>is_array($r)?array_diff_key($r,['spans'=>1,'check'=>1]):$r,$ranges),
            JSON_THROW_ON_ERROR|JSON_PRESERVE_ZERO_FRACTION);
        if (@file_put_contents($temp,$json)===strlen($json)) @rename($temp,$dir.'/access-log-ranges.json');
    } finally {
        if (is_file($temp)) @unlink($temp);
    }
}

function access_range_signature(array $stat): array {
    return [$stat['dev'],$stat['ino'],$stat['size'],$stat['mtime'],$stat['ctime']];
}

function access_log_seen(array &$report, float $first, float $last): void {
    $report['oldest']=min($report['oldest']??$first,$first);
    $report['latest']=max($report['latest']??$last,$last);
}

// The observed range of a whole, unchanged file from this cache or the maintenance index.
function access_log_range_known(string $name, array $signature, array $saved, mixed $index): ?array {
    $exact=$saved[$name]??null;
    foreach ([($exact['signature']??null)===$signature?$exact:null,$index[$name]??null] as $range) {
        if (is_array($range)&&($range['bytes']??null)===$signature[2]&&($range['mtime']??null)===$signature[3]
            &&is_numeric($range['first']??null)&&is_numeric($range['last']??null)) return $range;
    }
    return null;
}

// Spans are [from,to,first,last]: about 1 MiB of whole, valid lines and the time range
// seen in them. Old parts of a file can be skipped without assuming ordered records.
function access_log_spans_load(string $name, array $signature, array $saved, $handle): array {
    $entry=$saved[$name]??null; $spans=is_array($entry)?($entry['spans']??null):null;
    if (!is_array($spans)||!$spans||!array_is_list($spans)) return [];
    $from=0;
    foreach ($spans as $span) {
        if (!is_array($span)||!is_int($span[0]??null)||!is_int($span[1]??null)||!is_numeric($span[2]??null)||!is_numeric($span[3]??null)
            ||$span[0]<$from||$span[1]<=$span[0]||$span[1]>$signature[2]) return [];
        $from=$span[1];
    }
    $old=$entry['signature']??null;
    if ($name!==ACCESS_LOG_LIVE) return $old===$signature?$spans:[];
    // The live log grows, so confirm that the described bytes are still in place.
    return is_array($old)&&array_slice($old,0,2)===array_slice($signature,0,2)
        &&access_log_spans_check($handle,$from)===($entry['check']??false)?$spans:[];
}

function access_log_spans_check($handle, int $end): ?string {
    $length=min(4096,$end);
    if ($length<1||fseek($handle,$end-$length)!==0) return null;
    $bytes=stream_get_contents($handle,$length);
    return is_string($bytes)&&strlen($bytes)===$length&&str_ends_with($bytes,"\n")?hash('sha256',$bytes):null;
}

// Works in both reading directions. A line without a valid time spoils its span, so
// malformed records are read and reported again every time.
function access_log_spans_add(?array &$open, array &$spans, int $from, int $to, ?float $ts): void {
    $open??=[$from,$to,null,null,true];
    $open[0]=min($open[0],$from); $open[1]=max($open[1],$to);
    if ($ts===null) $open[4]=false;
    else { $open[2]=min($open[2]??$ts,$ts); $open[3]=max($open[3]??$ts,$ts); }
    if ($open[1]-$open[0]>=ACCESS_LOG_SPAN_BYTES) access_log_spans_close($open,$spans);
}

function access_log_spans_close(?array &$open, array &$spans): void {
    if ($open!==null&&$open[4]&&$open[2]!==null) $spans[]=array_slice($open,0,4);
    $open=null;
}

// Newest first: [from,to] still has to be read, a complete span is outside the period.
function access_log_parts(array $spans, int $size, float $from, float $until): array {
    $parts=[]; $end=$size;
    foreach (array_reverse($spans) as $span) {
        if ($span[3]>=$from&&$span[2]<$until) continue;
        if ($span[1]<$end) $parts[]=[$span[1],$end];
        $parts[]=$span; $end=$span[0];
    }
    if ($end>0) $parts[]=[0,$end];
    return $parts;
}

function access_log_spans_entry(string $name, $handle, array $signature, array $saved, array $known, array $spans): array {
    $live=$name===ACCESS_LOG_LIVE;
    if (!$live&&access_range_signature(fstat($handle))!==$signature) return [];
    $list=$spans;
    foreach ($known as $old) {
        foreach ($spans as $new) if ($old[0]<$new[1]&&$new[0]<$old[1]) continue 2;
        $list[]=$old;
    }
    usort($list,fn($a,$b)=>$a[0]<=>$b[0]);
    $merged=[];
    foreach ($list as $span) {
        $i=count($merged)-1;
        if ($i>=0&&$merged[$i][1]===$span[0]&&$span[1]-$merged[$i][0]<=ACCESS_LOG_SPAN_BYTES)
            $merged[$i]=[$merged[$i][0],$span[1],min($merged[$i][2],$span[2]),max($merged[$i][3],$span[3])];
        else $merged[]=$span;
    }
    $size=static fn(array $x): int=>array_sum(array_map(fn($s)=>$s[1]-$s[0],$x));
    // A few new lines in the live log are cheaper to read again than to save each time.
    if ($size($merged)-$size($known)<($live?262144:1)) return [];
    $entry=['signature'=>$signature,'spans'=>$merged];
    if ($live) {
        $entry['check']=access_log_spans_check($handle,$merged[count($merged)-1][1]);
        if ($entry['check']===null) return [];
    } elseif ($size($merged)===$signature[2]) {
        $entry+=['bytes'=>$signature[2],'mtime'=>$signature[3],'first'=>min(array_column($merged,2)),'last'=>max(array_column($merged,3))];
    }
    if (($saved[$name]['signature']??null)===$signature) $entry+=$saved[$name];
    return [$name=>$entry];
}

function access_report(array $options): array {
    $summary=($options['summary']??false)===true;
    $report=access_report_empty(); $previous=access_previous_options($options);
    $observed=[];
    $prior=$previous?access_report_empty():null;
    $scanStart=$previous?min($options['start'],$previous['start']):$options['start'];
    $today=new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo'));
    $search=!$summary && ($options['mode']??'')==='views'
        ? new AccessSearchUU($options['start'],min($options['end'],$today->getTimestamp())) : null;
    $dir=realpath(access_log_dir());
    if ($dir===false || !is_dir($dir) || !is_readable($dir)) return $report+['previous'=>$prior];
    $files=array_values(array_filter(glob($dir.'/access*.log')?:[],fn($p)=>preg_match('/^access(?:-v[0-9]+)?(?:-[0-9T.Z:+-]+(?:-(?:size|time))?)?\.log$/D',basename($p))));
    usort($files,fn($a,$b)=>(filemtime($b)<=>filemtime($a))?:strcmp($b,$a));
    $started=microtime(true); $deadline=$started+($summary?.5:4);
    $bytes=0; $scanned=0; $index=access_maintenance_state()['file_index']??[];
    $savedRanges=access_saved_ranges(); $newRanges=[];
    // Repeated assets and page requests share a daily identity. Cache only within
    // this report so the next refresh observes newly excluded visitors.
    $lookupExclusion=static function(string $day,string $visitor): ?string {
        static $cache=[];
        $key=$day.$visitor;
        if (!array_key_exists($key,$cache)) {
            if (count($cache)>=2048) $cache=[];
            $cache[$key]=access_known_exclusion($day,$visitor);
        }
        return $cache[$key];
    };
    $offset=($options['page']-1)*$options['limit'];
    $keep=$summary?5:min(10000,$offset+$options['limit']);
    $heap=new SplPriorityQueue(); $heap->setExtractFlags(SplPriorityQueue::EXTR_DATA);
    foreach ($files as $file) {
        if (is_link($file)||!is_file($file)||!is_readable($file)||dirname(realpath($file)?:'')!==$dir) { $report['reasons']['unreadable-file']=true; continue; }
        $handle=@fopen($file,'rb');
        if ($handle===false) { $report['reasons']['unreadable-file']=true; continue; }
        $report['available']=true; $spans=[]; $open=null;
        try {
            $name=basename($file);
            $stat=fstat($handle); $signature=access_range_signature($stat);
            $range=access_log_range_known($name,$signature,$savedRanges,$index);
            if ($range!==null&&($range['first']>=$options['end']||$range['last']<$scanStart)) {
                access_log_seen($report,(float)$range['first'],(float)$range['last']); continue;
            }
            $learn=$name===ACCESS_LOG_LIVE||max($stat['mtime'],$stat['ctime'])<time();
            $known=access_log_spans_load($name,$signature,$savedRanges,$handle);
            foreach (access_log_parts($known,$stat['size'],$scanStart,$options['end']) as $part) {
                if (isset($part[2])) { access_log_seen($report,(float)$part[2],(float)$part[3]); continue; }
                $cursor=null;
                $reader=access_reverse_lines($handle,($summary?8:64)*1024*1024-$bytes,$part[0],$part[1]);
                foreach ($reader as $at=>$line) {
                    $bytes+=strlen($line)+1; $scanned++;
                    if ($bytes>($summary?8:64)*1024*1024) { $report['reasons']['byte-limit']=true; break 3; }
                    if ($scanned>($summary?25000:200000)) { $report['reasons']['line-limit']=true; break 3; }
                    if ($scanned%512===0&&microtime(true)>$deadline) { $report['reasons']['time-limit']=true; break 3; }
                    $r=access_entry($line,$lookupExclusion,$scanStart,$options['end']);
                    access_log_spans_add($open,$spans,$at,$cursor??$at+strlen($line)+1,$r['ts']??null);
                    $cursor=$at;
                    if (!$r) {
                        // A timestamp outside both windows cannot affect these totals.
                        $bad=json_decode($line,true,32); $ts=is_numeric($bad['ts']??null)?(float)$bad['ts']:null;
                        if ($ts===null||($ts>=$scanStart&&$ts<$options['end'])) $report['invalid']++;
                        continue;
                    }
                    access_log_seen($report,$r['ts'],$r['ts']);
                    if ($r['ts']<$scanStart||$r['ts']>=$options['end']) continue;
                    if (!$summary) $observed[gmdate('Y-m-d',(int)$r['ts']+9*3600)]=true;
                    if ($previous&&$r['ts']<$options['start']) { access_aggregate_row($prior,$r,$previous); continue; }
                    $searchDay=$search?->observe($r['ts']);
                    if (!access_aggregate_row($report,$r,$options)) continue;
                    $search?->view($searchDay,$r,$line);
                    if ($summary && !($r['group']==='pages'&&$r['method']==='GET')) continue;
                    // Keep only the newest K rows, independently of file modification order.
                    $r['_order']=basename($file).':'.str_pad((string)$scanned,9,'0',STR_PAD_LEFT);
                    $heap->insert($r,[-$r['ts'],$r['_order']]);
                    if ($heap->count()>$keep) $heap->extract();
                }
                // A partial line in a closed file will never be completed.
                if ($part[1]===$stat['size'] && !$reader->getReturn() && !access_log_pending_write($name)) $report['invalid']++;
                if ($open!==null) $open[0]=$part[0];
                access_log_spans_close($open,$spans);
            }
        } catch (Throwable) { $report['reasons']['read-or-classification-error']=true; }
        finally {
            // Lines read before a limit are still known, so the next refresh gets further.
            access_log_spans_close($open,$spans);
            if ($spans&&$learn) $newRanges+=access_log_spans_entry($name,$handle,$signature,$savedRanges,$known,$spans);
            fclose($handle);
        }
    }
    if ($newRanges) access_save_ranges(array_intersect_key($newRanges+$savedRanges,array_flip(array_map('basename',$files))));
    $rows=[]; foreach ($heap as $r) $rows[]=$r;
    usort($rows,fn($a,$b)=>($b['ts']<=>$a['ts'])?:strcmp($a['_order'],$b['_order']));
    $report['rows']=array_map(function($r){unset($r['_order']);return $r;},array_slice($rows,$summary?0:$offset,$summary?5:$options['limit']));
    $report['partial']=(bool)$report['reasons'];
    if ($search!==null) $report['search_uu']=$search->result($report['oldest'],$report['latest'],
        $report['available']&&!$report['partial']&&!$report['invalid'],$deadline);
    $report['scanned_lines']=$scanned; $report['scanned_bytes']=$bytes;
    $report['elapsed_ms']=round((microtime(true)-$started)*1000,1);
    $report['history_limited']=$report['total']>10000;
    if (!$summary) {
        $report['observed_days']=$observed;
        if ($prior!==null) $prior['observed_days']=$observed;
    }
    if ($prior!==null) foreach (['available','partial','invalid','oldest','latest','reasons','as_of'] as $key) $prior[$key]=$report[$key];
    foreach (['paths','referrers'] as $key) {
        uasort($report[$key],fn($a,$b)=>($b['count']<=>$a['count'])?:strcmp($a['host'].($a['path']??''),$b['host'].($b['path']??'')));
        if ($prior!==null) uasort($prior[$key],fn($a,$b)=>($b['count']<=>$a['count'])?:strcmp($a['host'].($a['path']??''),$b['host'].($b['path']??'')));
    }
    krsort($report['days']);
    $report['previous']=$prior;
    return $report;
}

function access_time(?float $ts): string {
    return $ts === null ? '記録なし' : (new DateTimeImmutable('@'.(int)$ts))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y/m/d H:i:s');
}

function access_iso_time(mixed $value): string {
    $stamp = is_string($value) ? strtotime($value) : false;
    return $stamp === false ? '未確認' : access_time((float)$stamp);
}

function access_storage_html(): string {
    $dir = access_log_dir(); $bytes = 0;
    foreach (glob($dir.'/access*.log') ?: [] as $file) if (is_file($file) && !is_link($file)) $bytes += filesize($file);
    $database = access_visitor_dir().'/visitors.sqlite';
    $visitorBytes = is_file($database) && !is_link($database) ? filesize($database) : null;
    $state = access_maintenance_state();
    $out = '<details class="admin-panel"><summary>保存容量と圧縮バックアップ</summary><p>アクセスログ '.number_format($bytes/1048576,2).' MiB / 推定UUデータ '.($visitorBytes===null?'未設定':number_format($visitorBytes/1048576,2).' MiB').'。';
    if (!$state) return $out.'保存処理の実行記録をまだ確認できません。</p></details>';
    $archive = (float)($state['archive_bytes']??0)+(float)($state['visitor_archive_bytes']??0);
    $out .= '圧縮済み '.number_format($archive/1048576,2).' MiB（直近の保存処理時点）。</p><p>直近の確認：'.e(access_iso_time($state['time']??null)).' / 最終月次処理：'.e(access_iso_time($state['last_monthly']??null)).'。</p>';
    if (($state['status']??'')!=='ok') $out .= '<p class="dn-error">保存処理でエラーが発生しました。検証できない記録は削除せず保持しています。</p>';
    return $out.'</details>';
}

function access_maintenance_state(): array {
    $file = access_log_dir().'/maintenance.json';
    $state = is_file($file) && is_readable($file) && !is_link($file) && filesize($file)<1048576 ? json_decode(file_get_contents($file),true) : null;
    return is_array($state) ? $state : [];
}

function admin_access_summary(): string {
    require_user(true);
    require_once __DIR__.'/admin-icons.php';
    require_once __DIR__.'/access-charts.php';
    require_once __DIR__.'/access-lifetime-view.php';
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Tokyo'));
    $day = $today->format('Y-m-d');
    $yesterday = $today->modify('-1 day')->format('Y-m-d');
    $o = ['from'=>$day,'to'=>$day,'start'=>$today->getTimestamp(),'end'=>$today->modify('+1 day')->getTimestamp(),
        'mode'=>'views','content'=>'all','group'=>'all','client'=>'human','status'=>'','q'=>'','page'=>1,'limit'=>5,'summary'=>true];
    $r = access_report($o); $uu = access_unique_report($o);
    $base = ['view'=>'access','from'=>$day,'to'=>$day,'client'=>'human'];
    $out = '<section class="admin-panel admin-access-summary" aria-labelledby="access-summary-title"><div class="admin-access-summary-heading"><div><h2 id="access-summary-title">今日のアクセス</h2><p>'.e($today->format('Y/m/d')).'・日本時間・途中経過</p></div><a href="'.admin_query($base).'">アクセスログで詳細分析 →</a></div>';
    if (!$r['available']) $out .= '<p class="dn-error" role="status">アクセスログを読み取れません。0件という意味ではありません。</p>';
    elseif ($r['partial'] || $r['invalid']) $out .= '<p class="dn-notice" role="status">今日のページ閲覧数・除外件数・履歴は、読み取れた範囲の部分集計です。詳細分析でもご確認ください。</p>';
    $out .= '<div class="admin-access-board"><div class="admin-access-today"><div class="admin-access-summary-metrics">';
    foreach ([['ページ閲覧',$r['available']?$r['total']:null,'件',['tab'=>'requests'],'page'],['推定ユニーク数',$uu['available']?$uu['total']:null,'人',['tab'=>'unique'],'unique'],['集計から除外',$r['available']?array_sum($r['excluded']):null,'件',['tab'=>'requests','mode'=>'requests','client'=>'all'],'excluded']] as [$label,$count,$unit,$filter,$icon]) {
        $out .= '<a href="'.admin_query($base,$filter).'">'.admin_icon($icon).'<span>'.e($label).'</span><strong>'.($count===null?'未取得':number_format($count).'<small>'.e($unit).'</small>').'</strong></a>';
    }
    $saved=access_lifetime_snapshot();
    $searchDay=access_search_uu_day(access_search_uu_days([],$saved['search_uu']??null),$yesterday);
    $searchStatus=$searchDay===null?'未判定':($searchDay['source_pv']>0&&$searchDay['matched_pv']===0?'未照合':number_format($searchDay['uu']).'人（推定・確認分）');
    $searchLink=admin_query(['view'=>'access','from'=>$yesterday,'to'=>$yesterday,'tab'=>'sources']);
    $out.='</div><p class="admin-access-summary-note"><a href="'.$searchLink.'">'.admin_icon('search').'昨日の検索経由の推定UU：'.e($searchStatus).'</a> <small>'.e($yesterday).'（日本時間）</small></p></div>';

    // Yesterday is the newest day with a settled reference count. Today never enters it.
    $weekStart=$today->modify('-7 days')->format('Y-m-d');
    $reference=access_reference_series($saved??[],['from'=>$today->modify('-14 days')->format('Y-m-d'),'to'=>$yesterday],$today);
    $latest=$reference[$yesterday]; $before=$reference[$today->modify('-2 days')->format('Y-m-d')];
    $week=access_reference_total(array_slice($reference,7,null,true)); $earlier=access_reference_total(array_slice($reference,0,7,true));
    $out.='<div class="aa-lead"><div class="aa-lead-main"><h3>昨日の参考PV</h3><p class="aa-lead-scope">'.e($yesterday).'・サイト全体・自動巡回の疑いを除く</p>';
    $out.=$latest===null
        ?'<p class="aa-lead-value"><strong class="is-text">未判定</strong></p><p class="aa-lead-scope">集計が終わると表示します。0件という意味ではありません。</p>'
        :'<p class="aa-lead-value"><strong>'.number_format($latest).'</strong>件</p><p class="aa-lead-change">'.access_reference_change($latest,$before,'前日').'</p>';
    $out.='<dl class="aa-lead-facts"><div><dt>直近7日（昨日まで）</dt><dd>'.($week===null?'未判定':number_format($week).'件').'</dd>'.($week===null?'':'<dd class="aa-lead-scope">'.access_reference_change($week,$earlier,'前の7日').'</dd>').'</div></dl>';
    $out.='<a class="aa-lead-link" href="'.admin_query(['view'=>'access','from'=>$weekStart,'to'=>$yesterday]).'">直近7日を分析</a></div>';
    $out.=access_daily_chart('参考PV 直近14日','件',$reference,['view'=>'access','client'=>'human'],true).'</div></div>';

    $out .= '<h3>直近の公開ページアクセス<span>今日・最大5件</span></h3><ol class="admin-access-recent">';
    foreach ($r['rows'] as $row) {
        $at = (new DateTimeImmutable('@'.(int)$row['ts']))->setTimezone(new DateTimeZone('Asia/Tokyo'));
        $out .= '<li><time datetime="'.e($at->format('c')).'">'.e($at->format('H:i:s')).'</time><div><span class="admin-access-path">'.e($row['path']).'</span><small>'.e(ACCESS_CLIENTS[$row['client']]).'</small></div><span class="admin-access-status'.($row['status']>=400?' is-error':'').'" aria-label="HTTP応答 '.(int)$row['status'].'">'.(int)$row['status'].'</span></li>';
    }
    if (!$r['rows']) $out .= '<li class="admin-access-empty">'.(!$r['available']?'履歴は未取得です。':(($r['partial']||$r['invalid'])?'読み取れた範囲に公開ページアクセスはありません。':'今日の公開ページアクセスはまだありません。')).'</li>';
    return $out.'</ol><details class="admin-access-summary-method"><summary>数え方</summary><p>一般ブラウザーのみ。Codex・AI・bot・自動操作・管理画面・分類不明を除外しています。画像・API・404・不審な探索は閲覧に含めません。UUは推定人数です。</p><p>参考PVは、保存した閲覧数から自動巡回の疑いを引いた日別の値です。未判定の日は合計せず、比較もしません。</p></details></section>';
}

function admin_access_logs(): string {
    require_user(true);
    require_once __DIR__.'/access-lifetime-view.php';
    $period=input($_GET,'period',10);
    if (isset(ACCESS_PERIODS[$period])) {
        require_once __DIR__.'/access-analytics-view.php';
        return access_lifetime_view($period);
    }
    $o=access_options();
    $r=access_monthly_resumable($o)?access_monthly_report($o,$_SESSION['monthly_access']):access_report($o);
    $uu=access_unique_report($o);
    if (input($_GET,'export',10)==='csv') {
        if (access_csv_ready($r)) access_csv_download($o,$r,$uu);
        // Show the page and its progress instead. The status keeps it from being saved as a CSV.
        if (!headers_sent()) http_response_code(409);
    }
    require_once __DIR__.'/access-analytics-view.php';
    return access_analytics_view($o,$r,$uu);
}
