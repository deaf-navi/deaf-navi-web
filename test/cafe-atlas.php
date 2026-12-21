<?php
declare(strict_types=1);
require __DIR__.'/../server/core.php';
require __DIR__.'/../server/views.php';

$checks=0;
function atlas_check(bool $ok,string $what):void {
    global $checks;
    if(!$ok)throw new RuntimeException($what);
    ++$checks;
}
$map=cafe_atlas_data(false);
atlas_check(count($map['blocks'])===9,'Nine domestic blocks');
$prefs=[];
foreach($map['blocks'] as $block){
    foreach($block['prefs'] as $pref){
        atlas_check(!isset($prefs[$pref])&&!empty($map['mapPaths'][$pref]),'One path per prefecture: '.$pref);
        atlas_check(cafe_region_match($block['label'],$pref,'JP'),'Map matches directory: '.$pref);
        $prefs[$pref]=$block['label'];
    }
}
atlas_check(count($prefs)===47&&$prefs['三重県']==='東海'&&$prefs['山梨県']==='関東','Coverage and regional exceptions');
atlas_check(!cafe_region_match('九州・沖縄','大阪府','JP')&&cafe_region_match('沖縄','沖縄県','JP'),'Combined and legacy regions');
atlas_check(array_keys(cafe_finder_regions(''))===array_column($map['blocks'],'label'),'Select and map agree');
$_GET=['page'=>'2','q'=>'<test>','writing_support'=>'1','view'=>'cards','sort'=>'name','region'=>'東海','prefecture'=>'三重県'];
$f=domestic_filter_values();
$jp=cafe_atlas([],$f);
atlas_check(substr_count($jp,'<title>')===47&&str_contains($jp,'<title>三重県</title>'),'Rendered Japanese map');
atlas_check(!str_contains($jp,'<test>')&&!str_contains($jp,'page=2'),'No unescaped query or stale page');
atlas_check(str_contains($jp,'東海の都道府県')&&!str_contains($jp,'近畿の都道府県'),'Selected prefecture links');
$query=cafe_atlas_url($f,'関東','山梨県','domestic');
parse_str(parse_url($query,PHP_URL_QUERY),$params);
atlas_check($params['prefecture']==='山梨県'&&$params['region']==='関東'&&$params['q']==='<test>'&&!isset($params['view'])&&$params['writing_support']==='1'&&!isset($params['page']),'Map retains non-geographic filters');
$_GET=['country'=>'FR','region'=>'europe','tag'=>'eu','view'=>'cards','sort'=>'name'];
$world=world_filter_values();
$sample=['country_code'=>'FR','country_name'=>'フランス','world_region'=>'europe','status'=>'open'];
$html=cafe_atlas([$sample],$world,'overseas');
atlas_check(count(cafe_atlas_data(true))===count(WORLD_REGIONS)&&substr_count($html,'class="cf-map-label"')===7,'Seven world regions');
atlas_check(str_contains($html,'フランス<small>1件</small>'),'Countries include shops without coordinates');
$query=cafe_atlas_url($world,'asia','','overseas');
parse_str(parse_url($query,PHP_URL_QUERY),$params);
atlas_check(!isset($params['country'])&&!isset($params['tag'])&&$params['region']==='asia'&&$params['sort']==='name'&&!isset($params['view']),'Country and subregion cleared when changing world region');
$query=cafe_atlas_url(['period'=>'past','country'=>'FR','page'=>'3'],'近畿','奈良県','events');
atlas_check(str_ends_with($query,'#cafe-events')&&str_contains($query,'period=past')&&!str_contains($query,'country=FR'),'Event history retained');
$_GET=['lang'=>'en','region'=>'関東','view'=>'cards','q'=>'<sample>'];
$jp=cafe_atlas([],domestic_filter_values());
atlas_check(substr_count($jp,'<title>')===47&&str_contains($jp,'<title>Mie</title>')&&str_contains($jp,'Yamanashi<small>'),'English geography');
atlas_check(str_contains($jp,'lang=en')&&!str_contains($jp,'view=cards')&&!str_contains($jp,'<sample>'),'English map links keep the language and escape input');
$html=cafe_atlas([$sample],$world,'overseas');
atlas_check(str_contains($html,'France<small>1</small>')&&str_contains($html,'Europe')&&str_contains($html,'lang=en'),'English world map and counts');
atlas_check(!str_contains(cafe_atlas([],['period'=>'past'],'events'),'lang=en'),'Events keep their original map');
$unknown=['slug'=>'new-fixture','city'=>'Kyoto','name'=>'New venue','country_code'=>'JP','status'=>'open','prefecture'=>'京都府'];
atlas_check(cafe_en_copy($unknown)['name']==='New venue'&&cafe_en_copy($unknown)['guide']==='','No invented translation for future records');
$catalog=json_decode(file_get_contents(__DIR__.'/../server/cafe-places-en.json'),true,512,JSON_THROW_ON_ERROR);
atlas_check(count($catalog)>0&&!array_filter($catalog,fn($t)=>!$t['name']||!$t['guide']||!isset($t['hours'],$t['city'],$t['content'],$t['identity'],$t['schedule'])),'Every reviewed place has a name and English visitor summary');
$changed=$unknown; $changed['slug']=array_key_first($catalog);
atlas_check(cafe_en_copy($changed)['name']==='New venue'&&cafe_en_copy($changed)['guide']==='','A reused slug cannot expose a previous venue summary');
$upcoming=$unknown+['kind'=>'cafe','shop_type'=>'recurring_program','event_schedule'=>'2026年11月18日。2027年1月15日・2月12日。'];
$hours=cafe_en_hours(cafe_public_schedule($upcoming,new DateTimeImmutable('2026-12-01')));
atlas_check(!str_contains($hours,'Nov')&&str_contains($hours,'15 Jan 2027')&&str_contains($hours,'12 Feb 2027'),'English dates use the same public schedule as Japanese');
$hours=cafe_en_hours(cafe_public_schedule(['event_schedule'=>'2026年12月26日、1月23日。']+$upcoming,new DateTimeImmutable('2026-12-20')));
atlas_check(str_contains($hours,'26 Dec 2026')&&str_contains($hours,'23 Jan 2027'),'English dates cross the year');
echo json(['result'=>'CAFE_ATLAS_OK','checks'=>$checks])."\n";
