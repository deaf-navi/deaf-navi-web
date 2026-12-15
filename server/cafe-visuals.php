<?php
declare(strict_types=1);

// Presentation-only, reviewed official images. No request-time fetching or DB writes.
function cafe_thumbnail_entries():array {
    static $images=null;
    if($images===null)$images=json_decode(file_get_contents(__DIR__.'/cafe-thumbnails.json'),true,512,JSON_THROW_ON_ERROR);
    return $images;
}
function cafe_list_media(array $p):string {
    $images=cafe_thumbnail_entries();
    $event=($p['kind']??'')==='event'||($p['shop_type']??'')==='event';
    $label=$event?'イベント':(in_array(cafe_listing_group($p),['spots','organizations'],true)?'交流':'カフェ');
    $entry=$images[$p['slug']??'']??null;
    // An edited source or an expired/held event must not keep old announcement imagery.
    $url=$entry&&($p['official_url']??'')===$entry['pageUrl']&&(!$event||cafe_event_period($p)==='upcoming')?$entry['url']:'';
    $motif=abs(crc32($p['slug']??$label))%9;
    $out='<span class="dn-cafe-media" data-motif="'.$motif.'" aria-hidden="true"><span class="dn-cafe-media-fallback">'.e($label).'</span>';
    if($url!==''&&str_starts_with($url,'https://'))$out.='<img src="'.e($url).'" alt="" width="128" height="96" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
    return $out.'</span>';
}

function cafe_card_intro(array $p,string $location):string {
    return '<div class="dn-cafe-intro">'.cafe_list_media($p).'<div class="dn-cafe-title"><p class="dn-location">'.e($location).'</p><h2><a href="'.e(record_path($p)).'">'.e($p['name']).'</a></h2></div></div>';
}

function cafe_icon(string $name):string {
    $paths=[
        'cup'=>'<path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z M16 9h2a3 3 0 0 1 0 6h-2M3 22h15M8 2v3M12 2v3"/>',
        'globe'=>'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/>',
        'chat'=>'<path d="M13 15H7l-4 3V5h14v5M11 11h10v11l-4-3h-6Z"/>',
        'search'=>'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
        'map'=>'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Z M9 3v15M15 6v15"/>',
        'pin'=>'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
        'book'=>'<path d="M12 5C9 2 5 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-2-1-6-2-9 1Z M12 5v15"/>',
        'calendar'=>'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18M7 14h3M14 14h3M7 17h3"/>',
        'clock'=>'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
        'edit'=>'<path d="m14 5 5 5M4 20l5-1L21 7l-5-5L4 14Z"/>',
        'grid'=>'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
        'list'=>'<path d="M8 5h13M8 12h13M8 19h13M3 5h1M3 12h1M3 19h1"/>',
        'arrow'=>'<path d="M4 12h16M13 5l7 7-7 7"/>',
    ];
    return '<svg class="dn-cafe-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'.($paths[$name]??$paths['cup']).'</svg>';
}

function cafe_welcome(string $scope,string $title):string {
    if($scope==='community')return '<header class="dn-cafe-welcome"><h1>'.e($title).'</h1><p>手話や筆談での交流を楽しめる場所をご案内します。</p></header>';
    $headline=match($scope){
        'domestic'=>'<strong>手話</strong>で楽しむ、<br><em>カフェの時間。</em>',
        'overseas'=>'<strong>世界</strong>をめぐる、<br><em>手話カフェ。</em>',
        'events'=>'<strong>手話</strong>で集まる、<br><em>カフェの日。</em>',
    };
    return '<header class="cf-hero"><div><p>'.$headline.'</p><h1>'.e($title).'</h1></div>'
        .'<img src="/cafe-art/'.$scope.'.webp" width="1350" height="450" alt="" fetchpriority="high"></header>';
}

function cafe_finder(string $form,array $all,array $filters,string $scope):string {
    return '<div class="cf-tools">'.$form.'</div>'.cafe_atlas($all,$filters,$scope);
}

function cafe_view_tools(bool $overseas,array $filters):string {
    $view=$overseas?world_view():($filters['view']??'table');
    if($overseas)$filters+=['sort'=>world_sort(),'dir'=>world_direction(),'per_page'=>(string)world_page_size()];
    $out='<nav class="dn-view-tools" aria-label="一覧の表示方法">';
    foreach(['table'=>['比較表','list'],'cards'=>['カード','grid']] as $key=>[$label,$icon]) {
        $params=array_filter($filters,fn($v)=>$v!=='');unset($params['page']);$params['view']=$key;
        $out.='<a href="?'.e(http_build_query($params)).'#cafes"'.($view===$key?' aria-current="true"':'').'>'.cafe_icon($icon).'<span>'.$label.'</span></a>';
    }
    return $out.'</nav>';
}

function cafe_result_area(array $filters,bool $world,array $records):string {
    if(!$world)return ($filters['prefecture']??'')?:($filters['region']??'')?:'全国';
    if(!empty($filters['country'])){
        foreach($records as $p)if($p['country_code']===$filters['country'])return $p['country_name']?:$p['country_code'];
    }
    return WORLD_REGIONS[$filters['region']??'']??'海外';
}

function cafe_result_bar(int $total,bool $overseas,array $filters,array $records=[]):string {
    return '<div class="dn-result-bar"><p class="dn-result" role="status">'.cafe_icon('cup').'<span>'.e(cafe_result_area($filters,$overseas,$records)).'</span><strong>'.$total.'件</strong></p><div class="dn-result-actions">'.($overseas?'<span class="dn-time-note">'.cafe_icon('clock').'現地時間</span>':'').cafe_view_tools($overseas,$filters).'</div></div>';
}

function cafe_listing_advice(bool $overseas=false):string {
    $text=$overseas?'手話は国や地域によって異なります。訪問前に公式サイト・SNSで営業日と手話対応をご確認ください。営業状況が不明なお店は「確認中」「営業状況未確認」と表示しています。':'「営業中」は掲載情報の確認状態です。今この時刻に開いていることを示しません。情報確認日は次回の開催日を保証するものではありません。「確認中」「営業状況未確認」は、閉店・休業という意味ではありません。訪問前に公式サイト・SNSで営業日・次回日程をご確認ください。';
    // Domestic: the open-now caveat stays readable while the details are folded.
    $summary=$overseas?'訪問前に公式情報を確認':'「営業中」でも今開いているとは限りません';
    return '<details class="dn-listing-advice"><summary>'.cafe_icon('book').'<span>'.$summary.'</span><span class="dn-advice-note">'.($overseas?'手話・営業時間について':'確認日・公式情報の見方').'</span></summary><p class="dn-muted dn-results-note">'.$text.'</p><p class="dn-muted dn-results-note">会話の補助に <a href="/otomado/#/board">おとまどの筆談を開く</a></p></details>';
}

function cafe_active_filters(array $filters,bool $overseas=false,?array $records=null):string {
    if($overseas)$filters+=['sort'=>world_sort(),'dir'=>world_direction(),'view'=>world_view(),'per_page'=>(string)world_page_size()];
    $labels=['q'=>'キーワード','region'=>'地域','prefecture'=>'都道府県','country'=>'国','shop_type'=>'店舗タイプ','status'=>'営業状態','operator_type'=>'運営形態','sign_language_level'=>'手話対応','listing'=>'掲載区分','venue'=>'店舗タイプ','brand'=>'ブランド','operation'=>'営業形態','relation'=>'手話との関わり','tag'=>'地域','history'=>'履歴','events'=>'イベント']+CAFE_FEATURES;
    $options=['region'=>$overseas?WORLD_REGIONS:[],'shop_type'=>SHOP_TYPES,'status'=>STATUSES,'operator_type'=>OPERATOR_TYPES,'sign_language_level'=>SIGN_LEVELS,'listing'=>['spots'=>'手話交流スポット','organizations'=>'関連団体・講座','all'=>'すべての区分'],'venue'=>WORLD_VENUES,'operation'=>WORLD_OPERATIONS,'relation'=>WORLD_RELATIONS,'tag'=>WORLD_TAGS];
    if($overseas){$options['region']+=['eu'=>'EU','americas'=>'アメリカ大陸'];foreach($records??world_records() as $p)$options['country'][$p['country_code']]=$p['country_name']?:$p['country_code'];}
    $out='';
    foreach($labels as $key=>$label) {
        $value=$filters[$key]??'';if($value==='')continue;
        $params=array_filter($filters,fn($v)=>$v!=='');unset($params[$key],$params['page']);
        $display=($options[$key][$value]??$value);if($value==='1')$display=$label;
        if($key==='country')$display=$options['country'][$value]??($label.' '.$value);
        $out.='<a class="dn-filter-chip" href="?'.e(http_build_query($params)).'#cafes" aria-label="'.e($display.'の条件を解除').'">'.e($display).'<span aria-hidden="true">×</span></a>';
    }
    return $out!==''?'<nav class="dn-active-filters" aria-label="選択中の検索条件">'.$out.'</nav>':'';
}

// $afterResults: shown below filtered results. These links replace the current conditions, so say so.
function cafe_quick_places(array $all,bool $overseas=false,bool $afterResults=false):string {
    $places=$overseas?['FR'=>'フランス','US'=>'アメリカ','TH'=>'タイ','MY'=>'マレーシア']:['東京都'=>'東京','大阪府'=>'大阪','京都府'=>'京都','福岡県'=>'福岡'];
    $key=$overseas?'country':'prefecture';$out='';
    foreach($places as $value=>$label) {
        $count=count(array_filter($all,fn($p)=>$overseas?world_matches($p,[$key=>$value]):domestic_matches($p,[$key=>$value])));
        if(!$count)continue;
        $out.='<a href="?'.e(http_build_query([$key=>$value])).'#cafes">'.e($label).'<span>'.$count.'</span></a>';
    }
    return $out!==''?'<nav class="dn-quick-places'.($afterResults?' dn-quick-places--after':'').'" aria-label="'.($overseas?'国から探す':'都道府県から探す').'">'.cafe_icon('pin').'<span class="dn-quick-label">'.($afterResults?($overseas?'国から探し直す':'地域から探し直す'):($overseas?'国から':'地域から')).'</span>'.$out.'</nav>':'';
}

function cafe_notice_link():string {
    return '<p class="dn-guide-note">'.cafe_icon('book').'<span>訪問前に、お店・主催者の公式情報をご確認ください。<a href="#cafe-information-heading">掲載情報について</a></span></p>';
}

function cafe_guide_link(string $url,string $label,string $icon):string {
    return '<a href="'.e($url).'">'.cafe_icon($icon).'<span>'.e($label).'</span></a>';
}
