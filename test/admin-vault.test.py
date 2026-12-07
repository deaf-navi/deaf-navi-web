import contextlib
import importlib.util
import io
import json
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sqlite3
import tempfile
import zipfile

spec = importlib.util.spec_from_file_location("vault", Path(__file__).resolve().parents[1]/"deploy/admin-vault.py")
vault = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vault)

with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    for area,(name,tables) in vault.DATABASES.items():
        (root/area).mkdir()
        with sqlite3.connect(root/area/name) as db:
            for table in tables:
                db.execute("CREATE TABLE "+table+" (id TEXT PRIMARY KEY)")
                db.execute("INSERT INTO "+table+" VALUES (?)",("a"*32,))
    with sqlite3.connect(root/"directory"/"directory.sqlite") as db:
        db.execute("ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1")
        db.execute("ALTER TABLE users ADD COLUMN version INTEGER NOT NULL DEFAULT 1")
        for name in ("admin_passkeys","admin_login_sessions"):
            db.execute("CREATE TABLE "+name+" (id INTEGER PRIMARY KEY)")
            db.execute("INSERT INTO "+name+" VALUES (1)")
    media=root/"stories"/"media"
    media.mkdir()
    (media/("a"*32+".webp")).write_bytes(b"fixture media")
    (root/"out").mkdir()
    archive=io.BytesIO()
    reader,writer=os.pipe()
    def write_pipe():
        with os.fdopen(writer,"wb") as stream:
            vault.produce(root,root/"out",stream)
    with ThreadPoolExecutor(max_workers=1) as pool, os.fdopen(reader,"rb") as stream:
        task=pool.submit(write_pipe)
        archive.write(stream.read())
        task.result()
    (root/"restored").mkdir()
    output=io.StringIO()
    with contextlib.redirect_stdout(output):
        vault.restore_check(archive,root/"restored")
    result=json.loads(output.getvalue())
    assert result["verified_media"]==1 and result["restored"]["directory.sqlite"]["audit"]==1
    with sqlite3.connect(root/"restored"/"directory.sqlite") as db:
        assert db.execute("SELECT active, version FROM users").fetchone()==(0,2)
        for name in ("admin_passkeys","admin_login_sessions"):
            assert db.execute("SELECT count(*) FROM "+name).fetchone()==(0,)
    with sqlite3.connect(root/"directory"/"directory.sqlite") as db:
        assert db.execute("SELECT active, version FROM users").fetchone()==(1,1)
    assert (root/"restored"/"media"/("a"*32+".webp")).read_bytes()==b"fixture media"
    broken=io.BytesIO()
    with zipfile.ZipFile(archive) as src, zipfile.ZipFile(broken,"w") as dst:
        for name in src.namelist():
            dst.writestr(name,b"changed" if name.startswith("media/") else src.read(name))
    (root/"incomplete").mkdir()
    try:
        vault.restore_check(broken,root/"incomplete")
    except ValueError:
        pass
    else:
        raise AssertionError("Changed media accepted")
print("ADMIN_VAULT_OK")
