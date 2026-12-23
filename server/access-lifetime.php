<?php
declare(strict_types=1);
// CLI worker. The admin request only reads the published aggregate.
require_once __DIR__.'/core.php';
require_once __DIR__.'/access-logs.php';
require_once __DIR__.'/access-crawl-reference.php';

function lifetime_directory(string $path): DirectoryIterator {
    if (is_link($path) || !is_dir($path)) throw new RuntimeException('Invalid analytics directory');
    return new DirectoryIterator($path);
}

// A manifest without a gzip (or vice versa) must never disappear from the total.
function lifetime_archives(string $root, string $pattern): array {
    $archives=[];
    $dir=$root.'/archive';
    if (!file_exists($dir) && !is_link($dir)) return [];
    foreach (lifetime_directory($dir) as $period) {
        if ($period->isDot()) continue;
        foreach (lifetime_directory($period->getPathname()) as $file) {
            if (!preg_match($pattern,$file->getFilename(),$m)) continue;
            if ($file->isLink() || !$file->isFile()) throw new RuntimeException('Invalid archive file');
            $key=$m[1];
            if (isset($archives[$key][$m[2]])) throw new RuntimeException('Ambiguous archive source');
            $archives[$key][$m[2]]=$file->getPathname();
        }
    }
    foreach ($archives as $key=>&$archive) {
        if (!isset($archive['json'],$archive['gz']) || dirname($archive['json'])!==dirname($archive['gz'])) {
            throw new RuntimeException('Missing archive or manifest');
        }
        $meta=json_decode(file_get_contents($archive['json']),true,16,JSON_THROW_ON_ERROR);
        if (($meta['verified']??false)!==true || !is_int($meta['bytes']??null)
            || !preg_match('/^[a-f0-9]{64}$/D',$meta['sha256']??'')) throw new RuntimeException('Invalid archive manifest');
        $archive['meta']=$meta;
    }
    return $archives;
}

function lifetime_archive_lines(array $archive): Generator {
    $stream=gzopen($archive['gz'],'rb');
    if (!$stream) throw new RuntimeException('Unreadable gzip');
    $hash=hash_init('sha256');
    $bytes=0;
    try {
        while (!gzeof($stream)) {
            $line=gzgets($stream,1048578);
            if (($line===false || $line==='') && gzeof($stream)) break;
            if (!is_string($line) || !str_ends_with($line,"\n")) throw new RuntimeException('Incomplete archive record');
            $bytes+=strlen($line);
            hash_update($hash,$line);
            yield $line;
        }
        if ($bytes!==$archive['meta']['bytes'] || hash_final($hash)!==$archive['meta']['sha256']) {
            throw new RuntimeException('Archive verification failed');
        }
    } finally { gzclose($stream); }
}

function lifetime_live_files(string $root): array {
    $files=[];
    foreach (lifetime_directory($root) as $file) {
        if (!preg_match('/^access(?:-v[0-9]+)?(?:-[0-9T.Z:+-]+(?:-(?:size|time))?)?\.log$/D',$file->getFilename())) continue;
        if ($file->isLink() || !$file->isFile()) throw new RuntimeException('Invalid log file');
        $files[$file->getFilename()]=[$file->getInode(),$file->getSize()];
    }
    ksort($files);
    return $files;
}

function lifetime_raw_lines(string $path, int $size): Generator {
    $stream=fopen($path,'rb');
    if (!$stream) throw new RuntimeException('Unreadable log');
    try {
        while ($size>0) {
            $line=fgets($stream,min(1048578,$size+1));
            if ($line===false) throw new RuntimeException('Log changed during read');
            $size-=strlen($line);
            if (!str_ends_with($line,"\n")) {
                if ($size===0 && basename($path)==='access-v3.log') break; // Writer is mid-record.
                throw new RuntimeException('Incomplete log record');
            }
            yield $line;
        }
    } finally { fclose($stream); }
}

function lifetime_build(?DateTimeImmutable $now=null): array {
    $root=access_log_dir();
    $visitors=access_visitor_dir();
    $now??=new DateTimeImmutable();
    $asOf=gmdate('c',$now->getTimestamp());
    $crawl=new AccessCrawlReference($now);
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->setTime(0,0);
    $search=new AccessSearchUU(access_retention_start($today)->getTimestamp(),$today->getTimestamp());
    $files=lifetime_live_files($root);
    $logs=lifetime_archives($root,'/^(access(?:-v[0-9]+)?(?:-[0-9T.Z:+-]+(?:-(?:size|time))?)?\.log)\.(gz|json)$/D');
    if (!$files && !$logs) throw new RuntimeException('No available log sources');
    $exclusions=lifetime_archives($visitors,'/^excluded-visitors-(\d{4}-\d{2}-\d{2})\.jsonl\.(gz|json)$/D');
    $lookup=static function(string $day,string $id) use ($exclusions): ?string {
        static $cachedDay=null,$reasons=[];
        if (isset($exclusions[$day]) && $day!==$cachedDay) {
            $reasons=[];
            foreach (lifetime_archive_lines($exclusions[$day]) as $line) {
                $r=json_decode($line,true,16,JSON_THROW_ON_ERROR);
                if (($r['day']??null)!==$day || !preg_match('/^[a-f0-9]{64}$/D',$r['visitor']??'')
                    || !in_array($r['reason']??null,['ai','automation'],true)) throw new RuntimeException('Invalid archived exclusion');
                $reasons[$r['visitor']]=$r['reason'];
            }
            $cachedDay=$day;
        }
        return ($day===$cachedDay ? $reasons[$id]??null : null) ?? access_known_exclusion($day,$id);
    };
    $days=[];
    $first=$last=null;
    $invalid=0;
    $consume=static function(iterable $lines) use (&$days,&$first,&$last,&$invalid,$lookup,$crawl,$search) {
        foreach ($lines as $line) {
            $r=access_entry($line,$lookup,strictIdentity:true);
            if ($r===null) { $invalid++; continue; }
            $ts=$r['ts'];
            $first=min($first??$ts,$ts);
            $last=max($last??$ts,$ts);
            $day=gmdate('Y-m-d',(int)$ts+9*3600);
            $days[$day]??=['views'=>0,'requests'=>0,'4xx'=>0,'5xx'=>0]+array_fill_keys(array_keys(ACCESS_TRAFFIC),0)+['guarded'=>0];
            $days[$day]['requests']++;
            $days[$day][$r['traffic']]++;
            if ($r['guarded']) $days[$day]['guarded']++;
            $searchDay=$search->observe($ts);
            if ($r['path']==='/_access/visit') $crawl->addNotice($day,$r);
            if (access_exclusion($r)===null) {
                $days[$day]['views']++;
                $crawl->addView($day,$r,$line);
                $search->view($searchDay,$r,$line);
            }
            if ($r['status']>=400) $days[$day][intdiv($r['status'],100).'xx']++;
        }
    };
    foreach ($logs as $name=>$archive) {
        if (($archive['meta']['source']??null)!==$name) throw new RuntimeException('Archive filename mismatch');
        if (isset($files[$name]) && hash_file('sha256',$root.'/'.$name)!==$archive['meta']['sha256']) {
            throw new RuntimeException('Conflicting archived and live log');
        }
    }
    foreach (array_diff_key($files,$logs) as $name=>[$inode,$size]) {
        $consume(lifetime_raw_lines($root.'/'.$name,$size));
    }
    clearstatcache();
    $after=lifetime_live_files($root);
    if (array_keys($after)!==array_keys($files)) throw new RuntimeException('Log rotation during build');
    foreach ($files as $name=>[$inode,$size]) {
        if ($after[$name][0]!==$inode || $after[$name][1]<$size || ($after[$name][1]!==$size && $name!=='access-v3.log')) {
            throw new RuntimeException('Log replaced during build');
        }
    }
    foreach ($logs as $archive) $consume(lifetime_archive_lines($archive));
    krsort($days);
    return ['version'=>3,'traffic_rule'=>'unused-path-v1','as_of'=>$asOf,'first'=>$first,'last'=>$last,'invalid'=>$invalid,'days'=>$days,
        'crawl_reference'=>$crawl->result($first,$last,$invalid),
        'search_uu'=>$search->result($first,$last,$invalid===0)];
}

function lifetime_publish(): void {
    $dir=access_visitor_dir();
    $lock=fopen($dir.'/.lifetime.lock','c');
    if (!$lock || !flock($lock,LOCK_EX|LOCK_NB)) throw new RuntimeException('Lifetime report is already running');
    try {
        // The retention job takes an exclusive lock while moving logs and exclusion rows.
        $maintenance=access_log_dir().'/.maintenance.lock';
        if (file_exists($maintenance)) {
            $reader=fopen($maintenance,'rb');
            if (!$reader || !flock($reader,LOCK_SH|LOCK_NB)) throw new RuntimeException('Retention job in progress');
        }
        $json=json_encode(lifetime_build(),JSON_THROW_ON_ERROR);
        $tmp=tempnam($dir,'.lifetime-');
        if ($tmp===false || dirname($tmp)!==realpath($dir)) throw new RuntimeException('Cannot create private report');
        try {
            if (file_put_contents($tmp,$json)!==strlen($json) || !rename($tmp,$dir.'/lifetime.json')) {
                throw new RuntimeException('Cannot publish lifetime report');
            }
        } finally { if (is_file($tmp)) unlink($tmp); }
    } finally { fclose($lock); }
}

if (PHP_SAPI==='cli' && realpath($_SERVER['SCRIPT_FILENAME']??'')===__FILE__) {
    lifetime_publish();
    echo "ACCESS_LIFETIME_OK\n";
}
