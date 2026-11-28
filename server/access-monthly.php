<?php
declare(strict_types=1);

// This checkpoint belongs to the authenticated admin session. It contains counters
// and file offsets, never individual requests, visitor identities or raw records.
function access_monthly_options(array $o): bool {
    return $o['mode']==='views' && $o['q']==='' && $o['content']==='all'
        && $o['compare']==='previous' && $o['end']-$o['start']===30*86400
        && $o['end']<=(new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo')))->getTimestamp()
        && ($o['tab']??'paths')!=='requests';
}

function access_monthly_revision(array $o,array $p): string {
    $hash=hash_init('sha256');
    hash_update($hash,json_encode([__DIR__,$o['from'],$o['to']],JSON_THROW_ON_ERROR));
    foreach (['quality.json','secret.key'] as $name) {
        $stat=@stat(access_visitor_dir().'/'.$name);
        hash_update($hash,json_encode($stat?access_range_signature($stat):null));
    }
    $q=access_visitor_db()->prepare('SELECT day,visitor,reason FROM excluded_visitors WHERE day BETWEEN ? AND ? ORDER BY day,visitor');
    $q->execute([$p['from'],$o['to']]);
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
    return $files;
}

function access_monthly_same_files(array $snapshot,array $current): bool {
    if (array_keys($snapshot)!==array_keys($current)) return false;
    foreach ($snapshot as $name=>$old) {
        $new=$current[$name];
        if ($new===$old) continue;
        // Pin the original EOF while Caddy appends to its live log.
        if ($name!=='access-v3.log' || $new[0]!==$old[0] || $new[1]!==$old[1] || $new[2]<=$old[2]) return false;
    }
    return true;
}

function access_monthly_step(array $o,?array &$state,int $maxLines=200000,int $maxBytes=67108864,float $seconds=3.5): array {
    $started=microtime(true);
    $prior=access_previous_options($o);
    $empty=access_report_empty();
    try {
        $files=access_monthly_files();
        $revision=access_monthly_revision($o,$prior);
        if (!$state || $state['revision']!==$revision || time()-$state['created']>300
            || !access_monthly_same_files($state['files'],$files)) {
            $state=['revision'=>$revision,'created'=>time(),'files'=>$files,'index'=>0,'offset'=>0,
                'current'=>$empty,'prior'=>$empty,'progress'=>0,'observed'=>[]];
        }
        $total=&$state['current']; $prev=&$state['prior']; $names=array_keys($files);
        $total['available']=true;
        $lines=0; $bytes=0; $memo=[]; $ranges=access_saved_ranges();
        $lookup=static function($day,$id) use (&$memo) {
            $key=$day.$id;
            if (count($memo)>=2048) $memo=[];
            if (!array_key_exists($key,$memo)) $memo[$key]=access_known_exclusion($day,$id);
            return $memo[$key];
        };
        while ($state['index']<count($names)) {
            $name=$names[$state['index']]; $limit=$state['files'][$name][2];
            $range=$ranges[$name]??null;
            if ($state['offset']===0 && ($range['signature']??null)===$files[$name]
                && is_numeric($range['first']??null) && is_numeric($range['last']??null)
                && ($range['last']<$prior['start'] || $range['first']>=$o['end'])) {
                $total['oldest']=min($total['oldest']??$range['first'],$range['first']);
                $total['latest']=max($total['latest']??0,$range['last']); $state['index']++; continue;
            }
            $f=fopen(access_log_dir().'/'.$name,'rb');
            if (!$f) throw new RuntimeException('Open failed');
            try {
                if (!access_monthly_same_files([$name=>$state['files'][$name]],[$name=>access_range_signature(fstat($f))])
                    || fseek($f,$state['offset'])!==0) throw new RuntimeException('Snapshot changed');
                while ($state['offset']<$limit) {
                    if ($lines>=$maxLines || $bytes>=$maxBytes-65536 || ($lines%128===0 && microtime(true)-$started>=$seconds)) break 2;
                    $remaining=$limit-$state['offset'];
                    $line=fgets($f,min(65537,$remaining+1));
                    if ($line===false) throw new RuntimeException('Read failed');
                    $length=strlen($line);
                    $state['offset']+=$length; $state['progress']+=$length; $bytes+=$length; $lines++;
                    if (!str_ends_with($line,"\n")) {
                        if ($state['offset']!==$limit) throw new RuntimeException('Long record');
                        if ($name!=='access-v3.log') $total['invalid']++;
                        continue;
                    }
                    $row=access_entry($line,$lookup,$prior['start'],$o['end']);
                    if (!$row) {
                        $bad=json_decode($line,true,32);$ts=$bad['ts']??null;
                        if (!is_numeric($ts)||($ts>=$prior['start']&&$ts<$o['end'])) $total['invalid']++;
                        continue;
                    }
                    $ts=$row['ts'];
                    $total['oldest']=min($total['oldest']??$ts,$ts);
                    $total['latest']=max($total['latest']??$ts,$ts);
                    if ($ts<$prior['start']||$ts>=$o['end']) continue;
                    $day=gmdate('Y-m-d',(int)$ts+9*3600);
                    $state['observed'][$day]=true;
                    if ($ts<$o['start']) access_aggregate_row($prev,$row,$prior);
                    else access_aggregate_row($total,$row,$o);
                }
            } finally { fclose($f); }
            $state['index']++; $state['offset']=0;
        }
        clearstatcache();
        if (!access_monthly_same_files($state['files'],access_monthly_files()) || ($lines && $revision!==access_monthly_revision($o,$prior)))
            throw new RuntimeException('Classification or log snapshot changed');
        $total['scanned_bytes']+=$bytes; $total['scanned_lines']+=$lines;
        $total['elapsed_ms']=round(($total['elapsed_ms']??0)+(microtime(true)-$started)*1000,1);
        $result=$total;
        if ($state['index']<count($names)) {
            $result['partial']=true;
            $result['reasons']['monthly-in-progress']=true;
            $result['resume_progress']=$state['progress'];
        }
        foreach (['available','partial','invalid','oldest','latest','reasons','as_of'] as $key) $prev[$key]=$result[$key];
        $result['previous']=$prev;
        $result['observed_days']=$state['observed'];
        $result['previous']['observed_days']=$state['observed'];
        foreach (['paths','referrers'] as $key) {
            $sort=static fn($a,$b)=>($b['count']<=>$a['count'])?:strcmp($a['host'].($a['path']??''),$b['host'].($b['path']??''));
            uasort($result[$key],$sort); uasort($result['previous'][$key],$sort);
        }
        return $result;
    } catch (Throwable) {
        $state=null;
        $empty['partial']=true; $empty['reasons']['read-or-classification-error']=true;
        return $empty+['previous'=>$empty];
    }
}
