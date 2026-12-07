#!/usr/bin/python3
"""Publish sealed generations as ciphertext, or serve the read-only SSH interface."""
import fcntl
import hashlib
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile

VAULT = Path("/var/backups/deafnavi-admin-vault")
EXPORT = Path("/var/backups/deafnavi-offsite")
CERT = Path("/etc/deafnavi-offsite/recipient.pem")
STAMP = r"snapshot-[0-9]{8}T[0-9]{6}Z"
FILE = re.compile(rf"({STAMP})-([0-9a-f]{{64}})\.cms")
MAX_SIZE = 2 * 1024**3 + 8 * 1024**2

def owned_file(path, mode):
    st = path.lstat()
    return stat.S_ISREG(st.st_mode) and st.st_uid == 0 and stat.S_IMODE(st.st_mode) == mode

def exports():
    return sorted(p for p in EXPORT.iterdir() if FILE.fullmatch(p.name) and owned_file(p, 0o640))

def digest(path):
    with path.open("rb") as f:
        value = hashlib.sha256()
        for chunk in iter(lambda: f.read(1024**2), b""):
            value.update(chunk)
        return value.hexdigest()

def publish():
    if os.geteuid() != 0 or not owned_file(CERT, 0o644):
        raise RuntimeError("Invalid publisher identity or certificate")
    with (EXPORT / ".publish.lock").open("ab") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for path in EXPORT.glob(".encrypt-*"):
            if re.fullmatch(r"\.encrypt-[a-z0-9_]{8}", path.name) and (owned_file(path, 0o600) or owned_file(path, 0o640)):
                path.unlink()
        current = {FILE.fullmatch(p.name)[1] for p in exports()}
        sources = sorted(p for p in VAULT.iterdir() if re.fullmatch(STAMP+r"\.zip", p.name) and owned_file(p, 0o400))
        if not sources:
            raise RuntimeError("No sealed generation")
        for source in sources[-30:]:
            if source.stem in current:
                continue
            with tempfile.NamedTemporaryFile(dir=EXPORT, prefix=".encrypt-", delete=False) as f:
                temp = Path(f.name)
            try:
                subprocess.run(["/usr/bin/openssl","cms","-encrypt","-binary","-stream","-aes-256-gcm",
                                "-outform","DER","-in",str(source),"-out",str(temp),"-recip",str(CERT),
                                "-keyopt","rsa_padding_mode:oaep","-keyopt","rsa_oaep_md:sha256",
                                "-keyopt","rsa_mgf1_md:sha256"],check=True,timeout=600)
                if not 0 < temp.stat().st_size <= MAX_SIZE:
                    raise RuntimeError("Ciphertext exceeds limit")
                target = EXPORT / (source.stem+"-"+digest(temp)+".cms")
                temp.chmod(0o640)
                with temp.open("rb") as f:
                    os.fsync(f.fileno())
                os.link(temp,target)
                fd = os.open(EXPORT, os.O_DIRECTORY)
                try:
                    os.fsync(fd)
                finally:
                    os.close(fd)
            finally:
                temp.unlink(missing_ok=True)
        # This is a transport cache. PC and Drive copies have independent lifetimes.
        for old in exports()[:-30]:
            old.unlink()
        print("Encrypted generations available:",len(exports()))

def serve():
    if os.geteuid() == 0:
        raise RuntimeError("Reader must be unprivileged")
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "list":
        for path in exports()[-30:]:
            print(path.name, path.stat().st_size)
        return
    if command.startswith("get ") and FILE.fullmatch(command[4:]):
        path = EXPORT / command[4:]
        if owned_file(path, 0o640):
            with path.open("rb") as f:
                shutil.copyfileobj(f,sys.stdout.buffer,1024**2)
            return
    raise SystemExit("Read-only encrypted backup endpoint")

if __name__ == "__main__":
    if sys.argv[1:] == ["publish"]:
        publish()
    elif sys.argv[1:] == ["serve"]:
        serve()
    else:
        raise SystemExit(2)
