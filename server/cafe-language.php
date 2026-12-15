<?php
declare(strict_types=1);

// The public café routes opt in explicitly. The event calendar, admin and API keep their own language.
function cafe_english():bool {return ($_GET['lang']??'')==='en';}
function cafe_english_url(string $path,array $filters=[],string $anchor=''):string {
    unset($filters['view'],$filters['lang']);
    return $path.'?'.http_build_query(['lang'=>'en']+array_filter($filters,fn($v)=>$v!==''&&$v!==null)).$anchor;
}
function cafe_language_switch(string $path,bool $en):string {
    $params=[];
    foreach(['q','listing','region','prefecture','country','venue','brand','operation','relation','tag','history','shop_type','status','operator_type','sign_language_level','events','type','sort','dir','page','per_page','dn_client',...array_keys(CAFE_FEATURES)] as $key){
        if(isset($_GET[$key])&&is_string($_GET[$key])&&$_GET[$key]!=='')$params[$key]=$_GET[$key];
    }
    $jp=$path.($params?'?'.http_build_query($params):'');
    $out='<nav class="cf-language" aria-label="'.($en?'Language':'表示言語').'">';
    foreach(['ja'=>[$jp,'JP','日本語'],'en'=>[cafe_english_url($path,$params),'EN','English']] as $lang=>[$url,$code,$text]){
        $out.='<a href="'.e($url).'" lang="'.$lang.'" hreflang="'.$lang.'" aria-label="'.$text.'"'.(($en?'en':'ja')===$lang?' aria-current="true"':'').'>'.$code.'</a>';
    }
    return $out.'</nav>';
}
const CAFE_EN_COUNTRIES=[
    'JP'=>'Japan','AR'=>'Argentina','AT'=>'Austria','AU'=>'Australia','CA'=>'Canada','CH'=>'Switzerland','CO'=>'Colombia','CZ'=>'Czechia',
    'DE'=>'Germany','FR'=>'France','GB'=>'United Kingdom','HK'=>'Hong Kong','ID'=>'Indonesia','IE'=>'Ireland','IN'=>'India','IT'=>'Italy',
    'JM'=>'Jamaica','KE'=>'Kenya','KW'=>'Kuwait','MA'=>'Morocco','MX'=>'Mexico','MY'=>'Malaysia','NI'=>'Nicaragua','NL'=>'Netherlands',
    'NZ'=>'New Zealand','PH'=>'Philippines','SE'=>'Sweden','SG'=>'Singapore','TH'=>'Thailand','TZ'=>'Tanzania','UG'=>'Uganda','US'=>'United States',
    'VN'=>'Vietnam','ZA'=>'South Africa','AE'=>'United Arab Emirates'
];
const CAFE_EN_REGIONS=[
    '北海道'=>'Hokkaido','東北'=>'Tohoku','関東'=>'Kanto','北信越'=>'Hokushinetsu','東海'=>'Tokai','近畿'=>'Kinki',
    '中国'=>'Chugoku','四国'=>'Shikoku','九州・沖縄'=>'Kyushu & Okinawa','九州'=>'Kyushu','沖縄'=>'Okinawa','中部'=>'Chubu',
    'asia'=>'Asia','middle_east'=>'Middle East','europe'=>'Europe','africa'=>'Africa','north_america'=>'North America',
    'latin_america_caribbean'=>'Latin America & Caribbean','oceania'=>'Oceania','eu'=>'EU','americas'=>'Americas'
];
const CAFE_EN_STATUS=['open'=>'Operating','active_recurring'=>'Recurring','needs_review'=>'Check first','unknown'=>'Unconfirmed','temporarily_closed'=>'Temporarily closed','permanently_closed'=>'Closed','closed'=>'Closed'];
const CAFE_EN_TYPES=['permanent'=>'Café','restaurant'=>'Restaurant','bar'=>'Bar','sign_friendly_cafe'=>'Sign-friendly café','community_space'=>'Community space','community_program'=>'Meetup series','related_organization'=>'Group or class','recurring_program'=>'Regular meetup','recurring_popup'=>'Pop-up café','public_recurring'=>'Public meetup','facility_cafe'=>'On-site café','chain_signing_store'=>'Signing Store','unknown'=>'Type unconfirmed'];
const CAFE_EN_FEATURES=['is_deaf_owned'=>'Deaf-owned','has_deaf_staff'=>'Deaf staff','sign_language_support'=>'Order by signing','beginner_welcome'=>'Beginners welcome','writing_support'=>'Written notes','regular_events'=>'Regular events'];
const CAFE_EN_VENUES=['permanent_store'=>'Café or shop','recurring_cafe'=>'Regular meetup','community_space'=>'Community space','restaurant'=>'Restaurant','bar'=>'Bar','other'=>'Other'];
const CAFE_EN_RELATIONS=['official_signing_store'=>'Official Signing Store','deaf_owned'=>'Deaf-owned','deaf_operated'=>'Deaf-run','deaf_staffed'=>'Deaf or hard-of-hearing staff','sign_language_service'=>'Service in sign language','sign_language_community'=>'Signing community','recurring_sign_cafe'=>'Regular signing meetups','inclusive_disability_store'=>'Inclusive employment','unknown'=>'Unconfirmed'];
function cafe_en_prefs():array {
    static $prefs;
    return $prefs??=array_combine(explode(' ',JP_PREFECTURES),explode(' ','Hokkaido Aomori Iwate Miyagi Akita Yamagata Fukushima Ibaraki Tochigi Gunma Saitama Chiba Tokyo Kanagawa Niigata Toyama Ishikawa Fukui Yamanashi Nagano Gifu Shizuoka Aichi Mie Shiga Kyoto Osaka Hyogo Nara Wakayama Tottori Shimane Okayama Hiroshima Yamaguchi Tokushima Kagawa Ehime Kochi Fukuoka Saga Nagasaki Kumamoto Oita Miyazaki Kagoshima Okinawa'));
}
function cafe_en_location(array $p):string {
    if($p['country_code']==='JP')return cafe_en_prefs()[$p['prefecture']??'']??'Japan';
    return CAFE_EN_COUNTRIES[$p['country_code']]??(($p['country_name_en']??'')?:$p['country_code']);
}

// Reviewed English summaries only apply to the public fields they were written for.
// A change to the source must never leave obsolete opening hours or access advice on screen.
function cafe_en_signature(array $p,string $fields):string {
    return substr(hash('sha256',implode("\0",array_map(fn($k)=>$p[$k]??'',explode(' ',$fields)))),0,24);
}
function cafe_en_copy(array $p):array {
    static $translations;
    $translations??=json_decode(file_get_contents(__DIR__.'/cafe-places-en.json'),true,512,JSON_THROW_ON_ERROR);
    $v=$translations[$p['slug']??'']??null;
    if(!$v||$v['identity']!==cafe_en_signature($p,'name city country_code')){
        return ['name'=>$p['name'],'city'=>$p['city']??'','hours'=>'','guide'=>''];
    }
    if($v['content']!==cafe_en_signature($p,'status description sign_support reservation address notes'))$v['guide']='';
    // Recurring dates are pruned daily by cafe_public_schedule and formatted separately.
    $fields='status business_hours holidays recurrence'.(!empty($p['public_cafe_schedule'])?'':' event_schedule');
    if($v['schedule']!==cafe_en_signature($p,$fields))$v['hours']='';
    return $v;
}
function cafe_en_type(array $p):string {
    if(!empty($p['signing_store']))return 'Signing Store';
    return $p['country_code']==='JP'?(CAFE_EN_TYPES[$p['shop_type']??'']??'Other'):(CAFE_EN_VENUES[$p['venue_type']??'']??'Other');
}
function cafe_en_keywords(array $p):string {
    $copy=cafe_en_copy($p);
    $parts=[$copy['name'],$copy['city'],cafe_en_location($p),$copy['guide'],cafe_en_type($p)];
    if(($p['country_code']??'')==='JP')$parts[]='Japan';
    foreach(CAFE_EN_FEATURES as $key=>$label)if(($p[$key]??null)===true)$parts[]=$label;
    $s=implode(' ',$parts);
    // Keep accents for display, but allow searches such as "Crepe" and "Zurich".
    return normalized($s.' '.strtr($s,['é'=>'e','è'=>'e','ê'=>'e','É'=>'E','á'=>'a','à'=>'a','ä'=>'a','ü'=>'u','Ü'=>'U','ö'=>'o','í'=>'i','ó'=>'o','ộ'=>'o','ồ'=>'o','å'=>'a','Ž'=>'Z','ç'=>'c','ñ'=>'n','ắ'=>'a']));
}
