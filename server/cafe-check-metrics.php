<?php
declare(strict_types=1);

// Separate from the temporary rate-limit state. No connection keys, answers,
// user-agent strings, URLs or search filters are written to the daily report.
function cafe_metrics_file(): string {
    return (getenv('DEAFNAVI_DATA_DIR')?:'/srv/deafnavi/shared/directory').'/.cafe-check/daily.json';
}

function cafe_metrics_read(): ?array {
    $file=cafe_metrics_file();
    if (is_link(dirname($file)) || is_link($file)) throw new RuntimeException();
    if (!is_file($file)) return null;
    if (filesize($file)>2097152) throw new RuntimeException();
    $data=json_decode((string)@file_get_contents($file),true,8,JSON_THROW_ON_ERROR);
    if (($data['version']??null)!==1 || !is_int($data['start']??null) || !is_array($data['days']??null)) throw new RuntimeException();
    foreach ($data['days'] as $day=>$areas) {
        if (!is_string($day) || !preg_match('/^\d{4}-\d\d-\d\d$/D',$day) || !is_array($areas)) throw new RuntimeException();
        foreach ($areas as $area=>$row) {
            if (!in_array($area,['cafe','cafe_overseas'],true) || !is_array($row)) throw new RuntimeException();
            foreach (['shown','pressed','confirmed'] as $key) {
                if (!is_int($row[$key]??null) || $row[$key]<0) throw new RuntimeException();
            }
            if ($row['confirmed']>$row['pressed']) throw new RuntimeException();
        }
    }
    return $data;
}

// GET challenge = display. Valid early POST = press + redisplay.
// Valid completed POST = press + completion. A redirect alone proves nothing.
function cafe_metrics_record(string $path,bool $post,array $check): void {
    $file=cafe_metrics_file();
    $shown=isset($check['token']);
    $confirmed=$post && ($check['confirmed']??false)===true;
    if (!$shown && !$confirmed && ($post || is_file($file))) return;
    if (($shown || $confirmed) && (in_array($_GET['dn_client']??null,['codex','openai','automation'],true)
        || preg_match('/codex|openai|automation/i',$_SERVER['HTTP_X_DEAFNAVI_CLIENT']??'')
        || str_contains($_SERVER['HTTP_USER_AGENT']??'','Codex-DeafNavi-Verification'))) return;
    $dir=dirname($file);
    $lock=$tmp=null;
    try {
        if (!is_dir($dir) || is_link($dir) || is_link($file.'.lock')) throw new RuntimeException();
        $lock=@fopen($file.'.lock','c');
        if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException();
        clearstatcache(true,$file);
        $now=time();
        $data=cafe_metrics_read()??['version'=>1,'start'=>$now,'days'=>[]];
        if ($shown || $confirmed) {
            $day=gmdate('Y-m-d',$now+32400);
            $area=$path==='/connect/sign-cafe/'?'cafe':'cafe_overseas';
            $row=&$data['days'][$day][$area];
            $row??=['shown'=>0,'pressed'=>0,'confirmed'=>0];
            if ($shown) $row['shown']++;
            if ($post) $row['pressed']++;
            if ($confirmed) $row['confirmed']++;
            unset($row);
        }
        $data['days']=(object)$data['days'];
        $json=json_encode($data,JSON_THROW_ON_ERROR);
        $tmp=@tempnam($dir,'.daily-');
        if (!$tmp || dirname($tmp)!==realpath($dir) || @file_put_contents($tmp,$json)!==strlen($json)
            || !@rename($tmp,$file)) throw new RuntimeException();
    } catch (Throwable) {
        // The optional measurement must not block a visit or prevent a retry.
        error_log('Deaf Navi cafe check measurement unavailable');
    } finally {
        if ($tmp && is_file($tmp)) @unlink($tmp);
        if (is_resource($lock)) fclose($lock);
    }
}
