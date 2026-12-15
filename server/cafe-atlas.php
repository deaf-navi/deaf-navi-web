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
        // A geographic jump replaces subregions. Keep sort, view and non-geographic filters.
        unset($filters['tag']);
        $filters+=['view'=>world_view(),'sort'=>world_sort(),'dir'=>world_direction(),'per_page'=>world_page_size()];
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
        $label=$group['label'];$selected=$active===$region;
        $current=$selected?' aria-current="true"':'';
        $target=$url($region);
        $shapes.='<g data-zone="'.e($region).'"'.($selected?' class="is-current"':'').'>';
        if($world)$shapes.='<a tabindex="-1" href="'.$target.'"><path d="'.e($map[$region]).'"><title>'.e($label).'</title></path></a>';
        $total=0;
        foreach($group['areas'] as $id=>$name){
            $count=$counts[$id]??0;$total+=$count;
            $href=$url($region,$id);
            $chosen=$id===$place?' aria-current="true"':'';
            if(!$world)$shapes.='<a tabindex="-1" href="'.$href.'"'.$chosen.'><path d="'.e($map['mapPaths'][$name]).'"><title>'.e($name).'</title></path></a>';
            if($selected)$areas.='<a href="'.$href.'"'.$chosen.'>'.e($name).'<small>'.$count.'件</small></a>';
        }
        $shapes.='</g>';
        [$x,$y]=$group['pos'];
        $size=$world?43:91;
        $width=(int)round($size*(preg_match_all('/./us',$label)+1.05));
        $height=(int)round(2.35*$size);
        $labels.='<a class="cf-map-label" tabindex="-1" href="'.$target.'"'.$current.' transform="translate('.$x.' '.$y.')">'
            .'<rect x="'.(-$width/2).'" y="'.(-$height/2).'" width="'.$width.'" height="'.$height.'" rx="'.round($size*.65).'"/>'
            .'<text text-anchor="middle" y=".34em" font-size="'.$size.'">'.e($label).'</text></a>';
        $scene=$world?'':'<span aria-hidden="true" class="cf-scene" data-motif="'.$ordinal.'"></span>';
        $blocks.='<a href="'.$target.'"'.$current.'>'.$scene.'<span>'.e($label).'<small>'.$total.'件</small></span></a>';
        $ordinal++;
    }
    $view=$world?'0 0 1080 710':'-60 -90 2160 2180';
    $title=$world?'世界地図から探す':'地図から探す';
    $leaders=$world?'':'<path class="cf-leaders" d="'.e($map['mapLeaders']).'"/>';
    $reset=$world?'世界全体':'全国';
    $html='<aside class="cf-area" aria-label="地域を選択"><details id="cafe-atlas" class="cf-atlas'.($world?' cf-world':'').'" open>'
        .'<summary>'.cafe_icon($world?'globe':'map').$title.'</summary><div class="cf-map-content">'
        .'<svg viewBox="'.$view.'" class="cf-map" aria-hidden="true" focusable="false">'.$shapes.$leaders.$labels.'</svg>'
        .'<div class="cf-place-head">'.cafe_icon('pin').'<h2>地域から探す</h2>';
    if($active!==''||$place!=='')$html.='<a href="'.$url('').'">'.$reset.'へ</a>';
    $html.='</div>';
    if($areas!==''){
        $html.='<h3>'.e($groups[$active]['label']).'の'.($world?'国・地域':'都道府県').'</h3>'
            .'<nav class="cf-places" aria-label="'.($world?'国・地域':'都道府県').'で絞り込む">'.$areas.'</nav>'
            .'<h3>ほかの地域</h3>';
    }
    $html.='<nav class="cf-blocks" aria-label="地域で絞り込む">'.$blocks.'</nav>';
    if($events)$html.='<a class="cf-abroad" href="'.$url('海外').'">海外のイベントを見る</a>';
    return $html.'</div></details></aside>';
}
