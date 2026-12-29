"""Bound one subprocess at a time. Never log a worker's output."""
import json
import signal
import subprocess
import tempfile
import time
from urllib.parse import urlsplit
from pathlib import Path

ROOT = Path('/var/lib/deafnavi-world')
UNIT = 'deafnavi-world-task.service'
GROUP = Path('/sys/fs/cgroup/system.slice') / UNIT
SERVICES = ['caddy', 'php8.1-fpm', 'pm2-root', 'postgresql@16-main']
# Local file, no shell fragments, arguments or credentials.
def endpoints():
    urls=json.loads(Path('/opt/deafnavi-world/probes.json').read_bytes())
    if not isinstance(urls,list) or len(urls)!=3:
        raise Pause('probe')
    return urls


class Pause(Exception):
    pass


def sample():
    info = dict(line.split()[:2] for line in Path('/proc/meminfo').read_text().splitlines())
    vm = dict(line.split() for line in Path('/proc/vmstat').read_text().splitlines())
    point = dict(mem=int(info['MemAvailable:'])//1024, swapin=int(vm['pswpin']), oom=int(vm['oom_kill']))
    for name in ('cpu', 'memory', 'io'):
        lines = Path('/proc/pressure', name).read_text().splitlines()
        point[name] = float(lines[int(name != 'cpu')].split()[1].split('=')[1])
    point['pids'] = subprocess.check_output(['systemctl', 'show', '-p', 'MainPID', '--value', *SERVICES],
                                           timeout=5, text=True).split()
    if len(point['pids']) != len(SERVICES) or '0' in point['pids']:
        raise Pause('service')
    times = []
    for url in endpoints():
        parsed=urlsplit(url)
        host=parsed.hostname
        if not host or parsed.username or parsed.password or parsed.query or not (host=='127.0.0.1' or (parsed.scheme=='https' and parsed.port in (None,443))):
            raise Pause('probe')
        p = subprocess.run(['curl','--silent','--noproxy','*','--max-time','2','-A','Codex-DeafNavi-Verification',
            '--resolve',host+':443:127.0.0.1','--max-redirs','0',
            '-I','-o','/dev/null','-w','%{http_code} %{time_total}',url], capture_output=True, timeout=4, text=True)
        status, duration = p.stdout.split()
        if p.returncode or status != '200':
            raise Pause('http')
        times.append(round(float(duration)*1000, 2))
    point['ms'] = max(times)
    return point


def monitor(x, base, prev, strikes, starting=False):
    if x['pids'] != base['pids'] or x['oom'] > base['oom'] or x['mem'] < 1200:
        raise Pause('service-memory')
    busy = (x['mem'] < (3600 if starting else 1600) or x['memory'] > 5 or x['io'] > 35
            or x['cpu'] > 65 or x['ms'] > 300 or x['swapin'] - prev['swapin'] > 256)
    strikes = (strikes+1) if busy else 0
    if strikes >= 3 or (starting and busy):
        raise Pause('pressure')
    return strikes


def check():
    if (ROOT/'PAUSE').exists():
        raise Pause('manual')
    try:
        return sample()
    except Pause:
        raise
    except Exception:
        raise Pause('monitor') from None


def run(mode, payload):
    base = prev = check()
    monitor(base, base, base, 0, True)
    time.sleep(2)
    prev = check()
    monitor(prev, base, base, 0, True)
    net = mode in ('collect','pages')
    props = ['DynamicUser=yes','WorkingDirectory=/opt/deafnavi-world/app/ops/world','PrivateTmp=yes',
             'PrivateDevices=yes','ProtectHome=yes','ProtectSystem=strict','ProtectProc=invisible',
             'InaccessiblePaths=-/srv -/var/lib/deafnavi-world -/etc/deafnavi' + ('' if net else ' -/run'),
             'NoNewPrivileges=yes','CapabilityBoundingSet=','UMask=0077','LimitCORE=0',
             'Nice=19','CPUWeight=1','CPUQuota=80%','IOSchedulingClass=idle','IOWeight=1',
             'IOReadBandwidthMax=/dev/vda 48M','OOMScoreAdjust=900','MemorySwapMax=0',
             'TasksMax=50','RuntimeMaxSec=720','TimeoutStopSec=8',
             'MemoryMax=2380M' if not net else 'MemoryMax=600M']
    if not net:
        props += ['PrivateNetwork=yes','RestrictAddressFamilies=AF_UNIX','MemoryHigh=2140M']
    cmd = ['systemd-run','--unit='+UNIT,'--quiet','--collect','--wait','--pipe','--service-type=exec',
           '--setenv=HOME=/tmp','--setenv=OMP_NUM_THREADS=1','--setenv=OPENBLAS_NUM_THREADS=1',
           '--setenv=TOKENIZERS_PARALLELISM=false']
    for prop in props:
        cmd.extend(['-p', prop])
    cmd += ['/usr/bin/node',mode+'.mjs'] if net else ['/usr/bin/python3','-I','-B','offline.py',mode]
    strikes = 0
    peak = {'mem':prev['mem'], 'pressure':0, 'ms':0, 'ram':0}
    start = time.monotonic()
    with tempfile.TemporaryFile() as source, tempfile.TemporaryFile() as result:
        source.write(json.dumps(payload, ensure_ascii=False).encode())
        source.seek(0)
        child = subprocess.Popen(cmd,stdin=source,stdout=result,stderr=subprocess.DEVNULL)
        try:
            while True:
                try:
                    child.wait(timeout=5)
                    break
                except subprocess.TimeoutExpired:
                    pass
                x = check()
                strikes = monitor(x, base, prev, strikes)
                prev = x
                peak['mem'] = min(peak['mem'], x['mem'])
                peak['pressure'] = max(peak['pressure'], x['io'])
                peak['ms'] = max(peak['ms'], x['ms'])
                try:
                    peak['ram'] = max(peak['ram'], int((GROUP/'memory.current').read_text())//1048576)
                    events = dict(line.split() for line in (GROUP/'memory.events').read_text().splitlines())
                    if int(events['oom']) or int((GROUP/'memory.swap.current').read_text()):
                        raise Pause('task-memory')
                except FileNotFoundError:
                    if time.monotonic()-start > 10 and child.poll() is None and not GROUP.exists():
                        child.wait(timeout=3)
                if time.monotonic()-start > 740:
                    raise Pause('deadline')
            if child.returncode:
                raise Pause('failed-'+mode)
            monitor(check(), base, prev, strikes)
            result.seek(0)
            out = result.read(24*1024*1024)
            if not out or result.read(1):
                raise Pause('output')
            return [json.loads(l) for l in out.splitlines()] if mode == 'translate' else json.loads(out)
        finally:
            if child.poll() is None:
                subprocess.run(['systemctl','stop',UNIT],capture_output=True,timeout=20,check=True)
                child.wait(timeout=10)
            print(mode, int(time.monotonic()-start), peak, flush=True)


def interrupted(*_):
    raise Pause('signal')


signal.signal(signal.SIGTERM, interrupted)
