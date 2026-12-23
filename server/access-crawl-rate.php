<?php
declare(strict_types=1);

// Minute counters for a single daily connection/browser. Neither the referrer
// nor a navigation header proves that a person initiated a request.
function crawl_sustained(array $views, array $notices): bool {
    $total=array_sum($views);
    return $total>=300 && count(array_filter($views,static fn($v)=>$v>=20))>=8
        && array_sum($notices)*100<=$total;
}

// Return a union of active minutes, not the entire day. Sparse minutes before
// and after a run do not turn isolated requests into suspected crawls.
function crawl_sustained_minutes(array $views,array $notices): array {
    if (count($views)<8 || array_sum($views)<300) return [];
    $marked=[];
    foreach ($views as $end=>$n) {
        if ($n<10) continue;
        $window=$posts=[];
        for ($m=$end-9;$m<=$end;$m++) {
            $window[$m]=$views[$m]??0;
            $posts[$m]=$notices[$m]??0;
        }
        if (crawl_sustained($window,$posts)) {
            foreach ($window as $m=>$count) if ($count>=10) $marked[$m]=true;
        }
    }
    return $marked;
}
