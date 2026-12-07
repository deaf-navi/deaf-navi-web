"""Windows pull and offline restore of independently encrypted Deaf Navi generations."""
import argparse
from contextlib import contextmanager
import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import time

ROOT = Path(os.environ["LOCALAPPDATA"])/"DeafNavi"/"OffsiteVault"
BIN = ROOT/"bin"
NAME = re.compile(r"(snapshot-[0-9]{8}T[0-9]{6}Z)-([0-9a-f]{64})\.cms")
MAX = 2*1024**3+8*1024**2

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def digest(path):
    value=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024**2),b""):
            value.update(block)
    return value.hexdigest()

def atomic_note(path, note):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as out:
        temp=Path(out.name)
        try:
            out.write(json.dumps(note,sort_keys=True).encode())
            out.flush()
            os.fsync(out.fileno())
        except BaseException:
            out.close()
            temp.unlink(missing_ok=True)
            raise
    try:
        os.replace(temp,path)
    finally:
        temp.unlink(missing_ok=True)

def local_warning(message):
    import ctypes
    notice=ROOT/"last-notice.json"
    today=dt.date.today().isoformat()
    if notice.exists() and json.loads(notice.read_bytes()).get("day")==today:
        return
    session=ctypes.c_ulong()
    if ctypes.windll.kernel32.ProcessIdToSessionId(os.getpid(),ctypes.byref(session)):
        messenger=Path(os.environ["WINDIR"])/"System32/msg.exe"
        if messenger.is_file():
            try:
                subprocess.run([str(messenger),str(session.value),"/time:60",message],
                               timeout=10,check=False,creationflags=subprocess.CREATE_NO_WINDOW)
            except (OSError,subprocess.SubprocessError):
                pass
    atomic_note(notice,{"day":today})

@contextmanager
def pull_lock():
    import msvcrt
    with (ROOT/"pull.lock").open("a+b") as f:
        if not f.tell():
            f.write(b"0")
            f.flush()
        f.seek(0)
        msvcrt.locking(f.fileno(),msvcrt.LK_NBLCK,1)
        try:
            yield
        finally:
            f.seek(0)
            msvcrt.locking(f.fileno(),msvcrt.LK_UNLCK,1)

def ssh_args(config, command):
    return [str(Path(os.environ["WINDIR"])/"System32/OpenSSH/ssh.exe"),"-F","NUL","-T",
            "-o","BatchMode=yes","-o","IdentitiesOnly=yes","-o","StrictHostKeyChecking=yes",
            "-o","UserKnownHostsFile="+str(ROOT/"keys"/"known_hosts"),"-o","ConnectTimeout=15",
            "-o","ServerAliveInterval=15","-o","ServerAliveCountMax=3","-o","ForwardAgent=no",
            "-i",str(ROOT/"keys"/"transfer"),"deafnavi-offsite@"+config["host"],command]

def download(config,path,size,checksum):
    with tempfile.NamedTemporaryFile(dir=ROOT/"temp",delete=False) as out:
        temp=Path(out.name)
    try:
        with subprocess.Popen(ssh_args(config,"get "+path.name),stdin=subprocess.DEVNULL,stdout=subprocess.PIPE) as proc:
            try:
                remaining=size
                with temp.open("wb") as out:
                    while remaining:
                        block=proc.stdout.read(min(1024**2,remaining))
                        require(block,"Incomplete SSH transfer")
                        out.write(block)
                        remaining-=len(block)
                    require(not proc.stdout.read(1),"Unexpected SSH content")
                    out.flush()
                    os.fsync(out.fileno())
                require(proc.wait(timeout=30)==0,"SSH transfer failed")
            finally:
                if proc.poll() is None: proc.kill()
        require(digest(temp)==checksum,"SSH content digest mismatch")
        temp.rename(path)
    finally:
        temp.unlink(missing_ok=True)

def publish_cloud(local,cloud,checksum):
    dest=cloud/local.name
    if dest.exists():
        require(dest.stat().st_size==local.stat().st_size and digest(dest)==checksum,"Existing Drive copy differs")
        return
    temp_dir=ROOT/"temp" if (ROOT/"temp").stat().st_dev==cloud.stat().st_dev else cloud
    with tempfile.NamedTemporaryFile(dir=temp_dir,prefix=".encrypted-",suffix=".part",delete=False) as out:
        temp=Path(out.name)
    try:
        shutil.copyfile(local,temp)
        require(digest(temp)==checksum,"Drive staging copy differs")
        temp.rename(dest)
    finally:
        temp.unlink(missing_ok=True)

def pull_local(config):
    result=subprocess.run(ssh_args(config,"list"),input=b"",stdout=subprocess.PIPE,check=True,timeout=60)
    require(len(result.stdout)<32768,"Invalid index size")
    lines=result.stdout.decode("ascii").splitlines()
    require(0<len(lines)<=30,"No usable encrypted generations")
    generations={}
    for line in lines:
        name,raw_size=line.split()
        m=NAME.fullmatch(name)
        require(m and raw_size.isdecimal() and 0<int(raw_size)<=MAX,"Invalid generation")
        require(m[1] not in generations,"Conflicting generation")
        generations[m[1]]=(name,int(raw_size),m[2])
    receipts=ROOT/"receipts"
    stamps=[p.stem for p in receipts.glob("snapshot-*.json")]
    require(not stamps or max(generations)>=max(stamps),"Source generation has moved backwards")
    added=0
    for stamp,(name,size,checksum) in sorted(generations.items()):
        local=ROOT/"store"/name
        receipt=receipts/(stamp+".json")
        entry={"name":name,"bytes":size,"sha256":checksum}
        retired=[p for area in ("pruning","retired") if (p:=ROOT/area/receipt.name).exists()]
        if retired:
            require(len(retired)==1 and not receipt.exists() and json.loads(retired[0].read_bytes())==entry,"Conflicting retired generation")
            continue
        if receipt.exists():
            require(json.loads(receipt.read_bytes())==entry,"Previously accepted generation changed")
        if not local.exists():
            download(config,local,size,checksum)
            added+=1
        else:
            require(local.stat().st_size==size and digest(local)==checksum,"Stored generation differs")
        if not receipt.exists():
            atomic_note(receipt,entry)
    newest=max(generations)
    timestamp=dt.datetime.strptime(newest,"snapshot-%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc)
    age=(dt.datetime.now(dt.timezone.utc)-timestamp).total_seconds()
    require(-3600<age<48*3600,"Source generation exceeds freshness limit")
    return {"latest":generations[newest][0],"accepted":len(lines),"downloaded":added}

def place_in_drive(config):
    cloud=Path(config["drive_path"])
    require(cloud.is_dir() and [cloud.stat().st_dev,cloud.stat().st_ino]==config["drive_identity"],"Expected Drive folder is unavailable")
    copied=0
    for receipt in sorted((ROOT/"receipts").glob("snapshot-*.json")):
        entry=json.loads(receipt.read_bytes())
        match=NAME.fullmatch(entry["name"])
        require(match and match[1]==receipt.stem and match[2]==entry["sha256"],"Invalid local receipt")
        local=ROOT/"store"/entry["name"]
        dest=cloud/local.name
        if dest.exists():
            require(dest.stat().st_size==entry["bytes"] and digest(dest)==match[2],"Drive copy differs from the accepted generation")
            continue
        require(local.stat().st_size==entry["bytes"] and digest(local)==match[2],"Local ciphertext differs")
        publish_cloud(local,cloud,match[2])
        copied+=1
    return copied

def verify_pending():
    proofs=ROOT/"proofs"
    proofs.mkdir(exist_ok=True)
    for receipt in sorted((ROOT/"receipts").glob("snapshot-*.json")):
        entry=json.loads(receipt.read_bytes())
        match=NAME.fullmatch(entry["name"])
        require(match and match[1]==receipt.stem and match[2]==entry["sha256"],"Invalid verification receipt")
        proof=proofs/receipt.name
        if proof.exists() and json.loads(proof.read_bytes()).get("verified")==entry["sha256"]:
            continue
        restore(ROOT/"store"/entry["name"],False)
        atomic_note(proof,{"verified":entry["sha256"],"at":dt.datetime.now(dt.timezone.utc).isoformat()})

def pull():
    config=json.loads((ROOT/"config.json").read_text(encoding="utf-8-sig"))
    try:
        state=pull_local(config)
    finally:
        # A missing source does not block replication of already authenticated local files.
        verify_pending()
        copied=place_in_drive(config)
    state.update(at=dt.datetime.now(dt.timezone.utc).isoformat(),placed_in_drive_folder=copied)
    atomic_note(ROOT/"last-pull.json",state)
    print(json.dumps(state))

def restore(cipher,keep):
    m=NAME.fullmatch(cipher.name)
    require(m and cipher.is_file() and cipher.stat().st_size<=MAX,"Invalid ciphertext")
    notes=[p for area in ("receipts","pruning","retired") if (p:=ROOT/area/(m[1]+".json")).is_file()]
    require(len(notes)==1,"Missing or ambiguous recovery receipt")
    entry=json.loads(notes[0].read_bytes())
    require(entry=={"name":cipher.name,"bytes":cipher.stat().st_size,"sha256":m[2]} and digest(cipher)==m[2],
            "Ciphertext does not match the locally authenticated receipt")
    spec=importlib.util.spec_from_file_location("vault_verify",BIN/"admin-vault.py")
    vault=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(vault)
    with tempfile.TemporaryDirectory(dir=ROOT/"temp",prefix="restore-") as tmp:
        temp=Path(tmp)
        plain=temp/"data.zip"
        ps=Path(os.environ["ProgramFiles"])/"PowerShell/7/pwsh.exe"
        subprocess.run([str(ps),"-NoProfile","-NonInteractive","-File",str(BIN/"decrypt.ps1"),
                        "-Cipher",str(cipher),"-OutputZip",str(plain),"-Root",str(ROOT)],check=True,timeout=600)
        extracted=temp/"restored"
        extracted.mkdir()
        with plain.open("rb") as src:
            vault.restore_check(src,extracted)
        if keep:
            destination=ROOT/"restored"
            destination.mkdir(exist_ok=True)
            target=destination/(m[1]+"-"+str(time.time_ns()))
            extracted.rename(target)
            print("Restored into",target)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest="action",required=True)
    sub.add_parser("pull")
    check=sub.add_parser("restore")
    check.add_argument("cipher",type=Path)
    check.add_argument("--keep",action="store_true")
    args=parser.parse_args()
    if args.action=="pull":
        with pull_lock():
            try:
                pull()
                atomic_note(ROOT/"last-status.json",{"ok":True,"at":dt.datetime.now(dt.timezone.utc).isoformat()})
                if shutil.disk_usage(ROOT).free<2*1024**3:
                    local_warning("Deaf Navi バックアップ用PCの空き容量が2GB未満です。")
            except Exception as exc:
                atomic_note(ROOT/"last-status.json",{"ok":False,"at":dt.datetime.now(dt.timezone.utc).isoformat(),"error":type(exc).__name__})
                local_warning("Deaf Navi のバックアップ取得・同期準備を完了できませんでした。タスクの実行結果を確認してください。")
                raise
    else:
        restore(args.cipher.resolve(strict=True),args.keep)
