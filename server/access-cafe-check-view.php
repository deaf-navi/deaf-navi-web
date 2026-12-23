<?php
declare(strict_types=1);
require_once __DIR__.'/cafe-check-metrics.php';

function access_cafe_check_row(string $label,?array $values): string {
    $out='<tr><th scope="row">'.e($label).'</th>';
    foreach (['shown','pressed','confirmed'] as $key) {
        $out.='<td class="aa-number">'.($values===null?'未計測':number_format($values[$key]).'回').'</td>';
    }
    return $out.'</tr>';
}

function access_cafe_check_view(?string $from,?string $to,DateTimeImmutable $now,string $content='all'): string {
    $scopes=['all'=>'国内・海外の一覧合計','cafe'=>'国内一覧','cafe_overseas'=>'海外一覧'];
    if (!isset($scopes[$content])) return '';
    $today=$now->setTimezone(new DateTimeZone('Asia/Tokyo'))->format('Y-m-d');
    $out=access_section('手話カフェの閲覧確認',$scopes[$content].'。確認画面を返した回数と、「閲覧を続ける」の有効な送信を数えます。');
    try {
        $data=cafe_metrics_read();
    } catch (Throwable) {
        return $out.'<p class="aa-notice">閲覧確認の集計を読み取れません。</p></section>';
    }
    if (!$data) return $out.'<p class="aa-note">未計測。対象の一覧が開かれると計測を開始します。</p></section>';
    $start=gmdate('Y-m-d',$data['start']+32400);
    $begin=max($start,$from??$start);
    $end=min($today,$to??$today);
    $zero=['shown'=>0,'pressed'=>0,'confirmed'=>0];
    $current=$start<=$today?$zero:null;
    $period=$begin<=$end?$zero:null;
    $detail=[];
    foreach ($data['days'] as $day=>$areas) {
        $within=$begin<=$day && $day<=$end;
        if (!$within && $day!==$today) continue;
        foreach ($areas as $area=>$row) {
            if ($content!=='all' && $content!==$area) continue;
            foreach ($zero as $key=>$_) {
                if ($day===$today && $current!==null) $current[$key]+=$row[$key];
                if ($within) $period[$key]+=$row[$key];
            }
            $detail[$day][$area]=$row;
        }
    }
    $columns=['画面表示','ボタン押下','確認完了'];
    $out.=access_table('手話カフェの閲覧確認',['期間',...$columns]);
    $out.=access_cafe_check_row('今日（途中）',$current);
    if ($from!==$today || $to!==$today) {
        $label=$from===null?'計測開始から':($from<$start && $period!==null?'期間内の計測分':'選択期間');
        $out.=access_cafe_check_row($label,$period);
    }
    $out.=access_table_end(false,4);
    $out.='<p class="aa-note">計測開始 '.e(gmdate('Y/m/d H:i',$data['start']+32400)).'（日本時間）。開始前は未計測です。'
        .'待ち時間中に押すと、押下と再表示を各1回数えます。</p>';
    if ($detail) {
        krsort($detail);
        $out.='<details><summary>日別・一覧別の内訳を見る</summary>'
            .access_table('閲覧確認があった日と一覧',['日付・一覧',...$columns]);
        foreach ($detail as $day=>$areas) {
            foreach ($areas as $area=>$row) {
                $out.=access_cafe_check_row($day.' '.($area==='cafe'?'国内':'海外'),$row);
            }
        }
        $out.=access_table_end(false,4).'</details>';
    }
    return $out.'</section>';
}
