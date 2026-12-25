<?php
declare(strict_types=1);
require_once __DIR__.'/access-crawl-reference.php';
require_once __DIR__.'/access-cafe-check-view.php';

const ACCESS_LIFETIME_METRICS=['views'=>'一般ブラウザーのページ閲覧数','requests'=>'全リクエスト','4xx'=>'要求エラー（4xx）','5xx'=>'サーバーエラー（5xx）'];
const ACCESS_PERIODS=['1m'=>'過去1か月','3m'=>'過去3か月','6m'=>'過去半年','12m'=>'過去1年','lifetime'=>'全期間累計'];
// Raised hands (applause in sign language). Shown by the playful theme, and only for a real increase.
const ACCESS_CHEER='<span class="aa-cheer" aria-hidden="true"><i></i><i></i><i></i></span>';

function access_period_links(string $selected=''): string {
    $out='<nav class="aa-presets" aria-label="サイト全体の期間別集計"><strong>サイト全体の集計</strong><div>';
    foreach (ACCESS_PERIODS as $period=>$label) {
        $out.='<a class="aa-button" href="'.admin_query(['view'=>'access','period'=>$period]).'"'
            .($period===$selected?' aria-current="page"':'').'>'.e($label).'</a>';
    }
    return $out.'</div></nav>';
}

function access_lifetime_snapshot(?string &$problem=null): ?array {
    $file=access_visitor_dir().'/lifetime.json';
    $problem='累計の保存ファイルを確認できません。集計サービスの実行結果を確認してください。';
    if (!file_exists($file) && !is_link($file)) {
        $problem='累計は未取得です。初回集計の完了後に再表示してください。';
        return null;
    }
    if (!is_file($file) || is_link($file) || !is_readable($file) || filesize($file)>8*1048576) return null;
    $data=json_decode((string)@file_get_contents($file),true,16);
    if (!is_array($data) || !in_array($data['version']??null,[1,2,3],true)
        || !is_string($data['as_of']??null) || strtotime($data['as_of'])===false
        || !is_int($data['invalid']??null) || $data['invalid']<0) return null;
    foreach (['first','last'] as $key) {
        if (!array_key_exists($key,$data) || ($data[$key]!==null && !is_int($data[$key]) && !is_float($data[$key]))) return null;
    }
    $daily=$data['version']>=2;
    if ($data['version']===3 && ($data['traffic_rule']??null)!=='unused-path-v1') return null;
    $buckets=$data[$daily?'days':'months']??null;
    if (!is_array($buckets)) return null;
    if (($buckets && ($data['first']===null || $data['last']===null || $data['first']>$data['last']))
        || (!$buckets && ($data['first']!==null || $data['last']!==null))) return null;
    foreach ($buckets as $date=>$counts) {
        if (!is_string($date) || !is_array($counts)) return null;
        $pattern=$daily?'/^(\d{4})-(\d{2})-(\d{2})$/D':'/^(\d{4})-(\d{2})$/D';
        if (!preg_match($pattern,$date,$parts) || !checkdate((int)$parts[2],(int)($parts[3]??1),(int)$parts[1])) return null;
        foreach (ACCESS_LIFETIME_METRICS as $key=>$_) {
            if (!is_int($counts[$key]??null) || $counts[$key]<0) return null;
        }
        if ($data['version']===3) {
            foreach (array_keys(ACCESS_TRAFFIC+['guarded'=>1]) as $key) {
                if (!is_int($counts[$key]??null) || $counts[$key]<0) return null;
            }
            if ($counts['normal']+$counts['error']+$counts['probe']!==$counts['requests'] || $counts['guarded']>$counts['probe']) return null;
        }
    }
    return $data;
}

function access_period_report(array $snapshot,string $period,DateTimeImmutable $today): array {
    $all=$period==='lifetime';
    $from=$all?null:access_months_before($today,(int)$period)->format('Y-m-d');
    $to=$all?null:$today->modify('-1 day')->format('Y-m-d');
    $empty=array_fill_keys(array_keys(ACCESS_LIFETIME_METRICS),0);
    $total=$empty;
    $months=[];
    $days=[];
    $traffic=$snapshot['version']===3?array_fill_keys(array_keys(ACCESS_TRAFFIC+['guarded'=>1]),0):null;
    foreach ($snapshot[$snapshot['version']>=2?'days':'months'] as $date=>$counts) {
        if (!$all && ($date<$from || $date>$to)) continue;
        $month=substr($date,0,7);
        $months[$month]??=$empty;
        foreach ($empty as $key=>$_) {
            $months[$month][$key]+=$counts[$key];
            $total[$key]+=$counts[$key];
        }
        if ($snapshot['version']>=2) $days[$date]=$counts;
        if ($traffic!==null) foreach (array_keys($traffic) as $key) $traffic[$key]+=$counts[$key];
    }
    krsort($months);
    krsort($days);
    $missing=$all?null:$today->diff(new DateTimeImmutable($from,$today->getTimezone()))->days-count($days);
    if ($all && $snapshot['version']>=2 && $snapshot['days']) {
        $dates=array_keys($snapshot['days']);
        $first=new DateTimeImmutable(min($dates),$today->getTimezone());
        $last=new DateTimeImmutable(max($dates),$today->getTimezone());
        $missing=$first->diff($last)->days+1-count($days);
    }
    return compact('total','months','days','from','to','missing','traffic');
}

function access_lifetime_download(array $snapshot,string $period,array $report): never {
    require_user(true);
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="deafnavi-access-'.$period.'.csv"');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    $out=fopen('php://output','wb');
    fwrite($out,"\xEF\xBB\xBF");
    $rows=[
        ['集計日時（日本時間）',access_iso_time($snapshot['as_of'])],
        ['対象期間',ACCESS_PERIODS[$period],$report['from']??'最初の保存記録',$report['to']??'集計時点'],
        ['保存ログの最初の記録',access_time($snapshot['first'])],['保存ログの最後の記録',access_time($snapshot['last'])],
        ['保存ログ全体の形式不明件数（集計外）',$snapshot['invalid']],
        ['対象期間で記録を確認できない日数',$report['missing']??'UNKNOWN'],
        ['記録月（日本時間）',...array_values(ACCESS_LIFETIME_METRICS)],
        [ACCESS_PERIODS[$period],...($report['months']?array_values($report['total']):array_fill(0,4,'UNKNOWN'))]
    ];
    foreach ($report['months'] as $month=>$counts) $rows[]=[$month,...array_values($counts)];
    if ($report['traffic']!==null) {
        $rows[]=['アクセスの分類',...array_values(ACCESS_TRAFFIC),'探索のうち入口で拒否'];
        $rows[]=[ACCESS_PERIODS[$period],...($report['months']?array_values($report['traffic']):array_fill(0,4,'UNKNOWN'))];
    }
    foreach ($rows as $row) fputcsv($out,array_map('access_csv_cell',$row),',','"','');
    fclose($out);
    exit;
}

function access_period_daily_series(array $report,string $metric='views'): array {
    if (!$report['from'] || !$report['to']) return [];
    $counts=array_map(fn($row)=>$row[$metric],$report['days']);
    // A missing snapshot bucket is unknown, including days after its last update.
    return access_chart_series($report,$counts,null,false);
}

function access_period_daily_chart(array $report,?array $reference=null): string {
    $series=$reference??access_period_daily_series($report);
    if (!$series) return '';
    $out=access_section('日別のアクセス数',$reference!==null?'自動巡回疑いを除いた参考PVです。上の「一般ブラウザーのページ閲覧数」は除外前です。未判定の日は灰色で表示します。':'一般ブラウザーのページ閲覧数を、1日1本の棒で表示します。上の合計・日別の表と同じ集計値です。');
    if (!$report['days']) return $out.'<p class="aa-note">この期間の日別データは未取得です。0件という意味ではありません。</p></section>';
    $max=max([1,...array_values(array_filter($series,fn($n)=>$n!==null))]);
    $step=10 ** floor(log10($max));
    $ceiling=(int)(ceil($max/$step)*$step);
    $plotWidth=max(720,count($series)*8);
    $dayWidth=$plotWidth/count($series);
    $width=$plotWidth+64;
    $out.='<p class="aa-note" id="aa-daily-help">棒にカーソルを合わせると日付と件数、選ぶと下の日別の表を表示します。画面が狭い場合は横にスクロールできます。灰色の帯は未取得で、0件とは異なります。</p>';
    $out.='<div class="aa-period-chart" role="region" aria-label="日別のページ閲覧数グラフ" aria-describedby="aa-daily-help" tabindex="0">';
    $out.='<svg width="'.$width.'" height="244" viewBox="0 0 '.$width.' 244" role="group" aria-label="'.e($report['from'].' ～ '.$report['to']).'の日別ページ閲覧数">';
    foreach ([0,1,2] as $tick) {
        $y=20+$tick*90;
        $out.='<path class="admin-chart-grid" d="M56 '.$y.'H'.$width.'"/><text class="aa-chart-label" x="48" y="'.($y+4).'" text-anchor="end">'.number_format($ceiling*(2-$tick)/2, $ceiling%2 && $tick===1?1:0).'</text>';
    }
    $i=0;
    foreach ($series as $day=>$count) {
        $x=56+$i*$dayWidth;
        $label=$day.'：'.($count===null?'未取得':number_format($count).'件');
        $height=$count===null?180:($count===0?0: max(1,$count/$ceiling*180));
        $out.='<a href="#aa-day-'.e($day).'" aria-label="'.e($label).'。日別の表を表示"><title>'.e($label).'</title><rect class="aa-chart-hit" x="'.round($x,2).'" y="20" width="'.round($dayWidth,2).'" height="180"/>';
        $barX=round($x+1,2); $barWidth=round($dayWidth-2,2);
        $out.='<rect class="'.($count===null?'admin-chart-unknown':'admin-chart-bar').'" x="'.$barX.'" y="'.round(200-$height,2).'" width="'.$barWidth.'" height="'.round($height,2).'"/>';
        if ($count===0) $out.='<path class="aa-chart-zero" d="M'.$barX.' 200h'.$barWidth.'"/>';
        $out.='</a>';
        if ($i%7===0 || ($i===count($series)-1 && $i%7>=5)) $out.='<text class="aa-chart-label" x="'.round($x+$dayWidth/2,2).'" y="222" text-anchor="middle">'.e(substr($day,5)).'</text>';
        $i++;
    }
    return $out.'</svg></div><a class="aa-button" href="#aa-day-'.e($report['to']).'">日別の数値を見る</a></section>';
}

// Only subtract a validated, full-site daily count from the same snapshot.
function access_reference_series(array $snapshot,array $range,DateTimeImmutable $now): array {
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->setTime(0,0);
    $earliest=access_retention_start($today)->format('Y-m-d');
    $cutoff=$today->format('Y-m-d');
    $data=$snapshot['crawl_reference']??[];
    $suspected=($data['rule']??null)===ACCESS_CRAWL_REFERENCE_RULE&&is_array($data['days']??null)?$data['days']:[];
    $series=access_chart_series($range,[],null,false);
    foreach ($series as $day=>$_) {
        $views=$snapshot['days'][$day]['views']??null;
        $n=$suspected[$day]??null;
        if ($day>=$earliest && $day<$cutoff && is_int($views) && is_int($n) && $n>=0 && $n<=$views)
            $series[$day]=$views-$n;
    }
    return $series;
}

// A total exists only when every day in the range has a verified count.
function access_reference_total(array $series): ?int {
    return $series && !in_array(null,$series,true)?array_sum($series):null;
}

function access_reference_change(?int $current,?int $prior,string $label): string {
    if ($current===null || $prior===null) return '<span class="aa-unknown">'.e($label).'に未判定の日があり比較不可</span>';
    $difference=$current-$prior;
    if ($difference===0) return '<span class="aa-delta">'.e($label).'と同じ</span>';
    $sign=$difference>0?'+':'';
    $percent=$prior>0?'（'.$sign.number_format($difference/$prior*100,1).'%）':'（'.$label.'は0件）';
    return '<span class="aa-delta '.($difference>0?'is-up':'is-down').'">'.e($label).'より <b>'.$sign.number_format($difference).'件</b>'.e($percent).'</span>';
}

// The most prominent figure is reserved for a complete, sitewide reference total.
// Pass null for $prior when no comparison was requested.
function access_reference_lead(array $snapshot,array $series,?array $prior=null): string {
    $total=access_reference_total($series);
    if ($total===null) return '';
    $before=$prior===null?null:access_reference_total($prior);
    $views=0;
    foreach ($series as $day=>$_) $views+=$snapshot['days'][$day]['views'];
    $out='<div class="aa-lead"><h2>参考PV</h2><p class="aa-lead-scope">自動巡回の疑いを除いた、サイト全体の閲覧数</p>'
        .'<p class="aa-lead-value"><strong>'.number_format($total).'</strong>件</p>';
    if ($prior!==null) $out.='<p class="aa-lead-change">'.access_reference_change($total,$before,'前期間').($before!==null&&$total>$before?ACCESS_CHEER:'').'</p>';
    $out.='<dl class="aa-lead-facts">';
    if (count($series)>1) {
        $out.='<div><dt>1日平均</dt><dd>約'.number_format($total/count($series)).'件</dd></div>';
        if ($total>0) {
            $peak=max($series); $day=new DateTimeImmutable((string)array_search($peak,$series,true));
            $out.='<div><dt>最も多い日</dt><dd>'.$day->format('n/j').'（'.['日','月','火','水','木','金','土'][(int)$day->format('w')].'）'.number_format($peak).'件</dd></div>';
        }
    }
    return $out.'<div><dt>計算の内訳</dt><dd>保存したPV '.number_format($views).' − 自動巡回の疑い '.number_format($views-$total).'</dd></div></dl></div>';
}

// Report how much was confirmed instead of presenting a partial sum as the total.
function access_reference_gap(array $series): string {
    $known=array_filter($series,fn($n)=>$n!==null);
    if (!$known) return '参考PVは未判定です。0件という意味ではありません。';
    return '参考PVは期間全体では未判定です。確認できた'.count($known).'日分（全'.count($series).'日）の小計は'.number_format(array_sum($known)).'件です。';
}

function access_crawl_reference_view(array $snapshot, ?string $from, ?string $to, DateTimeImmutable $now): string {
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->setTime(0,0);
    $earliest=access_retention_start($today)->format('Y-m-d');
    $start=max($from??$today->modify('-14 days')->format('Y-m-d'),$earliest);
    $end=min($to??$today->modify('-1 day')->format('Y-m-d'),$today->format('Y-m-d'));
    $out=access_section('日別の参考PV','多数のページを短時間に巡る場合や、閲覧通知が少なく高頻度のアクセスが続く場合に、自動巡回を疑います。参考PVは既存PVから疑い分を引いた値です。サイト全体・日本時間。');
    if ($start>$end) return $out.'<p class="aa-note">未判定。直近6か月の確定日が対象です。</p></section>';
    if (!$from) $out.='<p class="aa-note">直近14日間を表示しています。過去の日付は期間別集計で最大6か月前まで確認できます。</p>';
    $reference=access_reference_series($snapshot,['from'=>$start,'to'=>$end],$today);
    $out.=access_table('自動巡回疑いと参考PV',['日付（日本時間）','既存PV','自動巡回疑い','参考PV']);
    for ($date=new DateTimeImmutable($end,$today->getTimezone()); ($day=$date->format('Y-m-d'))>=$start; $date=$date->modify('-1 day')) {
        $views=$snapshot['days'][$day]['views']??null;
        $adjusted=$reference[$day];
        $out.='<tr><th scope="row">'.e($day).'</th><td class="aa-number">'.(is_int($views)?number_format($views):'未取得')
            .'</td><td class="aa-number">'.($adjusted!==null?number_format($views-$adjusted):'未判定').'</td><td class="aa-number">'
            .($adjusted!==null?number_format($adjusted):'未判定').'</td></tr>';
    }
    return $out.access_table_end(false,4).'<p class="aa-note">翌朝に更新します。未判定は集計中または判定に必要な情報が不足している日です。既存PVと推定ユニーク数は変わりません。</p></section>';
}

function access_lifetime_view(string $period='lifetime'): string {
    $snapshot=access_lifetime_snapshot($problem);
    $out='<div class="access-analytics">'.access_period_links($period).'<div class="aa-toolbar"><h2>'.e(ACCESS_PERIODS[$period]).'</h2><a class="aa-button" href="/admin/?view=access">期間を指定して詳細分析</a></div>';
    $export=input($_GET,'export',10)==='csv';
    if (!$snapshot || ($snapshot['version']===1 && $period!=='lifetime')) {
        if ($export) {
            http_response_code(503);
            header('Content-Type: text/plain; charset=UTF-8');
            header('Cache-Control: private, no-store');
            exit($snapshot?'日別集計の初回更新をお待ちください。':$problem);
        }
        return $out.'<p class="aa-notice" role="status">'.e($snapshot?'日別集計の初回更新後に表示されます。全期間累計は利用できます。':$problem).'</p></div>';
    }
    $today=new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo'));
    $report=access_period_report($snapshot,$period,$today);
    if ($export) access_lifetime_download($snapshot,$period,$report);
    $out.='<div class="aa-period">';
    if ($report['from']) $out.='<p><strong>'.e($report['from'].' ～ '.$report['to']).'</strong>（昨日まで・日本時間）</p>';
    $out.='<a class="aa-button" href="'.admin_query(['view'=>'access','period'=>$period,'export'=>'csv']).'">この期間のCSVを保存</a></div>';
    if (strtotime($snapshot['as_of'])<$today->getTimestamp()) $out.='<p class="aa-notice" role="status">本日分の更新待ちです。前回の集計日時までの値を表示しています。</p>';
    if ($report['missing']) $out.='<p class="aa-notice" role="status">対象期間のうち '.number_format($report['missing']).' 日は記録を確認できません。件数は記録のある範囲の合計です。</p>';
    if ($snapshot['invalid']) $out.='<p class="aa-notice" role="status">保存ログ全体に形式不明の記録が '.number_format($snapshot['invalid']).' 件あり、集計から除外しました。</p>';
    if (!$report['months']) $out.='<p class="aa-notice" role="status">対象期間に集計できる記録がありません。</p>';
    $reference=$report['from']?access_reference_series($snapshot,$report,$today):[];
    $lead=access_reference_lead($snapshot,$reference);
    $out.='<div class="aa-board'.($lead===''?' is-raw':'').'">'.$lead.'<dl class="aa-metrics aa-lifetime-metrics">';
    foreach (ACCESS_LIFETIME_METRICS as $key=>$label) $out.='<div><dt>'.e($label).'</dt><dd>'.access_number($report['months']?$report['total'][$key]:null).'</dd></div>';
    $out.='</dl></div>';
    if ($lead==='' && $report['from']) $out.='<p class="aa-note">'.e(access_reference_gap($reference)).'</p>';
    $out.='<p class="aa-note">ページ閲覧数は一般ブラウザーによる公開ページの閲覧です。自動巡回の疑いは差し引いていません。全リクエストには画像、API、bot、管理画面も含みます。</p>';
    $out.='<p class="aa-note">確認できた保存ログ：'.e(access_time($snapshot['first'])).' ～ '.e(access_time($snapshot['last'])).'<br>集計日時：'.e(access_iso_time($snapshot['as_of'])).'（日本時間）</p>';
    $out.=access_period_daily_chart($report,$reference);
    if ($report['traffic']!==null) {
        $out.=access_section('アクセスの分類','通常アクセスには画像や検索エンジンの取得も含みます。エラーは探索の疑いを除く4xx・5xxです。上のHTTP応答別件数には探索も含みます。');
        $out.='<dl class="aa-metrics">';
        foreach (ACCESS_TRAFFIC as $key=>$label) $out.='<div><dt>'.e($label).'</dt><dd>'.access_number($report['months']?$report['traffic'][$key]:null).'</dd></div>';
        $out.='</dl>';
        if ($report['months']) $out.='<p>探索のうち入口で拒否した記録 '.number_format($report['traffic']['guarded']).' 件。残りはURLに基づく推定です。</p>';
        $out.='</section>';
    } else $out.='<p class="aa-note">3分類の件数は次回の集計更新後に表示します。</p>';
    $searchFrom=max($report['from']??$today->modify('-7 days')->format('Y-m-d'),access_retention_start($today)->format('Y-m-d'));
    $searchTo=$report['to']??$today->modify('-1 day')->format('Y-m-d');
    $out.=access_search_uu_view(access_search_uu_days([],$snapshot['search_uu']??null),$searchFrom,$searchTo,$today);
    $min=access_retention_start($today)->format('Y-m-d');
    if ($report['days']) {
        $first=max($min,min(array_keys($report['days'])));
        $last=min($today->format('Y-m-d'),max(array_keys($report['days'])));
        if ($first<=$last) {
            $url=admin_query(['view'=>'access','tab'=>'requests','mode'=>'requests','client'=>'all','compare'=>'off','from'=>$first,'to'=>$last]);
            $out.='<p class="aa-open"><a class="aa-button" href="'.$url.'">個別履歴を開く</a> <small>'.e($first.' ～ '.$last).'</small></p>';
            $out.='<nav class="aa-presets" aria-label="期間内の分類別履歴"><strong>期間内の分類別履歴</strong><div>';
            foreach (ACCESS_TRAFFIC as $key=>$label) $out.='<a class="aa-button" href="'.$url.'&amp;traffic='.$key.'">'.e($label).'</a>';
            $out.='</div></nav>';
        }
    }
    $out.=access_section('記録月別の内訳','選んだ期間内の件数です。詳細ログが残っている期間は、エラー件数から個別履歴を開けます。');
    $out.=access_table('月別アクセス件数',['記録月（日本時間）',...array_values(ACCESS_LIFETIME_METRICS)]);
    $lastDay=(new DateTimeImmutable($snapshot['as_of']))->setTimezone($today->getTimezone())->format('Y-m-d');
    foreach ($report['months'] as $month=>$counts) {
        $start=max($month.'-01',$report['from']??$month.'-01');
        $monthEnd=(new DateTimeImmutable($month.'-01',$today->getTimezone()))->modify('last day of this month')->format('Y-m-d');
        $end=min($monthEnd,$report['to']??$lastDay,$lastDay,$today->format('Y-m-d'));
        $out.='<tr><th scope="row">'.e($month).'</th>';
        foreach (ACCESS_LIFETIME_METRICS as $key=>$label) {
            $value=number_format($counts[$key]);
            if ($counts[$key] && in_array($key,['4xx','5xx'],true) && $start>=$min && $start<=$end) {
                $href=admin_query(['view'=>'access','tab'=>'requests','mode'=>'requests','client'=>'all','status'=>$key,
                    'from'=>$start,'to'=>$end,'compare'=>'off']);
                $value='<a href="'.$href.'" aria-label="'.e($month.' '.$label.'の履歴').'">'.$value.'</a>';
            }
            $out.='<td class="aa-number">'.$value.'</td>';
        }
        $out.='</tr>';
    }
    $out.=access_table_end(!$report['months'],5).'</section>';
    if ($report['from'] && $report['days']) {
        $out.='<details class="aa-section" id="aa-period-days"><summary>日別の内訳（記録のある '.count($report['days']).' 日）</summary>';
        $out.=access_table('日別アクセス件数',['記録日（日本時間）','参考PV',...array_values(ACCESS_LIFETIME_METRICS)]);
        foreach (array_reverse(access_period_daily_series($report),true) as $day=>$_count) {
            $counts=$report['days'][$day]??null;
            $out.='<tr id="aa-day-'.e($day).'"><th scope="row">'.e($day).'</th><td class="aa-number">'.access_number($reference[$day]).'</td>';
            foreach (ACCESS_LIFETIME_METRICS as $key=>$_) $out.='<td class="aa-number">'.($counts===null?'未取得':number_format($counts[$key])).'</td>';
            $out.='</tr>';
        }
        $out.=access_table_end(false,6).'</details>';
    }
    $out.='<details class="aa-fold"><summary>参考PVと自動巡回疑いの日別内訳</summary>'.access_crawl_reference_view($snapshot,$report['from'],$report['to'],$today).'</details>';
    $out.=access_cafe_check_view($report['from'],$report['to'],$today);
    return $out.'<div class="aa-more">'.access_traffic_links().'</div></div>';
}
