<?php
declare(strict_types=1);

// Navigation data is copied from config/site-navigation.json by src/build.mjs.
function site_shell_header(string $current='',string $languageSwitch='',bool $english=false): string {
    $edition=$current==='connect'?'Cafe':($current==='stories'?'Stories':'Web');
    $items=json_decode(file_get_contents(__DIR__.'/site-navigation.json'),true,512,JSON_THROW_ON_ERROR);
    $nav='';
    foreach($items as $item){
        $class='site-nav__link'.(in_array($item['key'],['world','worldOriginal','tool'],true)?' site-nav__link--'.($item['key']==='worldOriginal'?'world':$item['key']):'').($item['key']===$current?' is-current':'');
        $nav.='<a class="'.$class.'" href="/'.e($item['path'].($english&&$item['key']==='connect'?'?lang=en':'')).'"'.($item['key']===$current?' aria-current="page"':'').'><span>'.e($item[$english?'en':'ja']).'</span></a>';
    }
    return '<header class="dn-site-shell" role="banner"><div class="dn-shell-inner"><div class="dn-shell-top"><a class="dn-shell-brand" href="/" title="'.($english?'Home':'ホーム').'"><span class="dn-shell-mark" aria-hidden="true"><img src="/icons/icon-512.png?v=20261028logo" alt="" width="512" height="512"></span><span class="dn-shell-wordmark"><span class="dn-shell-name"><strong>Deaf Navi</strong><span class="dn-shell-edition">' . $edition . '</span></span><small>'.($english?'Discover and connect.':'<span>知ることを、</span><span>つながるきっかけに。</span>').'</small></span></a>'.$languageSwitch.'<div class="display-controls" data-display-controls hidden><button type="button" class="display-controls__btn" id="theme-toggle" aria-pressed="false"><span class="display-controls__icon" data-theme-icon aria-hidden="true">◐</span><span data-theme-label>'.($english?'Dark mode':'ダーク表示').'</span></button><button type="button" class="display-controls__btn" id="font-toggle" aria-pressed="false"><span class="display-controls__icon display-controls__icon--text" aria-hidden="true">'.($english?'A':'あ').'</span><span data-font-label>'.($english?'Larger text':'文字を大きく').'</span></button></div></div><nav class="site-nav" aria-label="'.($english?'Main navigation':'サイト内ページ').'">'.$nav.'</nav></div></header>';
}

function site_shell_head(bool $systemFonts=false): string {
    $fonts=$systemFonts?'':'<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap">';
    return $fonts.'<link rel="stylesheet" href="/site-shell.css?v=20261215circles">'.($systemFonts?'<script src="/cafe-preferences.js?v=20261001guide"></script>':'<script>(function(){try{var t=localStorage.getItem("dn-theme"),f=localStorage.getItem("dn-font");if(t==="dark"||t==="light")document.documentElement.setAttribute("data-theme",t);if(f==="large"||f==="xlarge")document.documentElement.setAttribute("data-font",f);}catch(e){}})();</script>').'<script src="/ui-controls.js?v=20261215languages" defer></script>';
}
