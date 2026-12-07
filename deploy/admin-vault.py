#!/usr/bin/python3
"""Keep independently owned, verified Deaf Navi content snapshots. No application imports."""
import argparse
from contextlib import closing
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sqlite3
import stat
import subprocess
import sys
import tempfile
import zipfile

SHARED = Path("/srv/deafnavi/shared")
VAULT = Path("/var/backups/deafnavi-admin-vault")
DATABASES = {"directory": ("directory.sqlite", ("users", "audit", "records", "submissions")),
             "stories": ("stories.sqlite", ("stories", "history", "media"))}
MAX_FILE = 512 * 1024 * 1024
MAX_TOTAL = 2 * 1024**3
GENERATION = re.compile(r"snapshot-[0-9]{8}T[0-9]{6}Z\.zip")
MEDIA = re.compile(r"[0-9a-f]{32}")

def check(ok, label):
    if not ok:
        raise ValueError(label)

def file_hash(path):
    with path.open("rb") as source:
        digest = hashlib.sha256()
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
        return digest.hexdigest()

def database_info(path, tables):
    with closing(sqlite3.connect(path.as_uri()+"?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        check(db.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "database integrity")
        check(db.execute("PRAGMA foreign_key_check").fetchone() is None, "database references")
        counts = {t: db.execute("SELECT count(*) FROM "+t).fetchone()[0] for t in tables}
        if "users" in tables and db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='admin_passkeys'").fetchone():
            counts["admin_passkeys"] = db.execute("SELECT count(*) FROM admin_passkeys").fetchone()[0]
        return counts

def media_names(db_path):
    with closing(sqlite3.connect(db_path.as_uri()+"?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        ids = [r[0] for r in db.execute("SELECT id FROM media ORDER BY id")]
    check(all(isinstance(s,str) and MEDIA.fullmatch(s) for s in ids), "media identifiers")
    return ["media/"+s+".webp" for s in ids]

def copy_bounded(source, target, expected):
    check(0 <= expected <= MAX_FILE, "file size limit")
    digest = hashlib.sha256()
    remaining = expected
    while remaining:
        block = source.read(min(1024*1024, remaining))
        check(block, "incomplete source")
        target.write(block)
        digest.update(block)
        remaining -= len(block)
    check(not source.read(1), "size changed")
    return digest.hexdigest()

def produce(shared, scratch, stream):
    with zipfile.ZipFile(stream,"w",zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        manifest = {"version":1,"hashes":{},"counts":{}}
        for area,(name,tables) in DATABASES.items():
            original = shared/area/name
            check(original.is_file() and not original.is_symlink(),"missing database")
            snapshot = scratch/name
            with closing(sqlite3.connect(original.as_uri()+"?mode=ro",uri=True)) as src, closing(sqlite3.connect(snapshot)) as dest:
                src.backup(dest,pages=256,sleep=.1)
            manifest["counts"][name] = database_info(snapshot,tables)
            check(snapshot.stat().st_size <= MAX_FILE,"database too large")
            manifest["hashes"][name] = file_hash(snapshot)
            z.write(snapshot,name)
        for member in media_names(scratch/"stories.sqlite"):
            original = shared/"stories"/member
            check(original.is_file() and not original.is_symlink(),"missing registered media")
            with os.fdopen(os.open(original, os.O_RDONLY|os.O_NOFOLLOW),"rb") as src, z.open(member,"w") as dest:
                manifest["hashes"][member] = copy_bounded(src,dest,os.fstat(src.fileno()).st_size)
        z.writestr("manifest.json",json.dumps(manifest,sort_keys=True))

def quarantine_restored_accounts(directory):
    # Applies only to the freshly extracted copy, after its original contents were verified.
    path=(directory/"directory.sqlite").resolve(strict=True)
    check(path.is_relative_to(directory.resolve()) and not path.is_relative_to(SHARED.resolve()),"isolated restore required")
    with closing(sqlite3.connect(path.as_uri()+"?mode=rw",uri=True)) as db, db:
        db.execute("PRAGMA trusted_schema=OFF")
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE")
        db.execute("UPDATE users SET active=0, version=version+1")
        for table in ("admin_login_sessions","admin_passkeys"):
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(table,)).fetchone():
                db.execute("DELETE FROM "+table)
                check(db.execute("SELECT count(*) FROM "+table).fetchone()==(0,),"restored credentials remain")
        check(db.execute("SELECT count(*) FROM users WHERE active<>0").fetchone()==(0,),"restored account active")
        check(db.execute("PRAGMA foreign_key_check").fetchone() is None,"quarantine references")

def restore_check(stream, scratch):
    with zipfile.ZipFile(stream) as z:
        items = z.infolist()
        check(len(items)<=100000 and sum(i.file_size for i in items)<=MAX_TOTAL,"archive limits")
        names = {i.filename for i in items}
        check(len(names)==len(items) and z.getinfo("manifest.json").file_size<=8*1024**2,"manifest limits")
        buffer=io.BytesIO()
        with z.open("manifest.json") as source:
            copy_bounded(source,buffer,z.getinfo("manifest.json").file_size)
        manifest = json.loads(buffer.getvalue())
        check(manifest["version"]==1 and set(manifest["hashes"])==names-{"manifest.json"},"manifest membership")
        (scratch/"media").mkdir()
        for name,expected in manifest["hashes"].items():
            check(name in ("directory.sqlite","stories.sqlite") or re.fullmatch(r"media/[0-9a-f]{32}\.webp",name),"unexpected member")
            with z.open(name) as src, (scratch/name).open("xb") as dest:
                check(copy_bounded(src,dest,z.getinfo(name).file_size)==expected,"restored content hash")
    counts = {name:database_info(scratch/name,tables) for name,tables in DATABASES.values()}
    check(counts==manifest["counts"],"restored counts")
    media = set(media_names(scratch/"stories.sqlite"))
    check(media == {n for n in names if n.startswith("media/")},"restored media coverage")
    quarantine_restored_accounts(scratch)
    print(json.dumps({"integrity":"ok","restored":counts,"verified_media":len(media),"isolated_accounts":"disabled_and_revoked"}))

def start_worker(action, user, **io):
    import pwd
    account = pwd.getpwnam(user)
    return subprocess.Popen([sys.executable,"-I",str(Path(__file__).resolve()),action],
                            user=account.pw_uid,group=account.pw_gid,extra_groups=[],
                            env={"PATH":"/usr/bin:/bin","LANG":"C.UTF-8","TMPDIR":"/var/tmp"}, **io)

def verify_archive(archive):
    with start_worker("restore-check","deafnavi-restore",stdin=archive) as process:
        check(process.wait()==0,"restore worker failed")

def collect_archive(archive):
    # Only the root collector owns the writable descriptor, also after publication.
    with start_worker("produce","deafnavi-runtime",stdout=subprocess.PIPE) as process:
        try:
            size=0
            for block in iter(lambda: process.stdout.read(1024*1024),b""):
                size+=len(block)
                check(size<=MAX_TOTAL,"archive too large")
                archive.write(block)
            check(process.wait()==0,"snapshot worker failed")
        finally:
            if process.poll() is None:
                process.kill()

def owned_vault():
    st = VAULT.lstat()
    check(VAULT.is_dir() and not VAULT.is_symlink() and st.st_uid==0 and st.st_mode & 0o077==0,"unsafe vault")
    return sorted(p for p in VAULT.iterdir() if GENERATION.fullmatch(p.name) and not p.is_symlink() and p.is_file())

def main():
    action = argparse.ArgumentParser()
    action.add_argument("action",choices=("backup","verify-latest","produce","restore-check"))
    op = action.parse_args().action
    os.umask(0o077)
    if op in ("produce","restore-check"):
        import resource
        check(os.geteuid()!=0,"worker must be unprivileged")
        resource.setrlimit(resource.RLIMIT_FSIZE,(MAX_TOTAL,MAX_TOTAL))
        with tempfile.TemporaryDirectory(prefix="dn-admin-vault-") as temp:
            if op=="produce":
                produce(SHARED,Path(temp),sys.stdout.buffer)
            else:
                restore_check(sys.stdin.buffer,Path(temp))
        return
    generations = owned_vault()
    if op=="verify-latest":
        check(generations,"no sealed generation")
        with generations[-1].open("rb") as archive:
            verify_archive(archive)
        print("Verified sealed generation",generations[-1].name)
        return
    import fcntl
    with (VAULT/".lock").open("ab") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        # A killed service can leave its private staging file; only the lock holder may clean it.
        for leftover in VAULT.glob(".incoming-*"):
            st=leftover.lstat()
            if re.fullmatch(r"\.incoming-[a-z0-9_]{8}",leftover.name) and st.st_uid==0 and stat.S_ISREG(st.st_mode):
                leftover.unlink()
        name=dt.datetime.now(dt.timezone.utc).strftime("snapshot-%Y%m%dT%H%M%SZ.zip")
        with tempfile.NamedTemporaryFile(dir=VAULT,prefix=".incoming-",delete=False) as dest:
            pending=Path(dest.name)
        try:
            with pending.open("wb") as archive:
                collect_archive(archive)
                archive.flush()
                os.fsync(archive.fileno())
            with pending.open("rb") as archive:
                verify_archive(archive)
            pending.chmod(0o400)
            os.link(pending,VAULT/name)
            directory_fd=os.open(VAULT,os.O_RDONLY|os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
            print("Sealed",name,"sha256",file_hash(pending))
            for obsolete in owned_vault()[:-30]:
                obsolete.unlink()
        finally:
            pending.unlink(missing_ok=True)

if __name__=="__main__":
    main()
