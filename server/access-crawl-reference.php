<?php
declare(strict_types=1);

const ACCESS_CRAWL_REFERENCE_RULE='fast-navigation-v1';
const ACCESS_CRAWL_REFERENCE_DAYS=14;
const ACCESS_CRAWL_REFERENCE_MAX_ROWS=5000;

// Input rows are already counted as PV. Merge qualifying windows rather than
// labeling the entire connection/day or counting overlap more than once.
function access_crawl_reference_count(array $rows): int {
    if (count($rows)<60) return 0;
    usort($rows,static fn($a,$b)=>$a[0]<=>$b[0]);
    $paths=[]; $left=0; $marked=0; $first=null; $last=null;
    foreach ($rows as $right=>[$ts,$path]) {
        $paths[$path]=($paths[$path]??0)+1;
        while ($ts-$rows[$left][0]>600) {
            $old=$rows[$left++][1];
            if (--$paths[$old]===0) unset($paths[$old]);
        }
        if ($right-$left+1<60 || count($paths)<12) continue;
        if ($last!==null && $left>$last+1) {
            $marked+=$last-$first+1;
            $first=null;
        }
        $first??=$left;
        $last=$right;
    }
    return $marked+($last===null?0:$last-$first+1);
}

final class AccessCrawlReference {
    private string $from;
    private string $to;
    private array $buckets=[];

    public function __construct(DateTimeImmutable $asOf) {
        $today=$asOf->setTimezone(new DateTimeZone('Asia/Tokyo'))->setTime(0,0);
        $this->from=$today->modify('-'.ACCESS_CRAWL_REFERENCE_DAYS.' days')->format('Y-m-d');
        $this->to=$today->modify('-1 day')->format('Y-m-d');
    }

    public function addView(string $day, array $row, string $line): void {
        if ($day<$this->from || $day>$this->to) return;
        $this->buckets[$day]??=['rows'=>0,'groups'=>[],'incomplete'=>false];
        $bucket=&$this->buckets[$day];
        if ($bucket['incomplete']) return;
        $raw=json_decode($line,true,32);
        // 'unknown' is a recorded sanitized value in the v3 log. Missing
        // fields in an older or incomplete log do not prove their absence.
        foreach (['referrer_host','fetch_dest','fetch_mode','fetch_user','purpose'] as $key) {
            if (!is_string($raw[$key]??null)) {
                $bucket=['incomplete'=>true];
                return;
            }
        }
        if (access_referrer($row['referrer_host'])['channel']!=='unattributed'
            || $raw['fetch_dest']!=='unknown' || $raw['fetch_mode']!=='unknown'
            || $raw['fetch_user']!=='absent' || $raw['purpose']!=='none') return;
        if (++$bucket['rows']>ACCESS_CRAWL_REFERENCE_MAX_ROWS || !$row['ip']
            || !$row['user_agent'] || strlen($row['user_agent'])>=512) {
            $bucket=['incomplete'=>true];
            return;
        }
        $identity=access_quality_identity($row['ip'],$row['user_agent'],$row['ts']);
        if ($identity===null) {
            $bucket=['incomplete'=>true];
            return;
        }
        // Reuse the daily HMAC in memory only; don't serialize group keys,
        // paths, raw headers, query parameters or IP addresses.
        $bucket['groups'][$identity[1]][]=[$row['ts'],preg_replace('#/index\.html$#D','/',$row['path'])];
    }

    public function result(?float $first, ?float $last, int $invalid): array {
        $result=['rule'=>ACCESS_CRAWL_REFERENCE_RULE,'days'=>[]];
        if ($invalid || $first===null || $last===null || !$this->buckets) return $result;
        try {
            $db=access_visitor_db();
            $started=$db->query("SELECT value FROM metadata WHERE key='started_at'")->fetchColumn();
            $started=is_string($started)?strtotime($started):false;
            if ($started===false) return $result;
            $any=$db->prepare('SELECT 1 FROM visits WHERE day=? LIMIT 1');
            $visit=$db->prepare('SELECT 1 FROM visits WHERE day=? AND visitor=? LIMIT 1');
            foreach ($this->buckets as $day=>$bucket) {
                $midnight=strtotime($day.'T00:00:00+09:00');
                if ($bucket['incomplete'] || $first>$midnight || $last<$midnight+86400 || $started>$midnight) continue;
                // An unavailable or silent tracker is not proof that no
                // candidate visited. A 204 alone can mean an ignored beacon.
                $any->execute([$day]);
                $measured=(bool)$any->fetchColumn();
                $any->closeCursor();
                if (!$measured) continue;
                $count=0;
                foreach ($bucket['groups'] as $visitor=>$rows) {
                    $n=access_crawl_reference_count($rows);
                    if (!$n) continue;
                    $visit->execute([$day,$visitor]);
                    if (!$visit->fetchColumn()) $count+=$n;
                    $visit->closeCursor();
                }
                $result['days'][$day]=$count;
            }
        } catch (Throwable) {
            // Reference-data failures must not replace existing PV/UU or
            // survive as an apparently measured zero.
            $result['days']=[];
        }
        krsort($result['days']);
        return $result;
    }
}
