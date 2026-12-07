import hashlib
import os
from pathlib import Path
import pwd
import grp
import re
import stat
import subprocess
import sys
import tempfile

stage=Path(sys.argv[1])
assert re.fullmatch(r"/var/tmp/dn-offsite-stage\.[A-Za-z0-9]{8}",str(stage))
assert stage.resolve()==stage and stage.stat().st_uid==0 and stat.S_IMODE(stage.stat().st_mode)==0o700
group="deafnavi-offsite"
home=Path("/var/lib/deafnavi-offsite")
export=Path("/var/backups/deafnavi-offsite")
config=Path("/etc/deafnavi-offsite")
program=Path("/usr/local/libexec/deafnavi-offsite-publisher.py")
units=Path("/etc/systemd/system")
names=["publisher.py","deafnavi-offsite.service","deafnavi-offsite.timer","recipient.pem","transfer.pub"]
for name,expected in zip(names,sys.argv[2:],strict=True):
    path=stage/name
    assert path.is_file() and not path.is_symlink() and hashlib.sha256(path.read_bytes()).hexdigest()==expected
subprocess.run(["/usr/bin/openssl","x509","-in",str(stage/"recipient.pem"),"-noout","-checkend","86400"],check=True)
key=(stage/"transfer.pub").read_text().strip()
assert re.fullmatch(r"ssh-ed25519 [A-Za-z0-9+/=]+ deafnavi-offsite-readonly",key)
restricted=('restrict,command="/usr/bin/python3 -I '+str(program)+' serve" '+key+'\n').encode()
targets=[(program,(stage/names[0]).read_bytes(),0o755),
         (units/names[1],(stage/names[1]).read_bytes(),0o644),(units/names[2],(stage/names[2]).read_bytes(),0o644),
         (config/"recipient.pem",(stage/"recipient.pem").read_bytes(),0o644),(home/".ssh/authorized_keys",restricted,0o644)]
for path,content,mode in targets:
    if os.path.lexists(path):
        assert not path.is_symlink() and path.is_file() and path.stat().st_uid==0 and path.read_bytes()==content
try:
    user=pwd.getpwnam(group)
    assert user.pw_dir==str(home) and user.pw_shell=="/bin/sh" and grp.getgrgid(user.pw_gid).gr_name==group
except KeyError:
    assert not os.path.lexists(home) and not os.path.lexists(export)
    subprocess.run(["/usr/sbin/useradd","--system","--user-group","--no-create-home","--home-dir",str(home),"--shell","/bin/sh","--comment","Deaf Navi encrypted backup reader",group],check=True)
    user=pwd.getpwnam(group)
assert user.pw_uid>0 and set(os.getgrouplist(group,user.pw_gid))=={user.pw_gid}
assert subprocess.check_output(["passwd","-S",group],text=True).split()[1] in ("L","LK")
for path,mode,gid in [(config,0o755,0),(home,0o755,0),(home/".ssh",0o755,0),(export,0o2750,user.pw_gid)]:
    if not os.path.lexists(path):
        path.mkdir(mode=0o700)
        os.chown(path,0,gid)
        path.chmod(mode)
    assert path.resolve()==path and (path.stat().st_uid,path.stat().st_gid,stat.S_IMODE(path.stat().st_mode))==(0,gid,mode)
for path,content,mode in targets:
    if not path.exists():
        with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as out:
            out.write(content)
            tmp=Path(out.name)
        try:
            tmp.chmod(mode)
            os.link(tmp,path)
        finally:
            tmp.unlink()
    assert path.stat().st_uid==0 and not path.stat().st_mode&0o022
subprocess.run(["systemd-analyze","verify",str(units/names[1]),str(units/names[2])],check=True)
subprocess.run(["systemctl","daemon-reload"],check=True)
subprocess.run(["systemctl","start",names[1]],check=True)
print("Protected ciphertext transport ready")
