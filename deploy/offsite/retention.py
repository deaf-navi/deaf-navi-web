"""Daily/monthly offsite retention. Cloud inventory and download come from the owner's Drive connector."""
import argparse
import datetime as dt
import getpass
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile
import urllib.request
from urllib.parse import urlsplit

# -I omits the script directory. Import only the sibling from the installed private toolkit.
import importlib.util
spec=importlib.util.spec_from_file_location("offsite_client",Path(__file__).with_name("client.py"))
client=importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)
require=client.require
JST=dt.timezone(dt.timedelta(hours=9))
RECENT_GENERATIONS=10

def instant(stamp):
    return dt.datetime.strptime(stamp,"snapshot-%Y%m%dT%H%M%SZ").replace(tzinfo=dt.timezone.utc)

def retained_stamps(stamps):
    if not stamps:
        return set()
    days={s:instant(s).astimezone(JST).date() for s in stamps}
    anchor=max(days.values())
    month=anchor.year*12+anchor.month-1
    monthly={}
    # The fixed-width UTC stamps sort in creation order, including same-day backups.
    keep=set(sorted(days)[-RECENT_GENERATIONS:])
    for stamp,day in days.items():
        key=day.year*12+day.month-1
        if month-12<=key<month:
            monthly[key]=max(stamp,monthly.get(key,""))
    return keep|set(monthly.values())

def plain_file(path):
    info=path.lstat()
    require(stat.S_ISREG(info.st_mode) and not (getattr(info,"st_file_attributes",0)&0x400),"Expected a regular private backup file")

def read_receipts(directory):
    entries={}
    for p in directory.glob("snapshot-*.json"):
        plain_file(p)
        entry=json.loads(p.read_bytes())
        m=client.NAME.fullmatch(entry["name"])
        require(m and m[1]==p.stem and m[2]==entry["sha256"] and type(entry["bytes"]) is int and 0<entry["bytes"]<=client.MAX,"Invalid backup receipt")
        instant(p.stem)
        entries[p.stem]=entry
    return entries

def config_and_cloud():
    for p in [client.ROOT]+[client.ROOT/name for name in ("store","receipts","temp","proofs","pruning","retired")]:
        if os.path.lexists(p):
            s=p.lstat()
            require(stat.S_ISDIR(s.st_mode) and not getattr(s,"st_file_attributes",0)&0x400,"Unexpected private directory link")
    config=json.loads((client.ROOT/"config.json").read_text(encoding="utf-8-sig"))
    cloud=Path(config["drive_path"])
    s=cloud.stat()
    require(cloud.is_dir() and [s.st_dev,s.st_ino]==config["drive_identity"],"Bound Drive folder is unavailable")
    return config,cloud

def state():
    active=read_receipts(client.ROOT/"receipts")
    pending=read_receipts(client.ROOT/"pruning")
    require(active and active.keys().isdisjoint(pending),"Missing or ambiguous receipt set")
    anchor=client.ROOT/"retention-anchor.json"
    if anchor.is_file():
        require(max(active)>=json.loads(anchor.read_bytes())["highest"],"Retention anchor moved backwards")
    keep=retained_stamps(active.keys()|pending.keys())
    require(not keep.intersection(pending),"A pending generation would be a retention representative")
    return active,pending,keep

def request():
    config,_=config_and_cloud()
    active,pending,keep=state()
    latest=active[max(active)]
    last=client.ROOT/"retention-status.json"
    verified=json.loads(last.read_bytes()).get("verified_latest") if last.is_file() else None
    return {"folder":config["drive_folder_id"],"latest":latest,"keep":len(keep),"eligible":len(active)-len(keep),
            "pending":len(pending),"needs_check":verified!=latest["name"] or len(keep)!=len(active) or bool(pending)}

def check_copy(path,entry):
    plain_file(path)
    require(path.stat().st_size==entry["bytes"] and client.digest(path)==entry["sha256"],"Backup copy does not match its receipt")

def verified_inventory(data,config,active,pending,keep):
    require(data["folder"]==config["drive_folder_id"] and data["owner_only"] is True,"Wrong or nonprivate Drive folder")
    entries=active|pending
    remote={}
    ids=set()
    for f in data["files"]:
        name=f["name"]
        match=client.NAME.fullmatch(name)
        if not match:
            continue
        stamp=match[1]
        require(stamp in entries and name==entries[stamp]["name"] and int(f["size"])==entries[stamp]["bytes"],"Unexpected cloud generation")
        require(stamp not in remote and isinstance(f["id"],str) and f["id"] and f["id"] not in ids,"Ambiguous cloud inventory")
        remote[stamp]=f["id"]
        ids.add(f["id"])
    require(active.keys()<=remote.keys(),"Cloud inventory is incomplete")
    newest=max(active)
    latest=active[newest]
    require(data["latest_id"]==remote[newest] and data["latest_sha256"]==latest["sha256"],"Latest cloud metadata differs")
    return remote

def signed_download(ref,destination,entry):
    def allowed(url):
        parsed=urlsplit(url)
        return parsed.scheme=="https" and (parsed.hostname or "").endswith(".oaiusercontent.com") and parsed.port in (None,443) and not parsed.username and not parsed.password
    class SameProvider(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            require(allowed(newurl),"Unexpected cloud download redirect")
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    require(allowed(ref),"Expected a fresh authenticated Drive connector download")
    try:
        with urllib.request.build_opener(SameProvider()).open(ref,timeout=90) as origin,destination.open("xb") as out:
            remaining=entry["bytes"]
            while remaining:
                chunk=origin.read(min(remaining,1024**2))
                require(chunk,"Incomplete cloud download")
                out.write(chunk)
                remaining-=len(chunk)
            require(not origin.read(1),"Unexpected cloud download length")
    except Exception as exc:
        raise RuntimeError("Cloud download failed: "+type(exc).__name__) from None
    check_copy(destination,entry)

def verify_latest(active,cloud,ref):
    stamp=max(active)
    latest=active[stamp]
    age=(dt.datetime.now(dt.timezone.utc)-instant(stamp)).total_seconds()
    require(0<=age<48*3600,"No fresh generation; cleanup paused")
    last=json.loads((client.ROOT/"last-pull.json").read_bytes())
    status=json.loads((client.ROOT/"last-status.json").read_bytes())
    require(last["latest"]==latest["name"] and status["ok"] is True,"Latest transfer has not completed")
    local=client.ROOT/"store"/latest["name"]
    check_copy(local,latest)
    check_copy(cloud/latest["name"],latest)
    client.restore(local,False)
    with tempfile.TemporaryDirectory(dir=client.ROOT/"temp",prefix="retention-check-") as tmp:
        fresh=Path(tmp)/latest["name"]
        signed_download(ref,fresh,latest)
        client.restore(fresh,False)

def apply(data,ref):
    config,cloud=config_and_cloud()
    active,pending,keep=state()
    remote=verified_inventory(data,config,active,pending,keep)
    for stamp,entry in active.items():
        check_copy(client.ROOT/"store"/entry["name"],entry)
        check_copy(cloud/entry["name"],entry)
        proof=json.loads((client.ROOT/"proofs"/(stamp+".json")).read_bytes())
        require(proof["verified"]==entry["sha256"],"Missing successful local restore proof")
    verify_latest(active,cloud,ref)
    require(config_and_cloud()==(config,cloud),"Drive binding changed during restoration")
    require(state()==(active,pending,keep),"Receipt set changed during restoration")
    client.atomic_note(client.ROOT/"retention-anchor.json",{"highest":max(active)})
    # Remove the mirror copy first. The independent PC copy stays until a subsequent
    # authoritative Drive listing confirms the item is no longer in the folder.
    queue=client.ROOT/"pruning"
    archive=client.ROOT/"retired"
    queue.mkdir(exist_ok=True)
    archive.mkdir(exist_ok=True)
    removed_pc=0
    requested_cloud=0
    for stamp in sorted(active.keys()-keep):
        entry=active[stamp]
        note=stamp+".json"
        require(not (queue/note).exists() and not (archive/note).exists(),"Unexpected retirement record")
        (client.ROOT/"receipts"/note).rename(queue/note)
        pending[stamp]=entry
    for stamp,entry in sorted(pending.items()):
        mirror=cloud/entry["name"]
        local=client.ROOT/"store"/entry["name"]
        if stamp in remote:
            check_copy(local,entry)
            if os.path.lexists(mirror):
                check_copy(mirror,entry)
                mirror.unlink()
                requested_cloud+=1
            continue
        if os.path.lexists(mirror):
            continue
        if os.path.lexists(local):
            check_copy(local,entry)
            local.unlink()
            removed_pc+=1
        (queue/(stamp+".json")).rename(archive/(stamp+".json"))
    result={"at":dt.datetime.now(dt.timezone.utc).isoformat(),"verified_latest":active[max(active)]["name"],
            "retained":len(keep),"drive_removal_requested":requested_cloud,"pc_removed":removed_pc,
            "pending_drive_confirmation":len(read_receipts(queue))}
    client.atomic_note(client.ROOT/"retention-status.json",result)
    return result

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("operation",choices=("status","apply"))
    parser.add_argument("--inventory",type=Path)
    args=parser.parse_args()
    with client.pull_lock():
        if args.operation=="status":
            result=request()
        else:
            require(args.inventory and args.inventory.stat().st_size<=8*1024**2,"Expected bounded Drive metadata")
            inventory=json.loads(args.inventory.read_text(encoding="utf-8-sig"))
            result=apply(inventory,getpass.getpass("Authenticated Drive download reference: "))
    print(json.dumps(result))

if __name__=="__main__":
    main()
