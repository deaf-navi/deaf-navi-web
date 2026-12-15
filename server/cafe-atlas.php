<?php
declare(strict_types=1);

// The Japanese boundaries and label positions are built from the circle directory.
// World boundaries come from scripts/cafe-world-map.mjs. Both are local assets.
function cafe_atlas_data(bool $world):array {
    static $files=[];
    $name=$world?'world':'japan';
    return $files[$name]??=json_decode(file_get_contents(__DIR__.'/cafe-'.$name.'.json'),true,512,JSON_THROW_ON_ERROR);
}

function cafe_atlas_url(array $filters,string $region,string $place,string $scope):string {
    $world=$scope==='overseas';
    $key=$world?'country':'prefecture';
    unset($filters['page']);
    if($world){
        // A geographic jump replaces subregions. Keep sort and non-geographic filters.
        unset($filters['tag']);
        $filters+=['sort'=>world_sort(),'dir'=>world_direction(),'per_page'=>world_page_size()];
    }
    if($scope==='events')unset($filters['country']);
    $filters['region']=$region;
    $filters[$key]=$place;
    return '?'.http_build_query(array_filter($filters,fn($v)=>$v!=='')).($scope==='events'?'#cafe-events':'#cafes');
}

// The map has an equivalent set of text links below it for keyboard and touch users.
function cafe_atlas(array $all,array $filters,string $scope='domestic'):string {
    $world=$scope==='overseas';
    $events=$scope==='events';
    $en=!$events&&cafe_english();
    if($en)$filters['lang']='en';
    $suffix=$en?'':'件';
    $map=cafe_atlas_data($world);
    $key=$world?'country':'prefecture';
    $place=$filters[$key]??'';
    $active=$filters['region']??'';
    $url=fn($region,$sub='')=>e(cafe_atlas_url($filters,$region,$sub,$scope));
    $groups=[];$counts=[];
    if($world){
        $positions=['asia'=>[877,248],'middle_east'=>[674,339],'europe'=>[526,155],
            'africa'=>[548,468],'north_america'=>[204,220],'latin_america_caribbean'=>[233,492],'oceania'=>[882,585]];
        foreach(WORLD_REGIONS as $id=>$label)$groups[$id]=['label'=>$label,'pos'=>$positions[$id],'areas'=>[]];
    }else{
        foreach($map['blocks'] as $b){
            $label=$b['label'];
            $groups[$label]=['label'=>$label,'pos'=>[$b['x'],$b['y']],'areas'=>array_combine($b['prefs'],$b['prefs'])];
            if(in_array($place,$b['prefs'],true))$active=$label;
        }
        if(in_array($active,['九州','沖縄'],true))$active='九州・沖縄';
    }
    $base=$filters;
    unset($base['region'],$base[$key],$base['tag']);
    if($events)unset($base['country']);
    $words=$scope==='domestic'?domestic_search_terms($base):null;
    foreach($all as $p){
        if($world){
            $region=$p['world_region']??'';
            $id=$p['country_code'];
            if(isset($groups[$region])){
                $groups[$region]['areas'][$id]=$p['country_name']?:$id;
                if($id===$place)$active=$region;
            }
            if(!world_matches($p,$base))continue;
        }else{
            $id=$p['prefecture'];
            if($events){
                if($p['country_code']!=='JP'||cafe_event_period($p)!==$base['period']||!cafe_event_matches($p,$base))continue;
            }elseif(!domestic_matches($p,$base,$words))continue;
        }
        $counts[$id]=($counts[$id]??0)+1;
    }

    $shapes=$labels=$blocks=$areas='';
    $ordinal=0;
    foreach($groups as $region=>$group){
        $label=$en?CAFE_EN_REGIONS[$region]:$group['label'];$selected=$active===$region;
        $current=$selected?' aria-current="true"':'';
        $target=$url($region);
        $shapes.='<g data-zone="'.e($region).'"'.($selected?' class="is-current"':'').'>';
        if($world)$shapes.='<a tabindex="-1" href="'.$target.'"><path d="'.e($map[$region]).'"><title>'.e($label).'</title></path></a>';
        $total=0;
        foreach($group['areas'] as $id=>$name){
            $display=$en?($world?(CAFE_EN_COUNTRIES[$id]??$id):(cafe_en_prefs()[$id]??$name)):$name;
            $count=$counts[$id]??0;$total+=$count;
            $href=$url($region,$id);
            $chosen=$id===$place?' aria-current="true"':'';
            if(!$world)$shapes.='<a tabindex="-1" href="'.$href.'"'.$chosen.'><path d="'.e($map['mapPaths'][$name]).'"><title>'.e($display).'</title></path></a>';
            if($selected)$areas.='<a href="'.$href.'"'.$chosen.'>'.e($display).'<small>'.$count.$suffix.'</small></a>';
        }
        $shapes.='</g>';
        [$x,$y]=$group['pos'];
        $short=$en?(['north_america'=>'N. America','latin_america_caribbean'=>'Latin Am.','九州・沖縄'=>'Kyushu + Okinawa'][$region]??$label):$label;
        $size=$en?($world?34:($region==='九州・沖縄'?54:65)):($world?43:91);
        $width=(int)round($size*(preg_match_all('/./us',$short)*($en?0.586:1)+1.05));
        $height=(int)round(2.35*$size);
        $labels.='<a class="cf-map-label" tabindex="-1" href="'.$target.'"'.$current.' transform="translate('.$x.' '.$y.')">'
            .'<rect x="'.(-$width/2).'" y="'.(-$height/2).'" width="'.$width.'" height="'.$height.'" rx="'.round($size*.65).'"/>'
            .'<text text-anchor="middle" y=".34em" font-size="'.$size.'">'.e($short).'</text></a>';
        $scene=$world?'':'<span aria-hidden="true" class="cf-scene" data-motif="'.$ordinal.'"></span>';
        $blocks.='<a href="'.$target.'"'.$current.'>'.$scene.'<span>'.e($label).'<small>'.$total.$suffix.'</small></span></a>';
        $ordinal++;
    }
    $view=$world?'0 0 1080 710':'-60 -90 2160 2180';
    $title=$world?'世界地図から探す':'地図から探す';
    $leaders=$world?'':'<path class="cf-leaders" d="'.e($map['mapLeaders']).'"/>';
    $reset=$world?'世界全体':'全国';
    if($en){$title=$world?'World map':'Map of Japan';$reset=$world?'All regions':'All Japan';}
    $html='<aside class="cf-area" aria-label="'.($en?'Select an area':'地域を選択').'"><details id="cafe-atlas" class="cf-atlas'.($world?' cf-world':'').'" open>'
        .'<summary>'.cafe_icon($world?'globe':'map').$title.'</summary><div class="cf-map-content">'
        .'<svg viewBox="'.$view.'" class="cf-map" aria-hidden="true" focusable="false">'.$shapes.$leaders.$labels.'</svg>'
        .'<div class="cf-place-head">'.cafe_icon('pin').'<h2>'.($en?'Browse by region':'地域から探す').'</h2>';
    if($active!==''||$place!=='')$html.='<a href="'.$url('').'">'.$reset.($en?'':'へ').'</a>';
    $html.='</div>';
    if($areas!==''){
        $areaLabel=$world?'国・地域':'都道府県';
        $title=$en?CAFE_EN_REGIONS[$active]:$groups[$active]['label'].'の'.$areaLabel;
        $html.='<h3>'.e($title).'</h3><nav class="cf-places" aria-label="'.($en?($world?'Countries and territories':'Prefectures'):$areaLabel.'で絞り込む').'">'.$areas.'</nav>'
            .'<h3>'.($en?'Other regions':'ほかの地域').'</h3>';
    }
    $html.='<nav class="cf-blocks" aria-label="'.($en?'Filter by region':'地域で絞り込む').'">'.$blocks.'</nav>';
    if($events)$html.='<a class="cf-abroad" href="'.$url('海外').'">海外のイベントを見る</a>';
    return $html.'</div></details></aside>';
}
