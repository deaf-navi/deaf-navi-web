<?php
declare(strict_types=1);
require_once __DIR__.'/quality-overview.php';
require_once __DIR__.'/admin-icons.php';
function admin_cafe_scope():string {
    $scope=input($_GET,'scope',20);
    if($scope!=='')return choice($scope,['domestic'=>1,'overseas'=>1]);
    if(input($_GET,'view',30)==='edit'&&input($_GET,'id',64)!=='')return record(input($_GET,'id',64))['country_code']==='JP'?'domestic':'overseas';
    return 'domestic';
}
const ADMIN_TITLES=['security'=>'ログインの保護・パスキー','stories'=>'読みもの管理','dashboard'=>'ダッシュボード','records'=>'掲載情報','edit'=>'掲載情報の編集','cafe-events'=>'手話カフェイベントの追跡台帳','submissions'=>'情報提供・承認待ち','submission'=>'投稿内容の確認','users'=>'ID・権限管理','user'=>'IDの設定','settings'=>'通知設定','preferences'=>'表示・入力設定','password'=>'パスワード変更','audit'=>'操作履歴','access'=>'アクセスログ・詳細分析'];
// Icons of the menu. Listings are told apart by kind, the other screens by view.
const ADMIN_VIEW_ICONS=['dashboard'=>'overview','access'=>'access','submissions'=>'submissions','cafe-events'=>'cafe-events','stories'=>'stories','audit'=>'audit','users'=>'users','settings'=>'notify','preferences'=>'preferences','security'=>'security','password'=>'password'];
const ADMIN_KIND_ICONS=['cafe'=>'cafe','store'=>'store','event'=>'store-event'];
/** A spur wheel. Teeth, rim and spokes turn; the hub and the light on the rim stay, because the lamp does not move. */
function admin_gear(int $teeth,int $spokes,string $metal,float $module,string $centre,float $phase,bool $counter):string {
    $pitch=$teeth*$module/2;$tip=$pitch+$module;$root=$pitch-1.25*$module;$rim=round($root-1.6*$module,2);$hub=round(max(1.7*$module,$pitch/4),2);
    $at=static fn(float $radius,float $angle):string=>round($radius*cos($angle),2).' '.round($radius*sin($angle),2);
    // Teeth are a little thinner than the gaps at the pitch line, which leaves the backlash of a real pair.
    $path='';$step=2*M_PI/$teeth;
    for($i=0;$i<$teeth;$i++){$a=$i*$step;$path.=($i?'L':'M').$at($root,$a-.3*$step).'Q'.$at($pitch,$a-.265*$step).' '.$at($tip,$a-.13*$step).'L'.$at($tip,$a+.13*$step).'Q'.$at($pitch,$a+.265*$step).' '.$at($root,$a+.3*$step);}
    $path.='Z';
    // The openings between the spokes. Each spoke is wider at the hub.
    $step=2*M_PI/$spokes;$outer=asin(.6*$module/$rim);$inner=asin(.85*$module/$hub);
    for($i=0;$i<$spokes;$i++){$a=$i*$step;$b=$a+$step;$path.='M'.$at($rim,$a+$outer).'A'.$rim.' '.$rim.' 0 0 1 '.$at($rim,$b-$outer).'L'.$at($hub,$b-$inner).'A'.$hub.' '.$hub.' 0 0 0 '.$at($hub,$a+$inner).'Z';}
    $band=round(($rim+$root)/2,2);
    return '<g transform="translate('.$centre.')"><g transform="rotate('.round(rad2deg($phase),3).')"><g class="admin-gear admin-gear-'.$teeth.($counter?' is-counter':'').'">'
        .'<path d="'.$path.'" fill="url(#admin-gear-'.$metal.')" fill-rule="evenodd" stroke="#2e1f0b" stroke-width=".7" stroke-linejoin="round"/>'
        .'<circle r="'.$band.'" stroke="#4a3313" stroke-width="'.round(.6*$module,2).'" stroke-linecap="round" pathLength="'.$spokes.'" stroke-dasharray="0 1"/></g></g>'
        .'<circle r="'.$band.'" stroke="url(#admin-gear-light)" stroke-width="'.round(1.1*$module,2).'"/>'
        .'<circle r="'.($hub-.4).'" fill="url(#admin-gear-hub)" stroke="#2e1f0b" stroke-width=".7"/>'
        .'<circle r="'.round($hub*.36,2).'" fill="#102f2e" stroke="#f0d79d" stroke-width=".6"/></g>';
}
/** Three wheels in mesh: a tall movement for the picture banners, a low train for the other headings. */
function admin_gears(bool $banner):string {
    // Teeth, spokes, metal and the bearing in degrees from the wheel before. admin-steampunk.css needs every tooth count.
    [$width,$height,$module,$x,$y,$train]=$banner
        ?[190,130,2.75,50,80,[[32,6,'brass',0],[14,4,'copper',-35],[22,5,'brass',-9]]]
        :[126,60,2.5,28,30,[[20,5,'brass',0],[12,4,'copper',-12],[16,4,'brass',17]]];
    $shades='';$wheels='';$phase=0.0;$lastPitch=0.0;$lastStep=0.0;
    foreach($train as $i=>[$teeth,$spokes,$metal,$bearing]){
        $pitch=$teeth*$module/2;$step=2*M_PI/$teeth;
        if($i>0){
            $angle=deg2rad($bearing);$x+=($lastPitch+$pitch)*cos($angle);$y+=($lastPitch+$pitch)*sin($angle);
            // Where the two pitch circles touch, a tooth of one wheel has to face a gap of the other.
            $phase=$angle+M_PI-$step*(.5-($angle-$phase)/$lastStep);
        }
        $shades.='<circle cx="'.round($x+1,2).'" cy="'.round($y+3,2).'" r="'.round($pitch+$module+7,2).'" fill="url(#admin-gear-shade)"/>';
        $wheels.=admin_gear($teeth,$spokes,$metal,$module,round($x,2).' '.round($y,2),$phase,$i%2===1);
        $lastPitch=$pitch;$lastStep=$step;
    }
    return '<span class="admin-gears" aria-hidden="true"><svg viewBox="0 0 '.$width.' '.$height.'" preserveAspectRatio="xMinYMid slice" fill="none"><defs>'
        .'<radialGradient id="admin-gear-brass"><stop offset="0" stop-color="#8a6428"/><stop offset=".35" stop-color="#c99f52"/><stop offset=".62" stop-color="#a67a33"/><stop offset=".78" stop-color="#d9b266"/><stop offset=".9" stop-color="#b98f48"/><stop offset="1" stop-color="#f4deaa"/></radialGradient>'
        .'<radialGradient id="admin-gear-copper"><stop offset="0" stop-color="#6b3113"/><stop offset=".35" stop-color="#bf6c37"/><stop offset=".62" stop-color="#94481f"/><stop offset=".78" stop-color="#d08350"/><stop offset=".9" stop-color="#b5622e"/><stop offset="1" stop-color="#f3bd95"/></radialGradient>'
        .'<radialGradient id="admin-gear-hub" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff3d0"/><stop offset=".45" stop-color="#c49c53"/><stop offset="1" stop-color="#5d421a"/></radialGradient>'
        .'<linearGradient id="admin-gear-light" x1=".15" y1=".1" x2=".85" y2=".9"><stop offset="0" stop-color="#fff6d6" stop-opacity=".8"/><stop offset=".4" stop-color="#fff6d6" stop-opacity=".08"/><stop offset=".6" stop-color="#2e1f0b" stop-opacity=".08"/><stop offset="1" stop-color="#2e1f0b" stop-opacity=".6"/></linearGradient>'
        .'<radialGradient id="admin-gear-shade"><stop offset=".72" stop-color="#061817" stop-opacity=".76"/><stop offset="1" stop-color="#061817" stop-opacity="0"/></radialGradient>'
        .'</defs><g>'.$shades.'</g><g>'.$wheels.'</g></svg></span>';
}
/** The city of the steampunk banners and the steam of its two chimneys and its locomotive. A puff is one of three wisps:
    a heap of soft lobes, torn by noise that is drawn once. admin-steampunk.css moves the puffs and knows the mouths. */
function admin_sky():string {
    // Lobes as centre and radii in a field of 160 by 140: the shaded underside, the body and the side towards the sun.
    $wisps=[
        [11,'shade'=>[[70,86,46,30],[102,92,30,20],[46,78,28,24]],'body'=>[[84,70,40,34],[56,62,30,28],[104,80,28,24],[74,50,28,24],[38,76,20,18],[120,96,18,14]],'light'=>[[96,58,24,20],[70,42,18,15],[110,74,14,12],[50,54,13,11]]],
        [29,'shade'=>[[84,88,50,24],[50,84,30,20],[116,94,22,16]],'body'=>[[92,74,36,28],[62,70,34,26],[38,64,22,20],[108,84,26,20],[76,54,24,20],[126,100,14,11]],'light'=>[[100,62,20,16],[72,48,15,13],[44,56,12,10],[118,80,11,9]]],
        [47,'shade'=>[[76,92,38,28],[54,74,28,26],[98,98,24,18]],'body'=>[[82,78,34,32],[66,54,30,28],[50,72,24,22],[96,88,26,22],[84,42,20,17],[110,104,14,12]],'light'=>[[90,64,20,19],[74,40,15,13],[102,82,12,11],[58,48,11,10]]],
    ];
    $defs='';
    foreach($wisps as $i=>$wisp){
        $lobes='';
        foreach(['shade','body','light'] as $tone){
            $lobes.='<g fill="url(#admin-steam-'.$tone.')">';
            foreach($wisp[$tone] as [$x,$y,$rx,$ry])$lobes.='<ellipse cx="'.$x.'" cy="'.$y.'" rx="'.$rx.'" ry="'.$ry.'"/>';
            $lobes.='</g>';
        }
        // The noise pushes the outline about, and one of its channels thins the inside.
        $defs.='<filter id="admin-steam-noise-'.$i.'" filterUnits="userSpaceOnUse" x="0" y="0" width="160" height="140" color-interpolation-filters="sRGB">'
            .'<feTurbulence type="fractalNoise" baseFrequency=".026" numOctaves="3" seed="'.$wisp[0].'" result="noise"/>'
            .'<feDisplacementMap in="SourceGraphic" in2="noise" scale="52" xChannelSelector="R" yChannelSelector="G" result="cloud"/>'
            .'<feColorMatrix in="noise" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 2.8 0 -.55" result="thin"/><feComposite in="cloud" in2="thin" operator="in"/></filter>'
            .'<g id="admin-steam-wisp-'.$i.'" filter="url(#admin-steam-noise-'.$i.')">'.$lobes.'</g>';
    }
    $steam='';
    for($vent=1;$vent<=3;$vent++){
        $steam.='<span class="admin-steam admin-steam-'.$vent.'">';
        for($i=0;$i<7;$i++)$steam.='<i class="admin-puff"><svg viewBox="0 0 160 140"><use href="#admin-steam-wisp-'.(($i+$vent)%3).'"/></svg></i>';
        $steam.='</span>';
    }
    return '<span class="admin-sky" aria-hidden="true"><span class="admin-sky-art"><svg><defs>'
        .'<radialGradient id="admin-steam-shade"><stop offset="0" stop-color="#76858a" stop-opacity=".8"/><stop offset=".6" stop-color="#8b9698" stop-opacity=".42"/><stop offset="1" stop-color="#a7adab" stop-opacity="0"/></radialGradient>'
        .'<radialGradient id="admin-steam-body"><stop offset="0" stop-color="#efe5d3" stop-opacity=".86"/><stop offset=".5" stop-color="#ddd3c3" stop-opacity=".56"/><stop offset="1" stop-color="#cfc8bb" stop-opacity="0"/></radialGradient>'
        .'<radialGradient id="admin-steam-light"><stop offset="0" stop-color="#fff6e0" stop-opacity=".95"/><stop offset=".45" stop-color="#ffe9c2" stop-opacity=".5"/><stop offset="1" stop-color="#ffdfae" stop-opacity="0"/></radialGradient>'
        .$defs.'</defs></svg>'.$steam.'</span></span>';
}
/** The airship in front of the wheels. The hull is a cutout without blades. The propeller is drawn here in the pixels of the
    painting, seen from the front; admin-steampunk.css turns it and sets it at an angle on the spindle. The collar has the brass of the wheels. */
function admin_ship():string {
    // One mahogany blade, pointing up: the body, the face that twists away, the grain, and brass on the leading edge.
    $blade='<path d="M-4.5-10C-6-24-16-36-17-55C-18-72-9-83 2-84C12-83 16-71 13.5-57C11-41 5.5-26 4.5-10Z" fill="url(#admin-prop-wood)" stroke="#1f0b06" stroke-width="1.8" stroke-linejoin="round"/>'
        .'<path d="M-1-10C-3-30-6-48-5-62C-4.5-72-4-79-3-83C-12-80-18-70-17-55C-16-36-6-24-4.5-10Z" fill="#1c0804" fill-opacity=".36"/>'
        .'<path d="M1-22C2-38 3.5-52 2.5-70" stroke="#eba868" stroke-opacity=".6" stroke-width="1.6" stroke-linecap="round"/>'
        .'<path d="M2-84C12-83 16-71 13.5-57C12-47 9-37 7-27C8.5-42 9.5-52 8.5-62C7.5-73 4-80-5-82.5C-3-83.6 0-84 2-84Z" fill="url(#admin-prop-brass)"/>';
    $blades='<g id="admin-prop-blade">'.$blade.'</g>';
    foreach([90,180,270] as $angle)$blades.='<use href="#admin-prop-blade" transform="rotate('.$angle.')"/>';
    return '<span class="admin-ship" aria-hidden="true"><span class="admin-ship-hull"><span class="admin-prop"><i class="admin-prop-blades"><svg viewBox="-86 -86 172 172" fill="none"><defs>'
        .'<linearGradient id="admin-prop-wood" gradientUnits="userSpaceOnUse" x1="-17" y1="0" x2="15" y2="0"><stop offset="0" stop-color="#4a1a0e"/><stop offset=".38" stop-color="#7f3519"/><stop offset=".64" stop-color="#b05a30"/><stop offset=".84" stop-color="#cf7d45"/><stop offset="1" stop-color="#8a3b1c"/></linearGradient>'
        .'<linearGradient id="admin-prop-brass" gradientUnits="userSpaceOnUse" x1="0" y1="-84" x2="0" y2="-27"><stop offset="0" stop-color="#fff0c2"/><stop offset=".35" stop-color="#e3bd72"/><stop offset="1" stop-color="#a67a33"/></linearGradient>'
        .'</defs>'.$blades
        .'<circle r="17" fill="url(#admin-gear-brass)" stroke="#2e1f0b" stroke-width="1.4"/><circle r="12.8" stroke="#3a2710" stroke-width="3" stroke-linecap="round" pathLength="8" stroke-dasharray="0 1"/>'
        .'</svg></i></span></span></span>';
}
/** Decoration of the page heading and the button that stops it. The simple theme shows none of this. */
function admin_motion(string $view):string {
    $banner=in_array($view,['dashboard','access'],true);$sky='';$ship='';$city='';
    if($banner){
        // The wheels stand between the city and the ship, so the order here is the order of depth.
        $sky=admin_sky();$ship=admin_ship();
        // Laid over the neon city of the vivid theme: the first layer puts its tubes out, the second adds light.
        // The dragon has nine steps from tail to whiskers. A sign goes out in two halves, one for each character.
        $off='<i class="admin-dragon"></i>';$on=$off.str_repeat('<i class="admin-dragon-step"></i>',9).'<i class="admin-dragon-hue"></i>';
        for($i=1;$i<=4;$i++){$sign='admin-sign admin-sign-'.$i;$off.='<i class="'.$sign.'"></i><i class="'.$sign.' is-lower"></i>';$on.='<i class="'.$sign.'"></i>';}
        $city='<span class="admin-city admin-city-off" aria-hidden="true">'.$off.'</span><span class="admin-city admin-city-on" aria-hidden="true">'.$on.'</span>';
    }
    return $sky.admin_gears($banner).$ship.$city
        .'<span class="admin-neon" aria-hidden="true"><span class="admin-neon-halo"></span><span class="admin-neon-tube"></span></span>'
        .'<button type="button" class="admin-motion-toggle secondary" data-motion-toggle aria-label="飾りの動きを一時停止" title="飾りの動きを一時停止"></button>';
}
function admin_shell(string $body,array $user,string $view):string {
    $kind=input($_GET,'kind',10);$title=ADMIN_TITLES[$view]??'ダッシュボード';if($view==='records')$title=['cafe'=>'手話カフェ一覧','store'=>'スターバックス店舗一覧','event'=>'スターバックス開催情報'][$kind]??$title;
    $scope=admin_cafe_scope();$navKind=$kind;if($kind==='store'&&$scope==='overseas'&&input($_GET,'id',64)!=='')$navKind='cafe';if($navKind==='cafe'&&$scope==='overseas'&&in_array($view,['records','edit'],true))$title=$view==='records'?'海外の手話カフェ一覧':'海外の手話カフェの編集';
    $isAdmin=$user['role']==='admin';
    // Daily checks come first; account and system settings stay at the end.
    $groups=[
        '毎日の確認'=>[['dashboard','','概要'],...($isAdmin?[['access','','アクセスログ']]:[]),['submissions','','情報提供・承認待ち']],
        '掲載'=>[['records','cafe','手話カフェ','domestic'],['records','cafe','海外の手話カフェ','overseas'],['cafe-events','','手話カフェイベントの追跡'],['records','store','スターバックス店舗'],['records','event','スターバックス開催情報'],...($isAdmin?[['stories','','読みもの管理']]:[])],
        '運用'=>[['audit','','操作履歴'],...($isAdmin?[['users','','ID・権限管理'],['settings','','通知設定'],['preferences','','表示・入力設定']]:[]),...(!$user['must_change']?[['security','','ログインの保護・パスキー']]:[]),['password','','パスワード変更']],
    ];
    $nav='';$groupId=0;
    foreach($groups as $groupLabel=>$items){
        $groupId++;$nav.='<div class="admin-nav-group" role="group" aria-labelledby="admin-nav-'.$groupId.'"><p id="admin-nav-'.$groupId.'">'.e($groupLabel).'</p>';
        foreach($items as $item){[$v,$k,$label]=$item;$itemScope=$item[3]??'';$active=($view===$v||($view==='edit'&&$v==='records')||($view==='submission'&&$v==='submissions')||($view==='user'&&$v==='users'))&&($k===''||$k===$navKind)&&($itemScope===''||$itemScope===$scope);$nav.='<a href="/admin/?'.e(http_build_query(['view'=>$v]+($k?['kind'=>$k]:[])+($itemScope?['scope'=>$itemScope]:[]))).'"'.($active?' aria-current="page"':'').'>'.admin_icon($itemScope==='overseas'?'cafe-overseas':(ADMIN_KIND_ICONS[$k]??ADMIN_VIEW_ICONS[$v]??'')).e($label).'</a>';}
        $nav.='</div>';
    }
    $today=new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo'));
    $date=$today->format('Y年n月j日').'（'.['日','月','火','水','木','金','土'][(int)$today->format('w')].'）';
    // admin-theme.js is not deferred: it applies the saved theme before first paint.
    $head='<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'.e($title).' | Deaf Navi 管理画面</title><link rel="icon" href="/icons/favicon-48.png?v=20261028logo" type="image/png" sizes="48x48"><script src="/admin-theme.js?v=20261226motion"></script><link rel="stylesheet" href="/directory.css?v=20260908loading"><link rel="stylesheet" href="/admin-dashboard.css?v=20261227sky"><link rel="stylesheet" href="/world-cafes.css?v=1">'.($view==='access'?'<link rel="stylesheet" href="/access-analytics.css?v=20261226atelier">':'').'<link rel="stylesheet" href="/admin-steampunk.css?v=20261227sky"><script src="/access-visit.js?v=20260908b" defer></script><script src="/directory-safety.js?v=20260908loading" defer></script><script src="/directory-ui.js?v=20260905c" defer></script><link rel="stylesheet" href="/admin-icons.css?v=20261227icons"></head>';
    $sidebar='<aside class="admin-sidebar" id="admin-menu"><button type="button" class="admin-menu-close secondary">メニューを閉じる</button><a class="admin-brand" href="/admin/">Deaf Navi<span>管理ダッシュボード</span></a><nav aria-label="管理メニュー">'.$nav.'</nav><div class="admin-sidebar-foot"><span>'.e($user['username']).'<small>'.($isAdmin?'管理者':'編集者').'</small></span><form action="/admin/" method="post">'.csrf().'<input type="hidden" name="action" value="logout"><button class="secondary">'.admin_icon('logout').'ログアウト</button></form></div></aside>';
    $topbar='<header class="admin-topbar"><button type="button" class="admin-menu-toggle secondary" aria-expanded="false" aria-controls="admin-menu">メニュー</button><time datetime="'.e($today->format('Y-m-d')).'">'.e($date).'</time><div class="admin-theme" role="group" aria-label="画面のテーマ"><button type="button" data-theme-choice="simple" aria-pressed="true">シンプル</button><button type="button" data-theme-choice="vivid" aria-pressed="false">ビビッド</button><button type="button" data-theme-choice="steampunk" aria-pressed="false">スチームパンク</button></div><a href="/connect/sign-cafe/" target="_blank" rel="noopener noreferrer">'.admin_icon('site').'公開サイト<wbr>を確認</a></header>';
    return $head.'<body class="dn-directory dn-dashboard" data-view="'.e($view).'"><a class="dn-skip" href="#main">本文へ</a><div class="admin-layout">'.$sidebar.'<div class="admin-workspace">'.$topbar.'<main id="main"><div class="admin-page-heading"><h1>'.e($title).'</h1>'.admin_motion($view).'</div>'.$body.'</main><footer class="admin-footer">公開・非公開と営業・開催状態は別々に管理します。変更は保存ボタンで確定します。</footer></div></div></body></html>';
}

function admin_date(?string $s):string {if(!$s)return '—';try{return (new DateTimeImmutable($s))->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y/m/d H:i');}catch(Throwable){return '—';}}
function admin_size():int {$v=(int)input($_GET,'limit',3);if(!in_array($v,[25,50,100],true))$v=(int)(setting('admin_page_size')?:25);return in_array($v,[25,50,100],true)?$v:25;}
function admin_query(array $base,array $extra=[]):string {return '/admin/?'.e(http_build_query(array_replace($base,$extra)));}
function admin_th(string $key,string $label,array $base,string $sort,string $dir):string {return '<th scope="col" aria-sort="'.($sort===$key?($dir==='asc'?'ascending':'descending'):'none').'"><a href="'.admin_query($base,['sort'=>$key,'dir'=>$sort===$key&&$dir==='asc'?'desc':'asc','page'=>1]).'">'.e($label).' <span aria-hidden="true">'.($sort===$key?($dir==='asc'?'▲':'▼'):'↕').'</span></a></th>';}
function admin_pager(int $page,int $total,int $size,array $base):string {$max=max(1,(int)ceil($total/$size));return '<nav class="admin-pagination" aria-label="一覧のページ切替">'.($page>1?'<a href="'.admin_query($base,['page'=>$page-1]).'">前のページ</a>':'').'<span>'.$total.'件 / '.$page.'・'.$max.'ページ</span>'.($page<$max?'<a href="'.admin_query($base,['page'=>$page+1]).'">次のページ</a>':'').'</nav>';}
function admin_table_open(string $label):string{return '<div class="admin-table-scroll" role="region" aria-label="'.e($label).'" tabindex="0"><table class="admin-table"><caption class="dn-visually-hidden">'.e($label).'</caption>';}
function admin_records_table(string $kind):string {
    $scope=$kind==='cafe'?admin_cafe_scope():'';$scopeQuery=$scope?'&scope='.$scope:'';$country=input($_GET,'country',2);
    $q=input($_GET,'q',200);$pub=input($_GET,'publication',20);$state=input($_GET,'status',30);
    $verification=input($_GET,'verification',20);$freshness=input($_GET,'freshness',12);if($freshness!=='')choice($freshness,['6'=>1,'12'=>1,'unverified'=>1]);
    $states=$kind==='event'?EVENT_STATUSES:STATUSES;
    if($pub!=='')choice($pub,PUBLICATIONS);if($state!=='')choice($state,$states);
    $where=$scope==='overseas'?["kind IN ('cafe','store')"]:($scope==='domestic'?["(kind='cafe' OR (kind='store' AND json_extract(payload,'$.signing_store')=1))"]:['kind=?']);$args=$scope?[]:[$kind];if($scope)$where[]=$scope==='overseas'?"country_code!='JP'":"country_code='JP'";if($country!==''){$where[]='country_code=?';$args[]=$country;}if($q!==''){$where[]="(name LIKE ? ESCAPE '!' OR prefecture LIKE ? ESCAPE '!' OR city LIKE ? ESCAPE '!' OR json_extract(payload,'$.country_name') LIKE ? ESCAPE '!' OR country_code LIKE ? ESCAPE '!')";$like='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';$args=[...$args,$like,$like,$like,$like,$like];}
    foreach(['publication'=>$pub,'status'=>$state] as $k=>$v)if($v!==''){if($k==='status'&&$v==='needs_review'){$where[]="status IN ('needs_review','unknown')";}elseif($k==='status'&&$v==='permanently_closed'){$where[]="status IN ('permanently_closed','closed')";}else{$where[]=$k.'=?';$args[]=$v;}}
    if($freshness!==''){[$condition,$values]=cafe_review_sql($freshness);$where[]=$condition;$args=[...$args,...$values];}
    if($verification!==''){choice($verification,WORLD_VERIFICATIONS);$where[]="COALESCE(json_extract(payload,'$.verification_status'),CASE WHEN json_extract(payload,'$.verification_level')='pending' THEN 'pending' ELSE 'verified' END)=?";$args[]=$verification;}
    $sorts=['name'=>'name COLLATE NOCASE','region'=>'country_code,prefecture,city','publication'=>'publication','status'=>'status','updated'=>'updated_at','verified'=>"json_extract(payload,'$.last_verified_at')",'date'=>"json_extract(payload,'$.event_date')"];
    $sort=input($_GET,'sort',20);if(!isset($sorts[$sort]))$sort='updated';$dir=input($_GET,'dir',4)==='asc'?'asc':'desc';$size=admin_size();$page=max(1,min(100000,(int)input($_GET,'page',6)));
    $clause=implode(' AND ',$where);$total=(int)query('SELECT count(*) FROM records WHERE '.$clause,$args)->fetchColumn();$page=min($page,max(1,(int)ceil($total/$size)));
    $order=$sort==='region'?'country_code '.$dir.',prefecture '.$dir.',city '.$dir:$sorts[$sort].' '.$dir;
    $rows=query('SELECT * FROM records WHERE '.$clause.' ORDER BY '.$order.',id ASC LIMIT ? OFFSET ?',[...$args,$size,($page-1)*$size])->fetchAll();
    $base=['view'=>'records','kind'=>$kind,'scope'=>$scope,'country'=>$country,'verification'=>$verification,'freshness'=>$freshness,'q'=>$q,'publication'=>$pub,'status'=>$state,'sort'=>$sort,'dir'=>$dir,'limit'=>$size];
    $countries=[];foreach(query("SELECT country_code,payload FROM records WHERE kind IN ('cafe','store') AND country_code!='JP' ORDER BY country_code")->fetchAll() as $r)$countries[$r['country_code']]=(json_decode($r['payload'],true)['country_name']??'')?:$r['country_code'];
    $body='<div class="admin-toolbar"><p>列名で検索結果全体を並べ替えできます。</p><a class="dn-cta" href="/admin/?view=edit&kind='.$kind.$scopeQuery.'">'.admin_icon('add').'新しく追加</a></div><form method="get" class="admin-filters"><input type="hidden" name="view" value="records"><input type="hidden" name="kind" value="'.$kind.'"><input type="hidden" name="scope" value="'.$scope.'"><input type="hidden" name="sort" value="'.$sort.'"><input type="hidden" name="dir" value="'.$dir.'">'.field('q','店舗名・国・地域で検索',$q).($scope==='overseas'?select_field('country','国・地域',[''=>'すべて']+$countries,$country):'').select_field('verification','情報確認状態',[''=>'すべて']+WORLD_VERIFICATIONS,$verification).select_field('publication','公開状態',[''=>'すべて']+PUBLICATIONS,$pub).select_field('status',$kind==='event'?'開催状態':'営業状態',[''=>'すべて']+$states,$state).select_field('freshness','情報鮮度',[''=>'すべて','6'=>'6か月以上未確認','12'=>'12か月以上未確認','unverified'=>'確認日なし'],$freshness).select_field('limit','表示件数',['25'=>'25件','50'=>'50件','100'=>'100件'],(string)$size).'<button>'.admin_icon('filter').'絞り込む</button><a href="/admin/?view=records&kind='.$kind.$scopeQuery.'">'.admin_icon('clear').'解除</a></form>';
    $body.=admin_pager($page,$total,$size,$base).admin_table_open('掲載情報一覧').'<thead><tr>';
    foreach(['name'=>'名称','region'=>'地域','publication'=>'公開状態','status'=>$kind==='event'?'開催状態':'営業状態',($kind==='event'?'date':'verified')=>$kind==='event'?'開催日':'情報確認日','updated'=>'更新日時'] as $k=>$label)$body.=admin_th($k,$label,$base,$sort,$dir);
    $body.='<th scope="col">操作</th></tr></thead><tbody>';
    foreach($rows as $r){$p=expanded($r);$body.='<tr><th scope="row"><a href="/admin/?view=edit&kind='.e($r['kind']).'&id='.e($r['id']).'">'.e($r['name']).'</a>'.($kind==='event'?'<small>'.e(record($r['store_id'])['name']).'</small>':'').'</th><td>'.e(($r['country_code']!=='JP'?(($p['country_name']??'')?:$r['country_code']).' / ':'').$r['prefecture']).'<small>'.e($r['city']).'</small></td><td><span class="admin-status">'.e(PUBLICATIONS[$r['publication']]).'</span><small>'.e(WORLD_VERIFICATIONS[world_verification($p)]).'</small></td><td>'.e($states[$r['status']]??$r['status']).'</td><td>'.e(($p[$kind==='event'?'event_date':'last_verified_at']??'')?:'未確認').'</td><td>'.e(admin_date($r['updated_at'])).'</td><td><a href="/admin/?view=edit&kind='.e($r['kind']).'&id='.e($r['id']).'">確認・編集</a>'.(publicly_visible($p)?'<a class="admin-secondary-link" href="'.e(record_path($p)).'" target="_blank" rel="noopener noreferrer">公開ページ</a>':'').'</td></tr>';}
    if(!$rows)$body.='<tr><td colspan="7" class="admin-empty">条件に一致する情報はありません。条件を解除するか、新しく追加してください。</td></tr>';
    return $body.'</tbody></table></div>'.admin_pager($page,$total,$size,$base);
}
function admin_submissions_table(bool $preview=false):string {
    $q=$preview?'':input($_GET,'q',200);$state=$preview?'pending':input($_GET,'status',20);if($state!=='')choice($state,['pending'=>1,'approved'=>1,'rejected'=>1]);
    $sorts=['name'=>"json_extract(payload,'$.name')",'status'=>'status','date'=>'created_at'];$sort=$preview?'date':input($_GET,'sort',20);if(!isset($sorts[$sort]))$sort='date';$dir=(!$preview&&input($_GET,'dir',4)==='asc')?'asc':'desc';
    $where=['1=1'];$args=[];if($state!==''){$where[]='status=?';$args[]=$state;}if($q!==''){$where[]="json_extract(payload,'$.name') LIKE ? ESCAPE '!'";$args[]='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';}
    $sql=implode(' AND ',$where);$total=(int)query('SELECT count(*) FROM submissions WHERE '.$sql,$args)->fetchColumn();$size=$preview?8:admin_size();$pg=$preview?1:max(1,min(100000,(int)input($_GET,'page',6)));$pg=min($pg,max(1,(int)ceil($total/$size)));$base=['view'=>'submissions','q'=>$q,'status'=>$state,'sort'=>$sort,'dir'=>$dir,'limit'=>$size];
    $rows=query('SELECT id,payload,status,created_at FROM submissions WHERE '.$sql.' ORDER BY '.$sorts[$sort].' '.$dir.',id LIMIT ? OFFSET ?',[...$args,$size,($pg-1)*$size])->fetchAll();$labels=['pending'=>'確認中','approved'=>'承認済み','rejected'=>'不採用'];
    $body=$preview?'<div class="admin-toolbar"><h2>'.admin_icon('submissions').'承認待ちの情報提供</h2><a href="/admin/?view=submissions">すべて確認</a></div>':'<form method="get" class="admin-filters"><input type="hidden" name="view" value="submissions">'.field('q','店舗・企画名',$q).select_field('status','確認状態',[''=>'すべて']+$labels,$state).'<button>'.admin_icon('filter').'絞り込む</button></form>';
    $body.=admin_table_open('情報提供一覧').'<thead><tr>'.admin_th('name','店舗・企画名',$base,$sort,$dir).'<th>種別</th>'.admin_th('status','確認状態',$base,$sort,$dir).admin_th('date','受付日時',$base,$sort,$dir).'<th>操作</th></tr></thead><tbody>';
    foreach($rows as $r){$p=json_decode($r['payload'],true);$contact=is_cafe_contact($p);$tip=is_event_tip($p);$stateLabels=$contact?['pending'=>'確認中','approved'=>'対応済み','rejected'=>'対応不要']:$labels;$body.='<tr><th scope="row">'.e($p['name']??'名称未入力').'</th><td>'.e($contact?'お問い合わせ':($tip?'イベント情報':(($p['category']??'')==='starbucks'?'スターバックス':'カフェ・その他'))).'</td><td>'.e($tip&&$r['status']==='pending'?(['api_pending'=>'API照合待ち','exception'=>'判断が必要'][$p['tip_state']??'']??'根拠確認待ち'):$stateLabels[$r['status']]).'</td><td>'.e(admin_date($r['created_at'])).'</td><td><a href="/admin/?view=submission&id='.e($r['id']).'">内容を確認</a></td></tr>';}
    if(!$rows)$body.='<tr><td colspan="5" class="admin-empty">'.($preview?'確認待ちの投稿はありません。':'条件に一致する投稿はありません。').'</td></tr>';
    return $body.'</tbody></table></div>'.($preview?'':admin_pager($pg,$total,$size,$base));
}
function admin_activity(bool $preview=false):string {
    $size=$preview?8:admin_size();$total=(int)query('SELECT count(*) FROM audit')->fetchColumn();$page=$preview?1:max(1,min(100000,(int)input($_GET,'page',6)));$page=min($page,max(1,(int)ceil($total/$size)));
    $rows=query('SELECT a.action,a.created_at,u.username FROM audit a LEFT JOIN users u ON a.actor=u.id ORDER BY a.id DESC LIMIT ? OFFSET ?',[$size,($page-1)*$size])->fetchAll();
    $labels=['event_tip_review'=>'イベント投稿の根拠確認','event_tip_exception'=>'イベント投稿の例外確認待ち','event_tip_auto_published'=>'イベント投稿の照合・自動掲載','login'=>'ログイン','logout'=>'ログアウト','password_changed'=>'パスワード変更','save_cafe'=>'カフェ情報の保存','save_store'=>'スターバックス店舗の保存','save_event'=>'開催情報の保存','user_created'=>'ID作成','user_toggled'=>'ID利用状態の変更','user_updated'=>'ID・権限の変更','notification_destination_changed'=>'通知先変更','admin_preferences_changed'=>'表示・入力設定の変更','mail_retry_requested'=>'通知の再送待ち登録','submission_pending'=>'投稿を確認中へ変更','submission_approved'=>'投稿の承認','submission_rejected'=>'投稿の不採用','submission_contact_redacted'=>'投稿者情報の削除'];
    $out='<h2>'.admin_icon('audit').'最近の管理操作</h2>'.admin_table_open('操作履歴').'<thead><tr><th>日時（日本時間）</th><th>操作したID</th><th>操作内容</th></tr></thead><tbody>';
    foreach($rows as $r)$out.='<tr><td>'.e(admin_date($r['created_at'])).'</td><td>'.e($r['username']??'システム').'</td><td>'.e($labels[$r['action']]??'管理操作').'</td></tr>';
    if(!$rows)$out.='<tr><td colspan="3" class="admin-empty">操作履歴はまだありません。</td></tr>';
    return $out.'</tbody></table></div>'.($preview?'':admin_pager($page,$total,$size,['view'=>'audit','limit'=>$size]));
}
function admin_overview():string {
    require_once __DIR__.'/admin-event-counts.php';
    $metrics=[['確認待ちの投稿',"SELECT count(*) FROM submissions WHERE status='pending'",'/admin/?view=submissions&status=pending','submissions'],['公開中の手話カフェ',"SELECT count(*) FROM records WHERE kind='cafe' AND country_code='JP' AND publication='public'",'/admin/?view=records&kind=cafe&scope=domestic&publication=public','cafe'],['公開中の海外の手話カフェ',"SELECT count(*) FROM records WHERE kind IN ('cafe','store') AND country_code!='JP' AND publication='public'",'/admin/?view=records&kind=cafe&scope=overseas&publication=public','cafe-overseas'],['スターバックス店舗',"SELECT count(*) FROM records WHERE kind='store' AND publication!='deleted'",'/admin/?view=records&kind=store','store'],['スターバックス開催情報',"SELECT count(*) FROM records WHERE kind='event' AND publication!='deleted'",'/admin/?view=records&kind=event','store-event']];
    $isAdmin=(current_user()['role']??'')==='admin';
    $counts=array_map(fn(array $metric):int=>(int)query($metric[1])->fetchColumn(),$metrics);
    $pending=$counts[0];
    $actions=['手話カフェを編集'=>['cafe','/admin/?view=records&kind=cafe&scope=domestic'],'イベントを追跡'=>['cafe-events','/admin/?view=cafe-events']];
    if($isAdmin)$actions+=['読みものを管理'=>['stories','/admin/?view=stories'],'アクセスを分析'=>['access','/admin/?view=access']];
    $out='<div class="admin-next'.($pending?' is-waiting':'').'"><p>'.($pending?'確認待ちの投稿が<strong>'.number_format($pending).'件</strong>あります':'確認待ちの投稿はありません').'</p><nav aria-label="よく使う操作">';
    if($pending)$out.='<a class="is-primary" href="'.e($metrics[0][2]).'">'.admin_icon('submissions').'投稿を確認する</a>';
    foreach($actions as $label=>[$icon,$url])$out.='<a href="'.e($url).'">'.admin_icon($icon).e($label).'</a>';
    $out.='</nav></div>'.admin_event_summary().'<h2 class="dn-visually-hidden">投稿と掲載の件数</h2><div class="admin-metrics">';
    foreach($metrics as $i=>[$label,$sql,$url,$icon])$out.='<a href="'.e($url).'">'.admin_icon($icon).'<span>'.e($label).'</span><strong>'.$counts[$i].'<small>件</small></strong></a>';
    return $out.'</div>'.($isAdmin?admin_access_summary():'')
        .'<div class="admin-overview-grid"><div>'.admin_submissions_table(true).'</div><div>'.admin_activity(true).'</div></div>'
        .admin_quality_overview().cafe_admin_metrics();
}

function admin_edit_fields(array $p,string $kind):string {
    $all=record_fields($kind);
    $groups=['基本情報'=>['name','name_kana','description','operator'],'営業・開催情報'=>['business_hours','event_schedule','holidays','reservation','sign_support','event_date','start_time','end_time','organizer','partners','conditions','application'],'住所・地域'=>['country_code','country_name','prefecture','city','address','map_url','timezone'],'公式サイト・SNS'=>['official_url','instagram_url','x_url','facebook_url','line_url','youtube_url'],'情報確認・公開の根拠'=>['verification_sources','last_verified_at','published_at'],'詳細設定・管理用情報'=>['subtypes','latitude','longitude','coordinate_accuracy','coordinate_source_url','observation_only','internal_note']];
    $icons=['基本情報'=>ADMIN_KIND_ICONS[$kind]??'','営業・開催情報'=>'hours','住所・地域'=>'place','公式サイト・SNS'=>'link','情報確認・公開の根拠'=>'evidence','詳細設定・管理用情報'=>'preferences'];
    $out='';foreach($groups as $title=>$keys){$keys=array_values(array_filter($keys,fn($k)=>isset($all[$k])));if(!$keys)continue;$out.='<fieldset class="admin-fieldset"><legend>'.admin_icon($icons[$title]).e($title).'</legend>';
        if($title==='詳細設定・管理用情報')$out.='<p class="dn-muted">座標・内部メモなど。これらの管理用項目は一般向けの店舗本文には表示しません。</p>';
        if($title==='住所・地域'&&$kind!=='event')$out.='<p class="dn-muted">掲載先は国コードで決まります。日本はJP、海外はUS・GBなど。国・地域名と都市を入力し、州がない地域は州を空欄にできます。営業時間は現地時間、手話対応には現地の手話や筆談の内容を記入してください。</p>';
        if($title==='情報確認・公開の根拠')$out.='<p class="dn-muted">公開には、情報源URL・確認日・確認済みの情報確度が必要です。</p>';
        $out.='<div class="dn-form-grid">';
        foreach($keys as $k){
            if($k==='coordinate_accuracy'){$out.=select_field($k,'地図位置の確認',['unknown'=>'未確認・地図に掲載しない','address_vicinity'=>'住所付近まで確認済み'],$p[$k]??'unknown');continue;}
            if($k==='observation_only'){$out.=select_field($k,'開催情報の種類',['0'=>'日時のある個別開催・通常の企画','1'=>'日時不詳の開催実績'],$p[$k]??'0');continue;}
            $type=in_array($k,['description','internal_note','verification_sources','subtypes','sign_support','event_schedule','business_hours','conditions','application','partners'])?'textarea':(in_array($k,['last_verified_at','event_date','published_at'])?'date':(in_array($k,['start_time','end_time'])?'time':(str_ends_with($k,'_url')?'url':'text')));
            $out.=field($k,$all[$k],$p[$k]??'',$type,$k==='name'||($kind!=='event'&&in_array($k,['country_code','country_name','city'],true)&&($p['country_code']??'')!=='JP'));
        }$out.='</div></fieldset>';
    }return $out;
}
function admin_users(array $self):string {
    require_user(true);$q=input($_GET,'q',100);$state=input($_GET,'active',1);if($state!=='')choice($state,['0'=>1,'1'=>1]);
    $sorts=['username'=>'u.username COLLATE NOCASE','role'=>'u.role','active'=>'u.active','created'=>'u.created_at','login'=>'last_login'];$sort=input($_GET,'sort',20);if(!isset($sorts[$sort]))$sort='username';$dir=input($_GET,'dir',4)==='desc'?'desc':'asc';$size=admin_size();$pg=max(1,min(100000,(int)input($_GET,'page',6)));
    $where=['1=1'];$args=[];if($state!==''){$where[]='u.active=?';$args[]=$state;}if($q!==''){$where[]="u.username LIKE ? ESCAPE '!'";$args[]='%'.strtr($q,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';}$where=implode(' AND ',$where);
    $total=(int)query('SELECT count(*) FROM users u WHERE '.$where,$args)->fetchColumn();$pg=min($pg,max(1,(int)ceil($total/$size)));
    $users=query("SELECT u.id,u.username,u.role,u.active,u.must_change,u.created_at,(SELECT max(a.created_at) FROM audit a WHERE a.actor=u.id AND a.action='login') AS last_login FROM users u WHERE ".$where.' ORDER BY '.$sorts[$sort].' '.$dir.',u.id LIMIT ? OFFSET ?',[...$args,$size,($pg-1)*$size])->fetchAll();
    $base=['view'=>'users','q'=>$q,'active'=>$state,'sort'=>$sort,'dir'=>$dir,'limit'=>$size];
    $out='<p>利用者ごとにIDを発行してください。パスワードは表示・共有できません。新しいIDは初回ログイン時にパスワード変更が必要です。</p><form method="get" class="admin-filters"><input type="hidden" name="view" value="users">'.field('q','IDを検索',$q).select_field('active','利用状態',[''=>'すべて','1'=>'有効','0'=>'停止中'],$state).'<button>'.admin_icon('filter').'絞り込む</button><a href="#create-user">'.admin_icon('add').'IDを作成</a></form>';
    $out.=admin_table_open('ログインID一覧').'<thead><tr>';foreach(['username'=>'ログインID','role'=>'権限','active'=>'利用状態','created'=>'作成日時','login'=>'最終ログイン'] as $k=>$label)$out.=admin_th($k,$label,$base,$sort,$dir);
    $out.='<th>初回設定</th><th>操作</th></tr></thead><tbody>';
    foreach($users as $u)$out.='<tr><th scope="row">'.e($u['username']).($u['id']===$self['id']?'<small>あなたのID</small>':'').'</th><td>'.($u['role']==='admin'?'管理者':'編集者').'</td><td>'.($u['active']?'有効':'停止中').'</td><td>'.e(admin_date($u['created_at'])).'</td><td>'.e(admin_date($u['last_login'])).'</td><td>'.($u['must_change']?'パスワード変更待ち':'変更の要求なし').'</td><td>'.($u['id']===$self['id']?'<a href="/admin/?view=password">パスワード変更</a>':'<a href="/admin/?view=user&id='.(int)$u['id'].'">権限・利用状態</a>').'</td></tr>';
    if(!$users)$out.='<tr><td colspan="7" class="admin-empty">該当するIDはありません。</td></tr>';
    $out.='</tbody></table></div>'.admin_pager($pg,$total,$size,$base).'<section class="admin-panel"><h2>権限の違い</h2>'.admin_table_open('権限の説明').'<thead><tr><th>権限</th><th>できること</th></tr></thead><tbody><tr><th>編集者</th><td>掲載情報の追加・編集・公開、投稿の確認、操作履歴の確認、自分のパスワード変更</td></tr><tr><th>管理者</th><td>編集者の操作に加えて、ID発行・権限変更・利用停止、通知先と入力設定の変更</td></tr></tbody></table></div></section>';
    return $out.'<section class="admin-panel" id="create-user"><h2>IDを作成</h2><form action="/admin/" method="post" class="dn-form">'.csrf().'<input type="hidden" name="action" value="create_user"><div class="dn-form-grid">'.field('username','ログインID（英数字・_・-、3〜40文字）','','text',true).select_field('role','権限',['editor'=>'編集者 — 掲載情報・投稿の管理','admin'=>'管理者 — ID・設定も管理'],'editor').field('new_password','初期パスワード（8文字以上）','','password',true).field('confirm_password','初期パスワード（確認）','','password',true).admin_reauth_field().'</div><p class="dn-muted">作成後に本人へ安全な方法でお知らせください。こちらからメールは送信しません。</p><button>'.admin_icon('add').'IDを作成する</button></form></section>';
}
function admin_user_detail(array $self):string {
    require_user(true);$id=(int)input($_GET,'id',10);$u=query('SELECT id,username,role,active,version FROM users WHERE id=?',[$id])->fetch();if(!$u)fail('IDが見つかりません。',404);
    if($id===$self['id'])return '<p class="dn-notice">自分自身の権限変更・利用停止はできません。</p><a href="/admin/?view=password">自分のパスワードを変更</a>';
    return '<p><a href="/admin/?view=users">ID一覧へ戻る</a></p><section class="admin-panel"><h2>'.e($u['username']).' の設定</h2><p>権限や利用状態を保存すると、このIDのログイン中のセッションは無効になります。停止してもIDと過去の操作履歴は残ります。</p><form action="/admin/" method="post" class="dn-form">'.csrf().'<input type="hidden" name="action" value="update_user"><input type="hidden" name="id" value="'.$id.'"><input type="hidden" name="version" value="'.(int)$u['version'].'"><div class="dn-form-grid">'.select_field('role','権限',['editor'=>'編集者','admin'=>'管理者'],$u['role']).select_field('active','利用状態',['1'=>'有効','0'=>'停止中'],(string)$u['active']).field('current_password','操作する管理者（あなた）の現在のパスワード','','password',true).'</div><label class="dn-check"><input type="checkbox" name="confirm" value="1" required> 対象が「'.e($u['username']).'」であることと、変更する権限・利用状態を確認しました。</label><button>'.admin_icon('save').'このIDの設定を保存</button></form></section>';
}
function admin_update_user(array $self):void {
    require_user(true);rate_limit('update_user',10,900);
    if(input($_POST,'confirm',1)!=='1')fail('対象IDと変更内容の確認が必要です。');
    if(!password_verify(input($_POST,'current_password',256),$self['password_hash']))fail('あなたの現在のパスワードが正しくありません。',403);
    $id=(int)input($_POST,'id',10);$version=(int)input($_POST,'version',10);$role=choice(input($_POST,'role',10),['admin'=>1,'editor'=>1]);$active=(int)choice(input($_POST,'active',1),['0'=>1,'1'=>1]);
    if($id===$self['id'])fail('自分自身の権限変更・利用停止はできません。');
    db()->exec('BEGIN IMMEDIATE');try {
        require_user(true);
        $target=query('SELECT id FROM users WHERE id=? AND version=?',[$id,$version])->fetch();if(!$target)fail('IDの状態が変更されています。再読み込みしてください。',409);
        if(($role!=='admin'||!$active)&&(int)query("SELECT count(*) FROM users WHERE role='admin' AND active=1 AND id!=?",[$id])->fetchColumn()<1)fail('有効な管理者を最低1人残してください。');
        $s=query('UPDATE users SET role=?,active=?,version=version+1 WHERE id=? AND version=?',[$role,$active,$id,$version]);if($s->rowCount()!==1)fail('編集が競合しました。',409);
        audit('user_updated',(string)$id);db()->exec('COMMIT');
    }catch(Throwable $e){db()->exec('ROLLBACK');throw $e;}
}
function admin_preferences():string {
    require_user(true);
    return '<section class="admin-panel"><h2>一覧表示・新規登録の初期値</h2><p>変更は管理画面の表示と、これから作成する店舗にだけ使います。登録済みの店舗や公開画面は書き換えません。</p><form action="/admin/" method="post" class="dn-form">'.csrf().'<input type="hidden" name="action" value="admin_preferences"><div class="dn-form-grid">'.select_field('admin_page_size','一覧の標準表示件数',['25'=>'25件','50'=>'50件','100'=>'100件'],setting('admin_page_size')?:'25').field('default_country_code','新規店舗の国コード（JP、USなど）',setting('default_country_code')?:'JP','text',true).field('default_country_name','新規店舗の国名',setting('default_country_name')?:'日本','text',true).field('default_timezone','新規情報のタイムゾーン',setting('default_timezone')?:'Asia/Tokyo','text',true).'</div><p class="dn-muted">例：Asia/Tokyo、America/New_York、Europe/London。海外店舗は個別の編集画面でも変更できます。</p><button>'.admin_icon('save').'初期値を保存</button></form></section><section class="admin-panel"><h2>保護のため固定している設定</h2><dl class="dn-detail"><dt>公開までの流れ</dt><dd>ユーザー投稿は必ず確認待ち。自動公開しません。</dd><dt>パスワード</dt><dd>8文字以上・128バイト以内。保存済みパスワードは表示しません。</dd><dt>ログインの有効時間</dt><dd>ログインは利用のたびに維持されます。ログアウト、パスワード変更、端末紛失の復旧などで新たなログインが必要になります。</dd><dt>削除</dt><dd>掲載情報は削除済みとして非表示にし、復元可能な状態で保持します。</dd></dl></section>';
}
function admin_save_preferences():void {
    require_user(true);$values=[];$values['admin_page_size']=choice(input($_POST,'admin_page_size',3),['25'=>1,'50'=>1,'100'=>1]);$values['default_country_code']=input($_POST,'default_country_code',2);$values['default_country_name']=input($_POST,'default_country_name',100);$values['default_timezone']=input($_POST,'default_timezone',100);
    if(!preg_match('/^[A-Z]{2}$/D',$values['default_country_code'])||$values['default_country_name']===''||!in_array($values['default_timezone'],DateTimeZone::listIdentifiers(),true))fail('国コード・国名・タイムゾーンを確認してください。');
    db()->exec('BEGIN IMMEDIATE');try{require_user(true);foreach($values as $k=>$v)query('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',[$k,$v]);audit('admin_preferences_changed');db()->exec('COMMIT');}catch(Throwable $e){db()->exec('ROLLBACK');throw $e;}
}
