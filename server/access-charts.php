<?php
declare(strict_types=1);

function access_chart_series(array $options, array $days, ?float $started, bool $complete=true): array {
    $series = [];
    $day = new DateTimeImmutable($options['from'], new DateTimeZone('Asia/Tokyo'));
    $end = new DateTimeImmutable($options['to'], new DateTimeZone('Asia/Tokyo'));
    for (; $day <= $end; $day = $day->modify('+1 day')) {
        $date = $day->format('Y-m-d');
        $series[$date] = isset($days[$date]) ? (int)$days[$date]
            : (!$complete || $started === null || $day->modify('+1 day')->getTimestamp() <= $started ? null : 0);
    }
    return $series;
}

// Up to 10 days, each bar gets its date and value so no hover is needed.
// The links in the chart carry the same values for assistive technology.
function access_chart_dates(array $series): string {
    $dates=array_keys($series); $count=count($dates);
    $short=fn(string $date): string=>str_replace('-','/',substr($date,5));
    if ($count>31) {
        return '<div class="admin-chart-dates" aria-hidden="true"><span>'.e($short($dates[0])).'</span><span>'
            .e($short($dates[(int)floor(($count-1)/2)])).'</span><span>'.e($short($dates[$count-1])).'</span></div>';
    }
    $values=$count<=10; $every=$values?1:(int)ceil($count/5);
    $largest=max([0,...array_values($series)]);
    $size=$largest>=100000?' is-wide':($largest>=10000?' is-five':($largest>=1000?' is-four':''));
    $out='<div class="admin-chart-dates is-daily'.($values?' has-values'.$size:'').'" aria-hidden="true">';
    foreach ($dates as $i=>$date) {
        $out.='<span>';
        if (($count-1-$i)%$every===0) $out.='<span><span class="admin-chart-month">'.e(substr($date,5,2)).'/</span>'.e(substr($date,8,2)).'</span>';
        if ($values) {
            $weekday=['日','月','火','水','木','金','土'][(int)(new DateTimeImmutable($date))->format('w')];
            $out.='<small>'.$weekday.'</small><b>'.($series[$date]===null?'–':number_format($series[$date])).'</b>';
        }
        $out.='</span>';
    }
    return $out.'</div>';
}

function access_daily_chart(string $title, string $unit, array $series, array $base, bool $available, ?int $comparisonMax=null): string {
    $out = '<figure class="admin-access-chart"><figcaption>'.e($title).'<small>日別・'.e($unit).'</small></figcaption>';
    if (!$available) return $out.'<p class="dn-notice">未取得のためグラフを表示できません。0'.e($unit).'という意味ではありません。</p></figure>';
    $max = max([1, $comparisonMax??1, ...array_values(array_filter($series, fn($n)=>$n!==null))]);
    $ceiling = $max <= 5 ? $max : (int)(ceil($max / (10 ** floor(log10($max)))) * (10 ** floor(log10($max))));
    $width = 720; $height = 180; $step = $width / max(1,count($series)); $i=0;
    $out .= '<div class="admin-chart-plot"><div class="admin-chart-scale" aria-hidden="true"><span>'.number_format($ceiling).'</span><span>'.($ceiling%2 ? '' : number_format($ceiling/2)).'</span><span>0</span></div>';
    $out .= '<svg viewBox="0 0 720 180" preserveAspectRatio="none" role="group" aria-label="'.e($title).'。各日の棒から当日の詳細を開けます。"><title>'.e($title).'</title>';
    foreach ([0,90,179] as $y) $out .= '<path d="M0 '.$y.'H720" class="admin-chart-grid"/>';
    foreach ($series as $day=>$count) {
        $x = $i++ * $step; $bar = min(56,max(1,$step-2)); $barX=$x+($step-$bar)/2;
        $label = $day.'：'.($count===null?'未取得':number_format($count).$unit);
        $out .= '<a href="'.admin_query($base,['from'=>$day,'to'=>$day,'page'=>1]).'" aria-label="'.e($label).'"><title>'.e($label).'</title><rect x="'.$x.'" y="0" width="'.$step.'" height="180" fill="transparent"/>';
        $h = $count===null ? $height : max(1,$count/$ceiling*($height-2));
        $out .= '<rect class="'.($count===null?'admin-chart-unknown':'admin-chart-bar').'" x="'.round($barX,2).'" y="'.round($height-$h,2).'" width="'.round($bar,2).'" height="'.round($h,2).'"/></a>';
    }
    $out .= '</svg>'.access_chart_dates($series).'</div><p class="admin-chart-help">棒を選ぶと当日の詳細を開きます。';
    if (count($series)<=10 && (count($series)>7 || $max>=1000)) $out.=' 収まらない場合はグラフを左右にスクロールできます。';
    if (in_array(null,$series,true)) $out .= ' 薄い灰色は未取得です。';
    return $out.'</p></figure>';
}
