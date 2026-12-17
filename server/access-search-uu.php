<?php
declare(strict_types=1);

const ACCESS_SEARCH_UU_RULE='same-day-search-landing-v1';
// Exact search front ends, not all Google/Bing/Yahoo subdomains. The log
// retains only the host: it does not retain search terms or referral paths.
const ACCESS_SEARCH_UU_HOSTS=[
    'google.com'=>true,'www.google.com'=>true,'google.co.jp'=>true,'www.google.co.jp'=>true,
    'bing.com'=>true,'www.bing.com'=>true,'search.yahoo.co.jp'=>true,'search.yahoo.com'=>true,
    'duckduckgo.com'=>true,'www.duckduckgo.com'=>true,'ecosia.org'=>true,'www.ecosia.org'=>true,
    'search.brave.com'=>true,'baidu.com'=>true,'www.baidu.com'=>true,
];

final class AccessSearchUU {
    private array $days=[];
    private int $candidates=0;

    public function __construct(private int $start, private int $end) {}

    public function observe(float $ts): ?string {
        if ($ts<$this->start || $ts>=$this->end) return null;
        $day=gmdate('Y-m-d',(int)$ts+9*3600);
        $this->days[$day]??=['source'=>0,'pairs'=>[],'unavailable'=>false];
        return $day;
    }

    // Call only after the existing PV and any selected content/URL filters
    // have accepted the page. Do not extend the eligibility rules.
    public function view(?string $day,array $row,string $line): void {
        if ($day===null) return;
        $d=&$this->days[$day];
        if ($d['unavailable']) return;
        if ($row['referrer_host']===null) {
            $d=['unavailable'=>true];
            return;
        }
        if (!isset(ACCESS_SEARCH_UU_HOSTS[$row['referrer_host']])) return;
        if (++$d['source']>2000) {
            $d=['unavailable'=>true];
            return;
        }
        $raw=json_decode($line,true,32);
        if (($raw['fetch_dest']??null)!=='document' || ($raw['fetch_mode']??null)!=='navigate'
            || ($raw['fetch_site']??null)!=='cross-site'
            || !$row['ip'] || !$row['user_agent'] || strlen($row['user_agent'])>=512) return;
        if (++$this->candidates>20000) {
            $d=['unavailable'=>true];
            return;
        }
        $identity=access_quality_identity($row['ip'],$row['user_agent'],$row['ts']);
        if ($identity===null) return;
        // Match the existing beacon's path normalization and daily key. A
        // matching record proves only that the page was displayed by that
        // daily identity, not the exact sequence or first acquisition.
        $p=preg_replace('#/index\.html$#D','/',$row['path']);
        $d['pairs'][$identity[1]][$p]=($d['pairs'][$identity[1]][$p]??0)+1;
    }

    public function result(?float $first,?float $last,bool $available,?float $deadline=null): array {
        $result=['rule'=>ACCESS_SEARCH_UU_RULE,'days'=>[]];
        if (!$available || $first===null || $last===null || !$this->days || ($deadline!==null && microtime(true)>=$deadline)) return $result;
        try {
            $db=access_visitor_db();
            // The web path may keep using the last completed daily counts
            // when the existing report budget or a concurrent writer wins.
            if ($deadline!==null) $db->exec('PRAGMA busy_timeout=100');
            $started=$db->query("SELECT value FROM metadata WHERE key='started_at'")->fetchColumn();
            $since=is_string($started)?strtotime($started):false;
            if ($since===false) return $result;
            $any=$db->prepare('SELECT 1 FROM visits WHERE day=? LIMIT 1');
            $visit=$db->prepare('SELECT 1 FROM visits WHERE day=? AND visitor=? AND path=? LIMIT 1');
            foreach ($this->days as $day=>$d) {
                if ($deadline!==null && microtime(true)>=$deadline) return ['rule'=>ACCESS_SEARCH_UU_RULE,'days'=>[]];
                $midnight=strtotime($day.'T00:00:00+09:00');
                if ($d['unavailable'] || $since>$midnight || $first>$midnight || $last<$midnight+86400) continue;
                $any->execute([$day]);
                $measured=(bool)$any->fetchColumn();
                $any->closeCursor();
                if (!$measured) continue;
                $matched=0; $unique=0;
                foreach ($d['pairs'] as $visitor=>$pages) {
                    $seen=false;
                    foreach ($pages as $path=>$n) {
                        if ($deadline!==null && microtime(true)>=$deadline) return ['rule'=>ACCESS_SEARCH_UU_RULE,'days'=>[]];
                        $visit->execute([$day,$visitor,$path]);
                        if ($visit->fetchColumn()) {
                            $seen=true;
                            $matched+=$n;
                        }
                        $visit->closeCursor();
                    }
                    if ($seen) $unique++;
                }
                // Only daily integers leave this process. No inter-day join,
                // raw headers, IP, alias, URL, or daily key is serialized.
                $result['days'][$day]=['uu'=>$unique,'source_pv'=>$d['source'],'matched_pv'=>$matched];
            }
        } catch (Throwable) {
            $result['days']=[];
        }
        krsort($result['days']);
        return $result;
    }
}

function access_search_uu_day(array $days,string $day): ?array {
    $v=$days[$day]??null;
    return is_array($v) && is_int($v['uu']??null) && is_int($v['source_pv']??null)
        && is_int($v['matched_pv']??null) && $v['uu']>=0 && $v['matched_pv']>=$v['uu']
        && $v['source_pv']>=$v['matched_pv'] && (($v['uu']===0)===($v['matched_pv']===0)) ? $v : null;
}

// Stored results are valid only for the same unfiltered scope. The detail
// reader takes precedence when it can finish, with no session identity state.
function access_search_uu_days(mixed $live,mixed $saved=null): array {
    $live=is_array($live)?$live:[];
    $saved=is_array($saved)?$saved:[];
    $within=$live['rule']??null;
    $days=$within===ACCESS_SEARCH_UU_RULE&&is_array($live['days']??null)?$live['days']:[];
    if (($saved['rule']??null)===ACCESS_SEARCH_UU_RULE&&is_array($saved['days']??null)) $days+=$saved['days'];
    return $days;
}
