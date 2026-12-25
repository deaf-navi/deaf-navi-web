<?php
declare(strict_types=1);

// These checkpoints belong to the authenticated admin session. They contain counters and
// file offsets, for the history tab also the time and offset of its newest page views.
// Visitor identities, raw records and typed path searches never enter them.
const ACCESS_MONTHLY_STATES=3;
const ACCESS_MONTHLY_REFERRERS=1000;
const ACCESS_MONTHLY_HISTORY=10000;

// Page views over completed Japanese days, on every tab and with any path search.
// Investigation and today's figures always read the logs directly.
function access_monthly_resumable(array $o): bool {
    return $o['mode']==='views' && !($o['summary']??false)
        && in_array($o['compare']??'off',['previous','off'],true)
        && $o['end']>$o['start'] && ($o['end']-$o['start'])%86400===0
        && $o['end']<=(new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo')))->getTimestamp();
}

// A path search is typed by the user, so the session only holds its digest.
function access_monthly_scope(array $o): array {
    return [$o['from'],$o['to'],$o['content'],$o['compare']??'off',
        $o['q']===''?'':hash('sha256',($o['match']??'contains')."\0".$o['q']),
        ($o['tab']??'paths')==='requests'?'history':''];
}

function access_monthly_revision(array $o,?array $p): string {
    $hash=hash_init('sha256');
    hash_update($hash,json_encode(['v4',__DIR__,access_monthly_scope($o),$p['from']??null],JSON_THROW_ON_ERROR));
    // An in-place deployment changes the classifiers without changing __DIR__.
    foreach (glob(__DIR__.'/access-*.php')?:[] as $file) {
        $stat=@stat($file);
        hash_update($hash,json_encode([basename($file),$stat?access_range_signature($stat):null]));
    }
    foreach (['quality.json','secret.key'] as $name) {
        $stat=@stat(access_visitor_dir().'/'.$name);
        hash_update($hash,json_encode($stat?access_range_signature($stat):null));
    }
    $q=access_visitor_db()->prepare('SELECT day,visitor,reason FROM excluded_visitors WHERE day BETWEEN ? AND ? ORDER BY day,visitor');
    $q->execute([$p['from']??$o['from'],$o['to']]);
    while ($row=$q->fetch(PDO::FETCH_NUM)) hash_update($hash,json_encode($row,JSON_THROW_ON_ERROR));
    // Only changes to the cafe URL catalogue affect historical page classification.
    $file=(getenv('DEAFNAVI_DATA_DIR')?:'/srv/deafnavi/shared/directory').'/directory.sqlite';
    if (!is_file($file) || is_link($file)) throw new RuntimeException('Directory unavailable');
    $db=new PDO('sqlite:'.$file,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1000');
    foreach ($db->query('SELECT slug,kind,country_code FROM records ORDER BY slug,kind,country_code',PDO::FETCH_NUM) as $row)
        hash_update($hash,json_encode($row,JSON_THROW_ON_ERROR));
    return hash_final($hash);
}

function access_monthly_files(): array {
    clearstatcache();
    $dir=realpath(access_log_dir());
    if (!$dir || !is_readable($dir)) throw new RuntimeException('Log directory unavailable');
    $files=[];
    foreach (glob($dir.'/access*.log')?:[] as $path) {
        $name=basename($path);
        if (!preg_match('/^access(?:-v[0-9]+)?(?:-[0-9T.Z:+-]+(?:-(?:size|time))?)?\.log$/D',$name)) continue;
        if (is_link($path)||!is_file($path)||!is_readable($path)||dirname(realpath($path)?:'')!==$dir)
            throw new RuntimeException('Log file unavailable');
        $files[$name]=access_range_signature(stat($path));
    }
    if (!$files) throw new RuntimeException('No log files');
    // History positions rank equal times by file number, a direct read by file name.
    ksort($files,SORT_STRING);
    return $files;
}

function access_monthly_same_files(array $snapshot,array $current): bool {
    if (array_keys($snapshot)!==array_keys($current)) return false;
    foreach ($snapshot as $name=>$old) {
        $new=$current[$name];
        if ($new===$old) continue;
        // Pin the original EOF while Caddy appends to its live log.
        if ($name!==ACCESS_LOG_LIVE || $new[0]!==$old[0] || $new[1]!==$old[1] || $new[2]<=$old[2]) return false;
    }
    return true;
}

function access_monthly_usable(?array $state,string $revision,array $files,array $o): bool {
    if (($state['revision']??null)!==$revision || !access_monthly_same_files($state['files'],$files)) return false;
    // A finished report without any record after its last day may only be waiting for
    // the live log, so look again sooner. Other completed days cannot change.
    $waiting=$state['index']>=count($files) && ($state['current']['latest']??0)<$o['end'];
    return time()-$state['created']<=($waiting?300:1800);
}

// Referrer hosts are chosen by the client. Keep the session bounded without losing counts.
function access_monthly_count(array &$report,array $row,array $o): bool {
    $hosts=count($report['referrers']);
    if (!access_aggregate_row($report,$row,$o)) return false;
    if ($hosts>=ACCESS_MONTHLY_REFERRERS && count($report['referrers'])>$hosts) {
        $extra=array_pop($report['referrers']); $key='other:'.$extra['channel'];
        $report['referrers'][$key]??=['host'=>'その他の参照元','channel'=>$extra['channel'],'count'=>0];
        $report['referrers'][$key]['count']+=$extra['count'];
    }
    return true;
}

// Only counts, dates and short status words may enter the session.
function access_monthly_storable(mixed $value): bool {
    if (is_array($value)) {
        if (count($value)>400) return false;
        foreach ($value as $key=>$item)
            if (!(is_int($key)||access_monthly_storable($key)) || !access_monthly_storable($item)) return false;
        return true;
    }
    if (is_string($value)) return preg_match('/^(?:[a-z_-]{0,40}|\d{4}-\d{2}-\d{2}[0-9T:.+Z-]{0,25})$/D',$value)===1;
    return $value===null || is_scalar($value);
}

// A history position is a time, a file number and a byte offset in 18 bytes. Descending
// string order is the order of a direct read: newest, then file name, then later record.
function access_monthly_position(float $ts,int $file,int $offset): string {
    return pack('EnJ',$ts,65535-$file,$offset);
}

function access_monthly_newest(array $positions): array {
    rsort($positions,SORT_STRING);
    return array_slice($positions,0,ACCESS_MONTHLY_HISTORY);
}

// Read only the requested history page. Each record must still be the one that was counted.
function access_monthly_rows(array $o,array $state,callable $lookup): array {
    // 18 bytes are exactly 24 base64 characters, so a page can be cut out before decoding.
    $page=base64_decode(substr($state['history'],($o['page']-1)*$o['limit']*24,$o['limit']*24),true);
    if ($page==='') return [];
    $names=array_keys($state['files']); $open=[]; $rows=[]; $check=access_report_empty();
    try {
        foreach (str_split($page,18) as $position) {
            ['ts'=>$ts,'file'=>$file,'offset'=>$at]=unpack('Ets/nfile/Joffset',$position);
            $name=$names[65535-$file]??throw new RuntimeException('Position unavailable');
            if (!isset($open[$name])) {
                $open[$name]=fopen(access_log_dir().'/'.$name,'rb')?:throw new RuntimeException('Open failed');
                if (!access_monthly_same_files([$name=>$state['files'][$name]],[$name=>access_range_signature(fstat($open[$name]))]))
                    throw new RuntimeException('Snapshot changed');
            }
            $line=fseek($open[$name],$at)===0?fgets($open[$name],65537):false;
            $row=is_string($line)&&str_ends_with($line,"\n")?access_entry($line,$lookup,$o['start'],$o['end']):null;
            if (!$row || $row['ts']!==$ts || !access_aggregate_row($check,$row,$o)) throw new RuntimeException('Position changed');
            $rows[]=$row;
        }
    } finally {
        foreach ($open as $f) fclose($f);
    }
    return $rows;
}

function access_monthly_step(array $o,?array &$state,int $maxLines=200000,int $maxBytes=67108864,float $seconds=3.5): array {
    $started=microtime(true);
    $history=($o['tab']??'paths')==='requests';
    // The requested history page is read within the same budget.
    if ($history) { $maxLines=max(1,$maxLines-$o['limit']); $maxBytes=max(131072,$maxBytes-$o['limit']*65536); }
    $prior=access_previous_options($o); $from=$prior['start']??$o['start'];
    $empty=access_report_empty(); $lines=0; $bytes=0;
    try {
        $files=access_monthly_files();
        $revision=access_monthly_revision($o,$prior);
        $search=null;
        if (!access_monthly_usable($state,$revision,$files,$o)) {
            $state=['revision'=>$revision,'batch'=>bin2hex(random_bytes(8)),'created'=>time(),'files'=>$files,'index'=>0,'offset'=>0,'split'=>false,'open'=>null,
                'current'=>['available'=>true]+$empty,'prior'=>$prior?$empty:null,'progress'=>0,'observed'=>[],'history'=>''];
            // Search UU needs identities, so it is measured only when one step reads everything.
            $search=new AccessSearchUU($o['start'],$o['end']);
        }
        $names=array_keys($files); $memo=[]; $learned=[];
        $positions=$state['history']!=='' && $state['index']<count($names)?str_split(base64_decode($state['history'],true),18):[];
        $saved=access_saved_ranges(); $index=access_maintenance_state()['file_index']??[];
        $lookup=static function($day,$id) use (&$memo) {
            $key=$day.$id;
            if (count($memo)>=2048) $memo=[];
            if (!array_key_exists($key,$memo)) $memo[$key]=access_known_exclusion($day,$id);
            return $memo[$key];
        };
        while ($state['index']<count($names)) {
            $name=$names[$state['index']]; $limit=$state['files'][$name][2];
            $range=$state['offset']===0?access_log_range_known($name,$files[$name],$saved,$index):null;
            if ($range!==null && ($range['last']<$from || $range['first']>=$o['end'])) {
                access_log_seen($state['current'],(float)$range['first'],(float)$range['last']);
                $state['progress']+=$limit; $state['index']++; continue;
            }
            $f=fopen(access_log_dir().'/'.$name,'rb');
            if (!$f) throw new RuntimeException('Open failed');
            $spans=[];
            try {
                $signature=access_range_signature(fstat($f));
                if (!access_monthly_same_files([$name=>$state['files'][$name]],[$name=>$signature])) throw new RuntimeException('Snapshot changed');
                $learn=$name===ACCESS_LOG_LIVE || max($signature[3],$signature[4])<time();
                $known=access_log_spans_load($name,$signature,$saved,$f); $skip=[];
                foreach ($known as $span)
                    if ($span[1]<=$limit && ($span[3]<$from || $span[2]>=$o['end'])) $skip[$span[0]]=$span;
                if (fseek($f,$state['offset'])!==0) throw new RuntimeException('Seek failed');
                while ($state['offset']<$limit) {
                    $at=$state['offset'];
                    if (isset($skip[$at])) {
                        [,$to,$first,$last]=$skip[$at];
                        access_log_spans_close($state['open'],$spans);
                        access_log_seen($state['current'],(float)$first,(float)$last);
                        $state['progress']+=$to-$at; $state['offset']=$to;
                        if (fseek($f,$to)!==0) throw new RuntimeException('Seek failed');
                        continue;
                    }
                    // Every step reads at least one block, however long its validation took.
                    if ($lines>=$maxLines || $bytes>=$maxBytes-65536 || ($lines>0 && $lines%128===0 && microtime(true)-$started>=$seconds)) break 2;
                    $line=fgets($f,min(65537,$limit-$at+1));
                    if ($line===false) throw new RuntimeException('Read failed');
                    $length=strlen($line);
                    $state['offset']+=$length; $state['progress']+=$length; $bytes+=$length; $lines++;
                    if (!str_ends_with($line,"\n")) {
                        $tail=$state['offset']===$limit;
                        // The live log's unfinished last line is simply not written yet.
                        if (!$tail || !access_log_pending_write($name)) {
                            // An oversized record takes several reads but is one unusable record.
                            if (!$state['split']) $state['current']['invalid']++;
                            access_log_spans_add($state['open'],$spans,$at,$state['offset'],null);
                        }
                        $state['split']=!$tail;
                        continue;
                    }
                    if ($state['split']) {
                        $state['split']=false;
                        access_log_spans_add($state['open'],$spans,$at,$state['offset'],null);
                        continue;
                    }
                    if ($line==="\n") continue;
                    $row=access_entry($line,$lookup,$from,$o['end']);
                    access_log_spans_add($state['open'],$spans,$at,$state['offset'],$row['ts']??null);
                    if (!$row) {
                        $bad=json_decode($line,true,32); $ts=$bad['ts']??null;
                        if (!is_numeric($ts)||($ts>=$from&&$ts<$o['end'])) $state['current']['invalid']++;
                        continue;
                    }
                    $ts=$row['ts'];
                    access_log_seen($state['current'],$ts,$ts);
                    if ($ts<$from||$ts>=$o['end']) continue;
                    $state['observed'][gmdate('Y-m-d',(int)$ts+9*3600)]=true;
                    if ($prior && $ts<$o['start']) { access_monthly_count($state['prior'],$row,$prior); continue; }
                    $searchDay=$search?->observe($ts);
                    if (!access_monthly_count($state['current'],$row,$o)) continue;
                    $search?->view($searchDay,$row,substr($line,0,-1));
                    if (!$history) continue;
                    $positions[]=access_monthly_position($ts,$state['index'],$at);
                    if (count($positions)>=2*ACCESS_MONTHLY_HISTORY) $positions=access_monthly_newest($positions);
                }
                access_log_spans_close($state['open'],$spans);
            } finally {
                if ($spans && $learn) $learned+=access_log_spans_entry($name,$f,$signature,$saved,$known,$spans);
                fclose($f);
            }
            $state['index']++; $state['offset']=0; $state['split']=false;
        }
        if ($positions) $state['history']=base64_encode(implode('',access_monthly_newest($positions)));
        $rows=$history && $state['index']>=count($names)?access_monthly_rows($o,$state,$lookup):[];
        if (!access_monthly_same_files($state['files'],access_monthly_files()) || (($lines || $rows) && $revision!==access_monthly_revision($o,$prior)))
            throw new RuntimeException('Classification or log snapshot changed');
        if ($learned) access_save_ranges(array_intersect_key($learned+$saved,$files));
        $state['current']['scanned_bytes']+=$bytes; $state['current']['scanned_lines']+=$lines;
        // The rows are only returned. The checkpoint keeps their positions.
        $result=['rows'=>$rows]+$state['current']; $keep=true;
        if ($state['index']<count($names)) {
            $result['partial']=true;
            $result['reasons']['monthly-in-progress']=true;
            $result['resume_progress']=$state['progress'];
            $result['resume_batch']=$state['batch'];
        } elseif ($search!==null) {
            $result['search_uu']=$search->result($result['oldest'],$result['latest'],!$result['invalid'],$started+4);
            // Repeat a one-step report instead of storing an unfinished or unexpected measurement.
            $keep=microtime(true)<$started+4 && access_monthly_storable($result['search_uu']);
            if ($keep) $state['search_uu']=$result['search_uu'];
        } elseif (array_key_exists('search_uu',$state)) $result['search_uu']=$state['search_uu'];
        $result['elapsed_ms']=$state['current']['elapsed_ms']=round(($state['current']['elapsed_ms']??0)+(microtime(true)-$started)*1000,1);
        $result['history_limited']=$result['total']>10000;
        $result['observed_days']=$state['observed'];
        $before=$state['prior'];
        if ($before!==null)
            foreach (['available','partial','invalid','oldest','latest','reasons','as_of','observed_days'] as $key) $before[$key]=$result[$key];
        foreach (['paths','referrers'] as $key) {
            $sort=static fn($a,$b)=>($b['count']<=>$a['count'])?:strcmp($a['host'].($a['path']??''),$b['host'].($b['path']??''));
            uasort($result[$key],$sort);
            if ($before!==null) uasort($before[$key],$sort);
        }
        krsort($result['days']);
        $result['previous']=$before;
        if (!$keep) $state=null;
        return $result;
    } catch (Throwable) {
        $state=null;
        // A rotation can also happen after opening a file, in the middle of this step.
        // Discard every counter and let the next request start from a fresh snapshot.
        try {
            if (isset($files) && !access_monthly_same_files($files,access_monthly_files())) {
                $empty['available']=$empty['partial']=$empty['reasons']['monthly-in-progress']=true;
                $empty['resume_progress']=0;
                $empty['resume_batch']=bin2hex(random_bytes(8));
                return $empty+['previous'=>$prior?$empty:null];
            }
        } catch (Throwable) { /* The directory itself is unavailable. */ }
        $empty['partial']=true; $empty['reasons']['read-or-classification-error']=true; $empty['scanned_lines']=$lines;
        return $empty+['previous'=>$prior?$empty:null];
    }
}

// Two browser tabs with different conditions must not reset each other's progress.
function access_monthly_report(array $o,?array &$store,int $maxLines=200000): array {
    $store=array_filter($store??[],static fn($s)=>is_array($s)&&isset($s['revision'],$s['created'])&&time()-$s['created']<=1800);
    $key=implode('|',access_monthly_scope($o));
    $state=$store[$key]??null; unset($store[$key]);
    $report=access_monthly_step($o,$state,$maxLines);
    if ($state!==null) $store[$key]=$state;
    $store=array_slice($store,-ACCESS_MONTHLY_STATES,null,true);
    if ($report['available'] || $report['scanned_lines']) return $report;
    // The snapshot could not be validated and nothing was read yet. Show what a direct
    // read can still find, but never as a complete result.
    $failed=$report['reasons']; $report=access_report($o);
    if ($report['available']) {
        $report['partial']=true; $report['reasons']+=$failed;
        if ($report['previous']!==null) { $report['previous']['partial']=true; $report['previous']['reasons']+=$failed; }
    }
    return $report;
}
