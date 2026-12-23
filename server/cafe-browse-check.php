<?php
declare(strict_types=1);
require_once __DIR__.'/access-crawl-rate.php';
require_once __DIR__.'/cafe-check-metrics.php';

const CAFE_CHECK_LISTS=['/connect/sign-cafe/','/connect/sign-cafe/overseas/'];
const CAFE_CHECK_WAIT=3;

// Independent of analytics, admin sessions, cookies and dn_client markers.
// Only the two list GETs and their origin-validated display notices participate.
function cafe_check_transition(array &$entry,string $event,float $now,string $answer=''): array {
    $minute=intdiv((int)$now,60);
    foreach (['views','posts'] as $kind) {
        $entry[$kind]??=[];
        foreach ($entry[$kind] as $m=>$_) if ($m<$minute-10 || $m>$minute) unset($entry[$kind][$m]);
    }
    if ($event==='notice') {
        $entry['posts'][$minute]=($entry['posts'][$minute]??0)+1;
        return [];
    }
    if (isset($entry['issued']) && ($entry['issued']>$now || $now-$entry['issued']>=600)) {
        // Keep challenging a continuous stream. A quiet connection expires
        // instead, and never needs a permanent exception to get back in.
        $entry=($entry['until']??0)>$now ? ['issued'=>$now,'token'=>bin2hex(random_bytes(24))] : [];
    }
    if ($event==='answer') {
        if (!isset($entry['token']) || !hash_equals($entry['token'],$answer)) return ['expired'=>true];
        if ($now-$entry['issued']>=CAFE_CHECK_WAIT) {
            $entry=[];
            return ['confirmed'=>true];
        }
    } elseif (!isset($entry['token'])) {
        // Close the minute before evaluating it so JS has time to arrive.
        $views=$entry['views']??[];
        $posts=$entry['posts']??[];
        unset($views[$minute],$posts[$minute]);
        if (!crawl_sustained($views,$posts)) {
            $entry['views'][$minute]=($entry['views'][$minute]??0)+1;
            return [];
        }
        $entry=['issued'=>$now,'token'=>bin2hex(random_bytes(24))];
    }
    return ['token'=>$entry['token'],'wait'=>max(0,(int)ceil(CAFE_CHECK_WAIT-($now-$entry['issued'])))];
}

function cafe_check_update(string $event,string $answer=''): array {
    $ip=@inet_pton($_SERVER['REMOTE_ADDR']??'');
    $ua=$_SERVER['HTTP_USER_AGENT']??'';
    if (!$ip) return [];
    // Do not load sessions, the directory DB or the analytics key on this path.
    $base=getenv('DEAFNAVI_DATA_DIR')?:'/srv/deafnavi/shared/directory';
    $dir=$base.'/.cafe-check';
    $file=$dir.'/counts.json';
    $lock=null;
    $temp=null;
    try {
        if (!is_dir($base) || is_link($dir) || (!is_dir($dir) && !@mkdir($dir,0700) && !is_dir($dir))
            || is_link($file) || is_link($dir.'/lock')) throw new RuntimeException();
        $lock=@fopen($dir.'/lock','c');
        if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException();
        clearstatcache(true,$file);
        if (is_file($file) && filesize($file)>2097152) throw new RuntimeException();
        $state=is_file($file)?json_decode((string)@file_get_contents($file),true,12,JSON_THROW_ON_ERROR):[];
        $now=microtime(true);
        $day=gmdate('Y-m-d',(int)$now+32400);
        if (($state['day']??null)!==$day) $state=['day'=>$day,'salt'=>bin2hex(random_bytes(32)),'entries'=>[]];
        $entries=&$state['entries'];
        foreach ($entries as $k=>$record) if ($record['until']<=$now) unset($entries[$k]);
        $key=hash_hmac('sha256',$ip."\0".$ua,$state['salt']);
        if (!isset($entries[$key])) {
            if ($event!=='get') return [];
            if (count($entries)>=2048) throw new RuntimeException();
            $entries[$key]=[];
        }
        $result=cafe_check_transition($entries[$key],$event,$now,$answer);
        if (!$entries[$key]) unset($entries[$key]);
        else $entries[$key]['until']=$now+600;
        $bytes=json_encode($state,JSON_THROW_ON_ERROR);
        if (strlen($bytes)>2097152) throw new RuntimeException();
        $temp=@tempnam($dir,'.check-');
        if (!$temp || dirname($temp)!==realpath($dir) || @file_put_contents($temp,$bytes)!==strlen($bytes)
            || !@rename($temp,$file)) throw new RuntimeException();
        return $result;
    } catch (Throwable) {
        // Loss of this optional throttle must never take the directory offline.
        error_log('Deaf Navi cafe browsing check unavailable');
        return [];
    } finally {
        if ($temp && is_file($temp)) @unlink($temp);
        if (is_resource($lock)) fclose($lock);
    }
}

function cafe_browse_check(string $path): void {
    $method=$_SERVER['REQUEST_METHOD']??'';
    if (!in_array($path,CAFE_CHECK_LISTS,true) || !in_array($method,['GET','POST'],true)) return;
    $post=$method==='POST';
    if ($post && !isset($_POST['cafe_continue'])) return;
    $origin=getenv('DEAFNAVI_LOCAL_TEST')==='1'?'http://'.($_SERVER['HTTP_HOST']??''):BASE;
    if ($post && (($_SERVER['HTTP_ORIGIN']??$origin)!==$origin || !is_string($_POST['cafe_continue']))) {
        fail('確認画面を開き直してください。',403);
    }
    $check=$post?cafe_check_update('answer',$_POST['cafe_continue']):cafe_check_update('get');
    cafe_metrics_record($path,$post,$check);
    if (!$post && !$check) return;
    if ($post && !isset($check['token'])) {
        // An expired or invalid answer cannot clear the counter. Re-evaluate
        // on GET and never redirect to a URL supplied by the form.
        $query=str_replace(["\r","\n"],'',$_SERVER['QUERY_STRING']??'');
        header('Location: '.$path.($query!==''?'?'.$query:''),true,303);
        exit;
    }
    http_response_code(429);
    header('Retry-After: '.max(1,$check['wait']));
    header('X-Robots-Tag: noindex, nofollow');
    header('Cache-Control: private, no-store');
    $en=($_GET['lang']??'')==='en';
    $title=$en?'Confirm your visit':'閲覧の確認';
    $message=$en?'Many pages have been requested from this connection.':'同じ接続元から短時間に多くのアクセスがありました。';
    $help=$en?'Wait 3 seconds, then select “Continue”. Your filters will be kept.':'3秒ほど待ってから「閲覧を続ける」を押してください。絞り込み条件はそのままです。';
    if ($post) $help=$en?'Please wait 3 seconds and try again.':'まだ確認できません。あと3秒ほど待って、もう一度押してください。';
    $button=$en?'Continue':'閲覧を続ける';
    echo '<!doctype html><html lang="'.($en?'en':'ja').'"><head><meta charset="utf-8">'
        .'<meta name="viewport" content="width=device-width, initial-scale=1"><title>'.$title.' | Deaf Navi</title>'
        .'<link rel="stylesheet" href="/directory.css?v=20261224check"></head>'
        .'<body class="dn-directory dn-cafe-theme"><main class="dn-main dn-browse-check">'
        .'<a href="/" class="dn-browse-home"><img src="/icons/favicon-48.png" width="32" height="32" alt="">Deaf Navi</a>'
        .'<section aria-labelledby="check-title"><h1 id="check-title">'.$title.'</h1><p>'.$message.'</p>'
        .'<form method="post"><input type="hidden" name="cafe_continue" value="'.e($check['token']).'">'
        .'<p id="check-help">'.$help.'</p><button type="submit" aria-describedby="check-help">'.$button.'</button></form>'
        .'</section></main></body></html>';
    exit;
}
