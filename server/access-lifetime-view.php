<?php
declare(strict_types=1);

const ACCESS_LIFETIME_METRICS=['views'=>'一般ブラウザーのページ閲覧数','requests'=>'全リクエスト','4xx'=>'要求エラー（4xx）','5xx'=>'サーバーエラー（5xx）'];

function access_lifetime_snapshot(): ?array {
    $file=access_visitor_dir().'/lifetime.json';
    if (!is_file($file) || is_link($file) || filesize($file)>1048576) return null;
    $data=json_decode((string)@file_get_contents($file),true,16);
    if (!is_array($data) || ($data['version']??null)!==1 || !is_array($data['months']??null)
        || !is_string($data['as_of']??null) || strtotime($data['as_of'])===false
        || !is_int($data['invalid']??null) || $data['invalid']<0) return null;
    foreach (['first','last'] as $key) {
        if (!array_key_exists($key,$data) || ($data[$key]!==null && !is_int($data[$key]) && !is_float($data[$key]))) return null;
    }
    foreach ($data['months'] as $month=>$counts) {
        if (!preg_match('/^\d{4}-(0[1-9]|1[0-2])$/D',(string)$month) || !is_array($counts)) return null;
        foreach (ACCESS_LIFETIME_METRICS as $key=>$_) {
            if (!is_int($counts[$key]??null) || $counts[$key]<0) return null;
        }
    }
    return $data;
}

function access_lifetime_download(array $snapshot,array $total): never {
    require_user(true);
    header('Content-Type: text/csv; charset=UTF-8');
    header('Content-Disposition: attachment; filename="deafnavi-access-lifetime.csv"');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    $out=fopen('php://output','wb');
    fwrite($out,"\xEF\xBB\xBF");
    $rows=[
        ['集計日時（日本時間）',access_iso_time($snapshot['as_of'])],
        ['最初の記録',access_time($snapshot['first'])],['最後の記録',access_time($snapshot['last'])],
        ['形式不明の記録（集計外）',$snapshot['invalid']],
        ['記録月（日本時間）',...array_values(ACCESS_LIFETIME_METRICS)],
        ['全期間累計',...(!$snapshot['months'] && $snapshot['invalid'] ? array_fill(0,count($total),'UNKNOWN') : array_values($total))]
    ];
    foreach ($snapshot['months'] as $month=>$counts) {
        $rows[]=[$month,...array_map(fn($k)=>$counts[$k],array_keys($total))];
    }
    foreach ($rows as $row) fputcsv($out,array_map('access_csv_cell',$row),',','"','');
    fclose($out);
    exit;
}

function access_lifetime_view(): string {
    $snapshot=access_lifetime_snapshot();
    $out='<div class="access-analytics"><div class="aa-toolbar"><h2>全期間累計</h2><a class="aa-button" href="/admin/?view=access">期間を指定して分析</a></div>';
    if ($snapshot===null) return $out.'<p class="aa-notice" role="status">累計は未取得です。初回集計の完了後に表示されます。</p></div>';
    $total=array_fill_keys(array_keys(ACCESS_LIFETIME_METRICS),0);
    foreach ($snapshot['months'] as $counts) {
        foreach ($total as $key=>$_) $total[$key]+=$counts[$key];
    }
    if (input($_GET,'export',10)==='csv') access_lifetime_download($snapshot,$total);
    $out.='<p>圧縮保管分を含む、サイト全体の保存ログが対象です。月次集計日時は '.e(access_iso_time($snapshot['as_of'])).'（日本時間）です。</p>';
    if (strtotime($snapshot['as_of'])<time()-32*86400) $out.='<p class="aa-notice" role="status">最終集計から32日以上経過しています。</p>';
    if ($snapshot['invalid']) $out.='<p class="aa-notice" role="status">部分集計です。形式を確認できなかった '.number_format($snapshot['invalid']).' 件を除いた値です。</p>';
    if (!$snapshot['months'] && $snapshot['invalid']) return $out.'<p>有効な記録がなく、累計を取得できませんでした。</p></div>';
    $out.='<p>確認できた記録：'.e(access_time($snapshot['first'])).' ～ '.e(access_time($snapshot['last'])).'</p><dl class="aa-metrics aa-lifetime-metrics">';
    foreach (ACCESS_LIFETIME_METRICS as $key=>$label) $out.='<div><dt>'.e($label).'</dt><dd>'.access_number($total[$key]).'</dd></div>';
    $out.='</dl><p class="aa-note">ページ閲覧数には一般ブラウザーによる公開ページの閲覧を数えます。全リクエストには画像、API、bot、管理画面も含みます。</p>';
    $out.='<a class="aa-button" href="'.admin_query(['view'=>'access','period'=>'lifetime','export'=>'csv']).'">累計・月別CSVを保存</a>';
    $out.=access_section('記録月別の内訳','記録のある月を新しい順に表示します。詳細分析の保存期間内では、エラー件数からその月の個別履歴を開けます。');
    $out.=access_table('月別アクセス件数',['記録月（日本時間）',...array_values(ACCESS_LIFETIME_METRICS)]);
    $today=new DateTimeImmutable('today',new DateTimeZone('Asia/Tokyo'));
    $min=access_retention_start($today);
    foreach ($snapshot['months'] as $month=>$counts) {
        $start=new DateTimeImmutable($month.'-01',$today->getTimezone());
        $end=min($today,$start->modify('last day of this month'));
        $out.='<tr><th scope="row">'.e($month).'</th>';
        foreach (ACCESS_LIFETIME_METRICS as $key=>$label) {
            $value=number_format($counts[$key]);
            if ($counts[$key] && in_array($key,['4xx','5xx'],true) && $start>=$min && $start<=$end) {
                $href=admin_query(['view'=>'access','tab'=>'requests','mode'=>'requests','client'=>'all','status'=>$key,
                    'from'=>$start->format('Y-m-d'),'to'=>$end->format('Y-m-d'),'compare'=>'off']);
                $value='<a href="'.$href.'" aria-label="'.e($month.' '.$label.'の履歴').'">'.$value.'</a>';
            }
            $out.='<td class="aa-number">'.$value.'</td>';
        }
        $out.='</tr>';
    }
    return $out.access_table_end(!$snapshot['months'],5).'</section></div>';
}
