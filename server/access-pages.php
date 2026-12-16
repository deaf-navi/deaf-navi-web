<?php
declare(strict_types=1);

const ACCESS_TRAFFIC = ['normal'=>'通常アクセス','error'=>'エラー（探索を除く）','probe'=>'不正アクセスを狙った探索の疑い'];
const ACCESS_TRAFFIC_FILTERS = ['all'=>'すべて'] + ACCESS_TRAFFIC + ['internal404'=>'サイト内参照の404','probe_review'=>'探索対象で404以外'];
// Shared with the edge matcher. The parity check is in access-analytics.test.php.
const ACCESS_GUARD_PATTERN = '(?i)(?:^/(?:wordpress/|wp/)?(?:wp-(?:admin|includes|content|json)(?:/|$)|(?:wp-login|wp-config|xmlrpc)[.]php(?:/|$))|^/(?:phpmyadmin|vendor/phpunit)(?:/|$)|/(?:[.]git(?:/|$)|[.]env(?:[.][a-z0-9_-]+)*(?:/|$)))';

function access_traffic_group(string $path,int $status,bool $guarded): string {
    if ($guarded || preg_match('~'.ACCESS_GUARD_PATTERN.'~',rawurldecode($path))) return 'probe';
    return $status>=400?'error':'normal';
}

const ACCESS_CONTENTS = ['web'=>'Deaf Navi Web','world_jp'=>'World-JP','world_original'=>'World-Original','events'=>'イベント','cafe'=>'手話カフェ','cafe_overseas'=>'手話カフェ 海外','guide'=>'暮らしのガイド','otomado'=>'おとまど','about'=>'サイトについて','circles'=>'手話サークル','stories'=>'読みもの'];
const ACCESS_EXCLUSIONS = ['bot'=>'bot・検索エンジン','ai'=>'AI・Codex','automation'=>'自動取得・監視','suspected'=>'自動アクセス疑い（規則的巡回）','internal'=>'管理・情報提供','unknown'=>'分類不明','probe'=>'不審なURL探索','not_found'=>'その他の404','unsuccessful'=>'転送・エラー・GET以外','resource'=>'API・画像・システム取得','unlisted'=>'対象外のページ'];

// The visit endpoint runs before sessions/core. Read only the editorial publication
// contract, without opening the business database or exposing draft titles/slugs.
function access_public_story_path(string $path): bool {
    if ($path==='/stories/') return true;
    if (!preg_match('#^/stories/([a-z0-9-]+)/$#D',$path,$m)) return false;
    $file=getenv('DEAFNAVI_LOCAL_TEST')==='1'
        ? (getenv('DEAFNAVI_DATA_DIR')?:__DIR__.'/../var').'/stories/stories.sqlite'
        : '/srv/deafnavi/shared/stories/stories.sqlite';
    if (!is_file($file)||is_link($file)) throw new RuntimeException('Stories publication unavailable');
    $db=new PDO('sqlite:'.$file,null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1500');
    $s=$db->prepare("SELECT 1 FROM stories WHERE slug=? AND status='published' AND datetime(published_at)<=datetime(?) LIMIT 1");
    $s->execute([$m[1],gmdate('c')]);
    return (bool)$s->fetchColumn();
}

function access_content(string $path): ?string {
    $path = rawurldecode(explode('?', $path, 2)[0]);
    if (preg_match('#[\x00-\x20\x7f\\\\]|\.\.|//#', $path)) return null;
    $path = preg_replace('#/index\.html$#D', '/', $path);
    $fixed = ['/' => 'web','/index-old.html'=>'web','/deaf-navi-world-jp.html'=>'world_jp','/deaf-navi-world-original.html'=>'world_original',
        '/events.html'=>'events','/connect/sign-circle/'=>'circles','/connect/'=>'cafe','/connect/sign-cafe/'=>'cafe','/connect/sign-cafe/map/'=>'cafe','/connect/sign-cafe/events/'=>'cafe',
        '/connect/sign-cafe/overseas/'=>'cafe_overseas','/guide.html'=>'guide','/otomado/'=>'otomado','/about.html'=>'about'];
    if (isset($fixed[$path])) return $fixed[$path];
    if($path==='/stories/'||preg_match('#^/stories/[a-z0-9-]+/$#D',$path))return 'stories';
    if (in_array($path,['/news/support/','/news/accessibility/'],true)) return 'web';
    if (in_array($path,['/guide/accessibility/','/guide/systems/','/guide/life/','/guide/guesthouses/','/guide/hearing-disaster/'],true)) return 'guide';
    if (in_array($path,['/connect/sign-cafe/area/tokyo/','/connect/sign-cafe/area/kanagawa/'],true)) return 'cafe';
    if (preg_match('#^/connect/sign-circle/area/[a-z]+/(?:page/[1-9][0-9]*/)?$#D', $path)) {
        $root=getenv('DEAFNAVI_LOCAL_TEST')==='1'?__DIR__.'/../docs':'/srv/deafnavi/current';
        return is_file($root.$path.'index.html')?'circles':null;
    }
    // Generated event details, including retained past-event pages. Never count arbitrary paths.
    if (preg_match('#^/events/[a-z0-9-]+/$#D',$path)) {
        $root=getenv('DEAFNAVI_LOCAL_TEST')==='1'?__DIR__.'/../docs':'/srv/deafnavi/current';
        return is_file($root.$path.'index.html')?'events':null;
    }
    if (preg_match('#^/archive/(?:[0-9]{4}-[0-9]{2}|legacy)\.html$#D', $path)) return 'web';
    if (!preg_match('#^/connect/sign-cafe/(?:starbucks/)?[a-z0-9-]+/$#D', $path)) return null;
    static $cafes;
    if ($cafes === null) {
        $file = (getenv('DEAFNAVI_DATA_DIR') ?: '/srv/deafnavi/shared/directory').'/directory.sqlite';
        if (!is_file($file)) throw new RuntimeException('Content classification unavailable');
        $db = new PDO('sqlite:'.$file, null, null, [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
        $db->exec('PRAGMA query_only=ON; PRAGMA busy_timeout=1500');
        $cafes = [];
        foreach ($db->query('SELECT slug,kind,country_code FROM records') as $row) {
            $url = '/connect/sign-cafe/'.($row['kind']==='event'?'starbucks/':'').$row['slug'].'/';
            $cafes[$url] = $row['country_code']==='JP' ? 'cafe' : 'cafe_overseas';
        }
    }
    return $cafes[$path] ?? null;
}

function access_exclusion(array $row): ?string {
    if (($row['traffic']??null)==='probe') return 'probe';
    if ($row['unsafe_path']??false) return 'probe';
    $path = rawurldecode($row['path']);
    if (preg_match('#(?:^|/)(?:\.env(?:\.|/|$)|\.git(?:/|$)|wp-admin|wp-login|xmlrpc|phpmyadmin|vendor/phpunit|cgi-bin)|\.(?:php[0-9]?|asp[x]?|jsp|sql|bak)(?:/|$)|\.\.|[<>\x00-\x1f]#i', $path)) return 'probe';
    if (preg_match('#^/(?:admin|submit)(?:/|$)#', $path)) return 'internal';
    if ($row['client']!=='human') return isset(ACCESS_EXCLUSIONS[$row['client']]) ? $row['client'] : 'unknown';
    if ($row['status']===404) return 'not_found';
    // 304 represents a successful cached page view. Redirects and failed responses do not.
    if ($row['method']!=='GET' || !in_array($row['status'],[200,304],true)) return 'unsuccessful';
    if ($row['group']!=='pages') return 'resource';
    if (access_content($row['path'])===null) return 'unlisted';
    return null;
}
