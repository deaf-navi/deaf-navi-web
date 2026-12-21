<?php
declare(strict_types=1);

// GET values are shared with the Japanese directory. Only labels and presentation change.
const CAFE_EN_LEVELS=['primary'=>'Sign language and Deaf culture','full'=>'Service in sign language','partial'=>'Some staff sign','event_only'=>'Selected dates only','unknown'=>'Not yet confirmed'];
const CAFE_EN_OPERATORS=['individual'=>'Individual','organization'=>'Nonprofit or group','municipality'=>'Local government','welfare'=>'Welfare provider','chain'=>'Chain','other'=>'Other','unknown'=>'Unconfirmed'];
function cafe_en_path(bool $world):string {
    return '/connect/sign-cafe/'.($world?'overseas/':'');
}
function cafe_en_tabs(bool $world):string {
    $out='<nav class="dn-tabs" aria-label="Sign cafés">';
    foreach([['Japan','cup'],['Overseas','globe'],['Events','calendar']] as $i=>[$label,$icon]){
        $href=$i===2?'/connect/sign-cafe/events/':cafe_english_url(cafe_en_path($i===1));
        $out.='<a href="'.$href.'"'.($i===(int)$world?' aria-current="page"':'').($i===2?' hreflang="ja" aria-label="Events (Japanese)"':'').'>'
            .cafe_icon($icon).'<span class="cf-tab-long">'.$label.'</span><span class="cf-tab-short" hidden aria-hidden="true">'.$label.'</span></a>';
    }
    return $out.'</nav>';
}
function cafe_en_options(bool $world,array $all,array $f):array {
    $status=[''=>$world?'Exclude closed venues':'Exclude permanent closures']+array_diff_key(CAFE_EN_STATUS,['unknown'=>1,'closed'=>1]);
    if(!$world)return [
        'region'=>['Region',[''=>'All Japan']+array_intersect_key(CAFE_EN_REGIONS,cafe_finder_regions($f['region']))],
        'prefecture'=>['Prefecture',[''=>'Prefecture']+cafe_en_prefs()],
        'listing'=>['Listings',[''=>'Cafés and meetups','spots'=>'Signing spaces','organizations'=>'Groups and classes','all'=>'All listings']],
        'shop_type'=>['Type',[''=>'All']+CAFE_EN_TYPES],
        'status'=>['Status',$status],
        'operator_type'=>['Operator',[''=>'All']+CAFE_EN_OPERATORS],
        'sign_language_level'=>['Signing support',[''=>'All']+CAFE_EN_LEVELS],
    ];
    $brands=[''=>'All','starbucks'=>'Starbucks','Sign Language Coffee Bar'=>'Sign Language Coffee Bar','other_chain'=>'Other chains','independent'=>'Independent'];
    $countries=$regions=[];
    foreach($all as $p){
        $brand=$p['brand']??'';
        if($brand!==''&&!in_array($brand,$brands,true))$brands[$brand]=$brand;
        $code=$p['country_code'];$countries[$code]=cafe_en_location($p);
        $regions[$code]=array_values(array_unique([...($regions[$code]??[]),$p['world_region']??'',...($p['region_tags']??[])]));
    }
    if($f['country']!==''&&!isset($countries[$f['country']]))$countries[$f['country']]=CAFE_EN_COUNTRIES[$f['country']]??$f['country'];
    asort($countries);
    $tags=[];
    foreach(WORLD_TAGS as $k=>$label)$tags[$k]=CAFE_EN_REGIONS[$k]??($k==='mena'?'Middle East & North Africa':ucwords(str_replace('_',' ',$k)));
    return [
        'region'=>['Region',[''=>'All regions']+array_intersect_key(CAFE_EN_REGIONS,WORLD_REGIONS+['eu'=>1,'americas'=>1])],
        'country'=>['Country or territory',[''=>'Country']+$countries,$regions],
        'venue'=>['Type',[''=>'All']+CAFE_EN_VENUES],
        'status'=>['Status',$status],
        'brand'=>['Brand',$brands],
        'operation'=>['Frequency',[''=>'All','permanent'=>'Permanent','recurring'=>'Recurring','unknown'=>'Unconfirmed']],
        'relation'=>['Deaf community and signing',[''=>'All']+CAFE_EN_RELATIONS],
        'tag'=>['Subregion',[''=>'All']+$tags],
        'history'=>['Previous listings',[''=>'Use status filter','1'=>'Include closed venues']],
    ];
}
function cafe_en_form(bool $world,array $fields,array $f):string {
    $path=cafe_en_path($world);
    $prefs=array_keys(cafe_en_prefs());
    $attr=$world?'':' data-pref-regions="'.e(json(array_combine($prefs,array_map(fn($pref)=>region($pref,'JP'),$prefs)))).'"';
    $out='<form method="get" id="cafe-search" action="'.$path.'#cafes" class="dn-domestic-filter'.($world?' dn-world-search':'').'"'.$attr.' aria-label="Find sign cafés">'
        .'<input type="hidden" name="lang" value="en"><div class="dn-cafe-actions"><a href="'.$path.'?lang=en#cafe-search">Clear filters</a></div>'
        .'<div class="dn-search-primary">'.cafe_icon('search').field('q',$world?'Name, brand, country or city':'Name, location or keyword',$f['q'],'search');
    foreach(array_slice($fields,0,2) as $key=>$spec){
        [$label,$options]=$spec;
        if($key!=='country')$out.=select_field($key,$label,$options,$f[$key]);
        else{
            $out.='<label class="dn-field"><span>'.$label.'</span><select name="country">';
            foreach($options as $code=>$text)$out.='<option value="'.e($code).'"'.($f[$key]===(string)$code?' selected':'').' data-regions="'.e(json($spec[2][$code]??[])).'">'.e($text).'</option>';
            $out.='</select></label>';
        }
    }
    $out.='<button class="dn-search-button">'.cafe_icon('search').'<span>Search</span></button></div>';
    $more=array_slice($fields,2);
    $other=[];
    if(!$world){
        $main=array_intersect_key(CAFE_EN_FEATURES,array_flip(['sign_language_support','writing_support','beginner_welcome']));
        $other=array_diff_key(CAFE_EN_FEATURES,$main);
        $out.='<fieldset class="dn-feature-checks dn-primary-features"><legend>Communication and access</legend>'.domestic_feature_checks($main,$f).'</fieldset>';
    }
    $active=array_filter(array_intersect_key($f,$more+$other));
    $out.='<details class="dn-filter-more"'.($active?' open':'').'><summary>More filters</summary><div class="dn-more-fields">';
    foreach($more as $key=>[$label,$options])$out.=select_field($key,$label,$options,$f[$key]);
    $out.='</div>';
    if($other)$out.='<fieldset class="dn-feature-checks"><legend>Confirmed features</legend>'.domestic_feature_checks($other,$f).'</fieldset>';
    $sorts=$world?['location'=>'Location','name'=>'Name','type'=>'Type','brand'=>'Brand']:['confirmed'=>'Verified first','region'=>'Location','name'=>'Name','type'=>'Type'];
    $out.='<button class="dn-options-submit">Apply filters</button></details><details class="dn-sort-options"><summary>Sort</summary><div class="dn-filter-bottom">'
        .select_field('sort','Sort by',$sorts,$f['sort']?:array_key_first($sorts)).select_field('dir','Order',['asc'=>'Ascending','desc'=>'Descending'],$f['dir']?:'asc')
        .'<button>Apply order</button></div></details>';
    if(in_array((int)$f['per_page'],$world?[50,100]:[24,48,96],true))$out.='<input type="hidden" name="per_page" value="'.(int)$f['per_page'].'">';
    return $out.'</form>';
}
function cafe_en_filters(bool $world,array $fields,array $f):string {
    $chips='';
    foreach($f as $key=>$value){
        if($value===''||in_array($key,['lang','sort','dir','page','per_page'],true))continue;
        $display=$fields[$key][1][$value]??CAFE_EN_FEATURES[$key]??$value;
        $remove=$f;unset($remove[$key],$remove['page']);
        $chips.='<a class="dn-filter-chip" href="'.e(cafe_english_url('',$remove,'#cafes')).'" aria-label="Remove '.e($display).'">'.e($display).'<span aria-hidden="true">×</span></a>';
    }
    if(!$chips)return '';
    return '<nav class="dn-active-filters" aria-label="Applied filters">'.$chips.'<a href="'.cafe_en_path($world).'?lang=en#cafe-search">Clear all</a></nav>';
}
function cafe_en_hours(array $p):string {
    if(!in_array($p['status'],['open','active_recurring'],true))return 'Check with the venue';
    $hours=cafe_en_copy($p)['hours'];
    $schedule=$p['event_schedule']??'';
    if($schedule===CAFE_SCHEDULE_PENDING)return ($hours!==''&&($p['recurrence']??'')!==''?$hours.' · ':'').'Next date unconfirmed';
    // Use only public, still current dates. A start/end range is not a pair of meeting dates.
    $dates=[];
    if(!preg_match('/日[〜～]/u',$schedule)&&preg_match_all('/(?:(20\d{2})年)?(\d{1,2})月(\d{1,2}(?:・\d{1,2})*)日(?:（.）)?(?:\s*(\d\d?:\d\d[〜～]\d\d?:\d\d))?/u',$schedule,$matches,PREG_SET_ORDER)){
        $year=null;$lastMonth=0;
        foreach($matches as $m){
            $month=(int)$m[2];
            // Same year boundary as cafe_filter_schedule().
            if($m[1]!=='')$year=(int)$m[1];
            elseif($year!==null&&$lastMonth>=11&&in_array($month,[1,2],true))$year++;
            $lastMonth=$month;
            $date=str_replace('・',', ',$m[3]).' '.gmdate('M',gmmktime(0,0,0,$month,1,2000)).($year===null?'':' '.$year);
            $time=str_replace(['〜','～'],'–',$m[4]??'');
            $dates[]=$date.($time!==''&&!str_contains($hours,$time)?' '.$time:'');
        }
    }
    $text=implode(' · ',array_filter([implode(' / ',$dates),$hours]));
    return $text?:'Check with the venue';
}
function cafe_en_info(array $p,bool $detail=false):string {
    $v=cafe_en_copy($p);$world=$p['country_code']!=='JP';
    $guide=$v['guide']?:'An English summary is not yet available. Check the original listing and the venue’s latest information.';
    $out='<div class="cf-visit"><p>'.e($guide).'</p>';
    $links=official_link_items($p,true);
    $extra=source_links_for_display($p,array_column($links,'url'));
    $address=$p['address']??'';
    $features=[];
    foreach(CAFE_EN_FEATURES as $key=>$label)if(($p[$key]??null)===true)$features[]=$label;
    if($world)foreach((array)($p['deaf_relation']??[]) as $key)if(isset(CAFE_EN_RELATIONS[$key])&&$key!=='unknown')$features[]=CAFE_EN_RELATIONS[$key];
    $facts=[];
    $local=($p['local_name']??'')?:$p['name'];
    if($local!==$v['name'])$facts['name']=$local;
    if($detail)$facts['hours']=cafe_en_hours($p);
    if($address!=='')$facts['address']=$address;
    if(!empty($p['venue_name']))$facts['venue']=$p['venue_name'];
    if($features)$facts['features']=implode(' · ',array_unique($features));
    if(!$world&&($p['sign_language_level']??'unknown')!=='unknown')$facts['support']=CAFE_EN_LEVELS[$p['sign_language_level']]??'';
    $out.=visitor_facts($facts,['name'=>'Local name','hours'=>'Local time','address'=>'Address','venue'=>'Venue','features'=>'Features','support'=>'Signing']);
    $actions='';
    if(!$detail)$actions.='<a href="'.e(cafe_english_url(record_path($p))).'">Full listing</a>';
    if(!empty($p['map_url']))$actions.=ext_link($p['map_url'],'Map');
    foreach($links as $item)$actions.=ext_link($item['url'],$item['label']==='公式サイト'?'Website':$item['label']);
    if($actions!=='')$out.='<div class="dn-links">'.$actions.'</div>';
    $out.='<div class="dn-sources"><span>Last checked '.e(($p['last_verified_at']??'')?:'—').'</span>';
    if($extra){
        $out.='<details><summary>Sources</summary><ul>';
        foreach($extra as $link)$out.='<li>'.ext_link($link['url'],strtr($link['label'],['公式サイト'=>'Website','Webページ'=>'Web','PDF資料'=>'PDF'])).'</li>';
        $out.='</ul></details>';
    }
    $out.='</div>';
    if(in_array(cafe_freshness($p),['stale','review_due','unverified'],true))$out.='<p class="dn-warning">This listing needs a new check. Contact the venue before you visit.</p>';
    if($detail){
        $original=visitor_facts($p,['name'=>'店舗・活動名','description'=>'紹介','sign_support'=>'手話対応','reservation'=>'予約']);
        $out.='<details class="cf-original"><summary>Original listing in Japanese</summary><div lang="ja">'.$original.cafe_schedule_html($p).'</div></details>';
    }
    return $out.'</div>';
}

function cafe_en_table(bool $world,array $rows,array $f):string {
    $path=cafe_en_path($world);
    $sort=$f['sort']??'';$dir=($f['dir']??'')==='desc'?'desc':'asc';
    unset($f['page']);
    $out='<div class="dn-table-scroll" role="region" aria-label="Compare sign cafés" tabindex="0"><table class="dn-cafe-table'.($world?' dn-world-table':'').'" data-server-sort="1">'
        .'<caption class="dn-visually-hidden">Sign cafés, locations and local opening hours</caption><thead><tr>';
    foreach(['name'=>'Name',($world?'location':'region')=>'Location','type'=>'Type'] as $key=>$label){
        $active=$sort===$key;
        $url=cafe_english_url($path,array_replace($f,['sort'=>$key,'dir'=>$active&&$dir==='asc'?'desc':'asc']),'#cafes');
        $out.='<th scope="col"'.($active?' aria-sort="'.($dir==='asc'?'ascending':'descending').'"':'').'><a href="'.e($url).'">'.$label.' <span aria-hidden="true">'.($active?($dir==='asc'?'↑':'↓'):'↕').'</span></a></th>';
    }
    $out.='<th scope="col">Hours &amp; dates<span class="dn-cell-secondary">Local time</span></th></tr></thead><tbody>';
    foreach($rows as $p){
        $v=cafe_en_copy($p);$id='place-'.e($p['slug']);$name=e($v['name']);
        $out.='<tr class="dn-cafe-row" data-slug="'.e($p['slug']).'"><th scope="row"><div class="dn-cafe-row-title">'.cafe_list_media($p)
            .'<a class="dn-cafe-name" href="'.e(cafe_english_url(record_path($p))).'">'.$name.'</a></div>'
            .'<div class="dn-row-meta"><button type="button" class="dn-expand" data-cafe-expand="'.$id.'" aria-label="Details for '.$name.'" aria-expanded="false" aria-controls="'.$id.'" hidden>Details ＋</button>'
            .'<span>Checked '.e(($p['last_verified_at']??'')?:'—').'</span></div></th>'
            .'<td data-label="Location">'.e(cafe_en_location($p)).'<span class="dn-cell-secondary">'.e($v['city']).'</span></td>'
            .'<td data-label="Type"><span class="dn-badge">'.e(cafe_en_type($p)).'</span><span class="dn-cell-secondary dn-operating-state" data-state="'.e($p['status']).'">'.e(CAFE_EN_STATUS[$p['status']]??'Unconfirmed').'</span></td>'
            .'<td class="dn-hours" data-label="Hours &amp; dates (local time)">'.e(cafe_en_hours($p)).'</td></tr>'
            .'<tr class="dn-cafe-expanded" id="'.$id.'" hidden><td colspan="4"><div class="dn-expanded-inner">'.cafe_en_info($p).'</div></td></tr>';
    }
    return $out.'</tbody></table></div>';
}
function cafe_en_pages(bool $world,array $f,int $total,int $page,int $size):string {
    unset($f['page'],$f['per_page']);
    $url=fn($number,$limit)=>e(cafe_english_url('',$f+['page'=>$number,'per_page'=>$limit],'#cafes'));
    $out='<nav class="dn-pagination" aria-label="Results pages">';
    if($page>1)$out.='<a rel="prev" href="'.$url($page-1,$size).'">← Previous</a>';
    $out.='<span>'.(($page-1)*$size+1).'–'.min($page*$size,$total).' of '.$total.'</span>';
    if($page*$size<$total)$out.='<a rel="next" href="'.$url($page+1,$size).'">Next →</a>';
    foreach($world?[50,100]:[24,48,96] as $n)$out.=$n===$size?'<strong>'.$n.' per page</strong>':'<a href="'.$url(1,$n).'">'.$n.' per page</a>';
    return $out.'</nav>';
}
function cafe_en_map_panel(int $mapped):string {
    return '<details class="dn-world-map-panel" id="world-map-panel"><summary>'.cafe_icon('pin').'Show locations on the map ('.$mapped.')</summary>'
        .'<p>Markers show approximate building locations. Check the entrance and floor with the venue. The list also includes places without a confirmed map location.</p>'
        .'<button type="button" id="world-map-start" hidden>Load map</button><p class="dn-muted">Opening the map loads tiles from OpenStreetMap. We do not request your location. © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</p>'
        .'<div id="world-map" hidden aria-label="Sign cafés around the world"></div><p id="world-map-status" role="status"></p></details>';
}
function cafe_en_policy(bool $world):string {
    $path=cafe_en_path($world);
    return '<aside id="cafe-guide" class="dn-cafe-policy"><h2>Before you visit</h2>'
        .'<p>Some venues host a signing meetup only on specific dates. Ask about reservations, fees, available sign languages and written communication. Check opening hours and the next meeting with the venue.</p>'
        .'<p>Deaf Navi is an independent, personally maintained directory based on public sources and reader contributions. The listing date shows when information was checked. Details can change.</p>'
        .'<p><a href="'.$path.'?lang=en#contact">Request a correction or removal</a> · <a href="/submit/'.($world?'?scope=overseas':'').'#request">Suggest a place (Japanese)</a></p></aside>';
}
function cafe_en_directory(bool $world,array $all,array $f,array $rows,int $total,int $page,int $size,int $mapped=0):string {
    $path=cafe_en_path($world);
    $title=$world?'Sign cafés overseas':'Sign cafés in Japan';
    $about=$world?'Find cafés and restaurants outside Japan by country, city and sign language support.':'Find signing cafés, restaurants and regular meetups by prefecture, city and communication options.';
    $fields=cafe_en_options($world,$all,$f);
    $place=$world?'country':'prefecture';
    $area=$fields[$place][1][$f[$place]]??'';
    if($f[$place]==='')$area=$fields['region'][1][$f['region']]??'';
    $chips=cafe_en_filters($world,$fields,$f);
    $quick=cafe_quick_places($all,$world,$chips!=='',true);
    $body=$world?'<script src="/world-cafes.js?v=20261215languages" defer></script>':'';
    $body.='<div class="dn-cafe-navigation">'.cafe_en_tabs($world)
        .'<details class="dn-guide-menu"><summary>Visitor guide<span aria-hidden="true">＋</span></summary><nav class="dn-section-links" aria-label="Visitor guide">'
        .cafe_guide_link('#cafe-atlas','Browse the map','pin').($world?cafe_guide_link('#world-map-panel','View locations','globe'):'')
        .cafe_guide_link('#cafe-guide','Before you visit','book').cafe_guide_link('#contact','Contact us','edit').'</nav></details></div>'
        .'<div class="dn-directory-layout">'.cafe_finder(cafe_en_form($world,$fields,$f),$all,$f,$world?'overseas':'domestic')
        .'<section id="cafes" tabindex="-1" class="dn-directory-results" aria-labelledby="cafe-list-heading"><h2 class="dn-visually-hidden" id="cafe-list-heading">Results</h2>'
        .'<div class="dn-result-bar"><p class="dn-result" role="status">'.cafe_icon('cup').'<span>'.e($area).'</span><strong>'.$total.($total===1?' place':' places').'</strong></p></div>'
        .$chips.($chips===''?$quick:'')
        .'<details class="dn-listing-advice"><summary>'.cafe_icon('book').'<span>Check dates and signing options before you visit</span></summary>'
        .'<p class="dn-muted dn-results-note">“Operating” does not mean open right now. Sign languages vary by region. Some staff sign only on specific days. Filters show confirmed features, so other locations may also offer support.</p></details>';
    if($world)$body.=cafe_en_map_panel($mapped);
    if($rows)$body.=cafe_en_table($world,$rows,$f).cafe_en_pages($world,$f,$total,$page,$size);
    else $body.='<section class="dn-empty"><h2>No places match these filters</h2><p>Try a wider area or fewer filters.</p><a href="'.$path.'?lang=en#cafe-search">Clear filters</a></section>';
    $body.=($chips!==''?$quick:'').'</section></div>'.cafe_en_policy($world).cafe_contact_form($world,false,false,true);
    $robots=$chips!==''||$page>1?'noindex,follow':'index,follow';
    $schema=['@context'=>'https://schema.org','@type'=>'ItemList','name'=>$title,'numberOfItems'=>$total,'itemListElement'=>[]];
    foreach($rows as $i=>$p)$schema['itemListElement'][]=['@type'=>'ListItem','position'=>($page-1)*$size+$i+1,'name'=>cafe_en_copy($p)['name'],'url'=>cafe_english_url(BASE.record_path($p))];
    return page($title,$body,$path,$about,[$schema],false,['robots'=>$robots]);
}
function cafe_en_detail(array $p):string {
    $v=cafe_en_copy($p);$world=$p['country_code']!=='JP';$path=cafe_en_path($world);
    $area=cafe_en_location($p);
    $city=$v['city'];
    if($city===$area||str_ends_with($city,', '.$area))$area='';
    $place=implode(', ',array_filter([$city,$area,$world?'':'Japan']));
    $areaSlug=$world?false:array_search($p['prefecture']??'',CAFE_REGION_PAGES,true);
    $areaLink=$areaSlug===false?'':'<a href="'.$path.'area/'.$areaSlug.'/?lang=en">More in '.e(cafe_en_location($p)).'</a>';
    $body='<div class="dn-cafe-navigation">'.cafe_en_tabs($world).'</div>'
        .'<article class="dn-visitor-profile cf-profile"><h2>'.e($place).'</h2>'
        .'<div class="dn-badges"><span class="dn-badge">'.e(cafe_en_type($p)).'</span><span class="dn-badge">'.e(CAFE_EN_STATUS[$p['status']]??'Unconfirmed').'</span></div>'
        .cafe_en_info($p,true).'</article><div class="dn-links"><a href="'.$path.'?lang=en">← '.($world?'All overseas cafés':'All cafés in Japan').'</a>'.$areaLink.'</div>'.cafe_en_policy($world);
    $meta=['cafeLanguage'=>true,'robots'=>cafe_record_seo($p)['robots']??'index,follow'];
    return page($v['name'],$body,record_path($p),$v['guide']?:$place,[],false,$meta);
}
function cafe_en_area(string $path,string $pref,array $rows):string {
    $name=cafe_en_prefs()[$pref];$title='Sign cafés in '.$name;
    $about='Explore signing cafés and meetups in '.$name.', Japan. Check local hours and communication options.';
    $body='<p>'.e($about).'</p><div class="dn-links"><a href="'.e(cafe_english_url(cafe_en_path(false),['prefecture'=>$pref],'#cafe-search')).'">Filter these cafés</a><a href="/connect/sign-cafe/?lang=en">All Japan</a></div>';
    $body.=$rows?cafe_en_table(false,$rows,['prefecture'=>$pref]):'<p>No local listings yet.</p>';
    return page($title,$body.cafe_en_policy(false),$path,$about,[],false,['cafeLanguage'=>true,'robots'=>$rows?'index,follow':'noindex,follow']);
}
