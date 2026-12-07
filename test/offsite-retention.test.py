import datetime as dt
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

os.environ.setdefault("LOCALAPPDATA",tempfile.gettempdir())
module=Path(__file__).resolve().parents[1]/"deploy/offsite/retention.py"
spec=importlib.util.spec_from_file_location("retention",module)
ret=importlib.util.module_from_spec(spec)
spec.loader.exec_module(ret)

def stamp(day,hour=6):
    moment=dt.datetime.combine(day,dt.time(hour),tzinfo=ret.JST).astimezone(dt.timezone.utc)
    return moment.strftime("snapshot-%Y%m%dT%H%M%SZ")

class Calendar(unittest.TestCase):
    def test_ten_generations_plus_twelve_closed_months(self):
        day=dt.date(2024,5,31)
        samples={stamp(day-dt.timedelta(days=i)) for i in range(465)}
        samples.add(stamp(day,22))
        samples.add(stamp(dt.date(2024,2,29),23))
        keep=ret.retained_stamps(samples)
        self.assertIn(stamp(day),keep)
        self.assertIn(stamp(day,22),keep)
        self.assertIn(stamp(dt.date(2024,5,23)),keep)
        self.assertNotIn(stamp(dt.date(2024,5,22)),keep)
        self.assertIn(stamp(dt.date(2024,2,29),23),keep)
        self.assertNotIn(stamp(dt.date(2024,2,29)),keep)
        self.assertIn(stamp(dt.date(2023,5,31)),keep)
        self.assertNotIn(stamp(dt.date(2023,4,30)),keep)
        self.assertEqual(len(keep),22)

    def test_multiple_on_same_day_and_small_inventory(self):
        day=dt.date(2026,12,8)
        samples=[stamp(day,hour) for hour in range(14)]
        for size in (0,3,10,11,14):
            with self.subTest(size=size):
                self.assertEqual(ret.retained_stamps(samples[:size]),set(samples[:size][-10:]))

    def test_sparse_month_and_jst_rollover(self):
        day=dt.date(2026,1,1)
        old1=stamp(dt.date(2025,1,11),1)
        old2=stamp(dt.date(2025,1,13),1)
        december_last=stamp(day-dt.timedelta(days=1),23)
        midnight=stamp(day,0)
        recent={stamp(day-dt.timedelta(days=i)) for i in range(1,10)}
        samples=recent|{old1,old2,december_last,midnight}
        self.assertEqual(ret.retained_stamps(samples),set(sorted(samples)[-10:])|{old2})
        next_days={stamp(day+dt.timedelta(days=i)) for i in range(1,11)}
        self.assertEqual(ret.retained_stamps(samples|next_days),next_days|{old2,december_last})

class Cleanup(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.addCleanup(patch.stopall)
        patch.object(ret.client,"ROOT",self.root).start()
        self.cloud=self.root/"mirror"
        for n in ("store","receipts","proofs","temp","mirror"):
            (self.root/n).mkdir()
        stat=self.cloud.stat()
        (self.root/"config.json").write_text(json.dumps({"drive_path":str(self.cloud),"drive_identity":[stat.st_dev,stat.st_ino],"drive_folder_id":"private"}))
        today=dt.datetime.now(ret.JST).date()
        now=dt.datetime.now(dt.timezone.utc)
        latest=now.strftime("snapshot-%Y%m%dT%H%M%SZ")
        representative=(today.replace(day=1)-dt.timedelta(days=120)).replace(day=15)
        self.old=stamp(representative-dt.timedelta(days=2))
        self.month=stamp(representative)
        self.latest=latest
        self.data={"folder":"private","owner_only":True,"files":[],"latest_id":latest}
        self.entries={}
        # Keep the latest ten independent from the older month's two candidates.
        recent=[(now-dt.timedelta(seconds=i)).strftime("snapshot-%Y%m%dT%H%M%SZ") for i in range(1,10)]
        for s in (self.old,self.month,*recent,self.latest):
            raw=s.encode()
            digest=hashlib.sha256(raw).hexdigest()
            name=f"{s}-{digest}.cms"
            entry={"name":name,"bytes":len(raw),"sha256":digest}
            self.entries[s]=entry
            for d in (self.cloud,self.root/"store"):
                (d/name).write_bytes(raw)
            (self.root/"receipts"/(s+".json")).write_text(json.dumps(entry))
            (self.root/"proofs"/(s+".json")).write_text(json.dumps({"verified":digest}))
            self.data["files"].append({"name":name,"size":len(raw),"id":s})
        self.data["latest_sha256"]=self.entries[latest]["sha256"]
        (self.root/"last-status.json").write_text('{"ok":true}')
        (self.root/"last-pull.json").write_text(json.dumps({"latest":self.entries[latest]["name"]}))
        self.pc=self.root/"store"/self.entries[self.old]["name"]
        self.mirror=self.cloud/self.pc.name
        self.untouched=self.cloud/"my-other-file"
        self.untouched.write_text("keep")

    def apply(self):
        def download(_ref,path,entry):
            path.write_bytes((self.root/"store"/entry["name"]).read_bytes())
        with patch.object(ret,"signed_download",side_effect=download),patch.object(ret.client,"restore") as verify:
            result=ret.apply(self.data,"synthetic")
            self.assertEqual(verify.call_count,2)
        return result

    def test_two_phase_and_retries(self):
        self.assertEqual(self.apply()["drive_removal_requested"],1)
        self.assertTrue(self.pc.is_file())
        self.assertFalse(self.mirror.exists())
        self.assertEqual(self.apply()["pc_removed"],0)
        self.data["files"]=[f for f in self.data["files"] if f["id"]!=self.old]
        self.assertEqual(self.apply()["pc_removed"],1)
        self.assertTrue((self.root/"retired"/(self.old+".json")).is_file())
        self.assertFalse(self.pc.exists())
        self.assertTrue(self.untouched.exists())
        self.assertTrue((self.cloud/self.entries[self.month]["name"]).exists())
        self.assertEqual(self.apply()["pc_removed"],0)

    def test_failed_restore_does_not_prune(self):
        with patch.object(ret.client,"restore",side_effect=OSError("restore failed")), self.assertRaises(OSError):
            ret.apply(self.data,"fixture")
        with patch.object(ret.client,"restore"),patch.object(ret,"signed_download",side_effect=OSError("cloud failed")),self.assertRaises(OSError):
            ret.apply(self.data,"fixture")
        with patch.object(ret.client,"restore",side_effect=[None,OSError("cloud restore failed")]),patch.object(ret,"signed_download"),self.assertRaises(OSError):
            ret.apply(self.data,"fixture")
        self.assertTrue(self.pc.exists() and self.mirror.exists())
        self.assertFalse((self.root/"pruning").exists())

    def test_incomplete_inventory_or_corrupt_keeper(self):
        with patch.dict(self.data,{"files":self.data["files"][:-1]}),self.assertRaises(RuntimeError):
            ret.apply(self.data,"fixture")
        (self.root/"store"/self.entries[self.month]["name"]).write_bytes(b"changed")
        with self.assertRaises(RuntimeError):
            ret.apply(self.data,"fixture")
        self.assertTrue(self.pc.exists() and self.mirror.exists())

    def test_pending_crash_and_anchor_rollback(self):
        self.assertEqual(self.apply()["drive_removal_requested"],1)
        self.data["files"]=[f for f in self.data["files"] if f["id"]!=self.old]
        self.pc.unlink()  # A previous verified apply stopped before finalizing its receipt.
        self.assertEqual(self.apply()["pending_drive_confirmation"],0)
        future=stamp(dt.datetime.now(ret.JST).date()+dt.timedelta(days=2))
        (self.root/"retention-anchor.json").write_text(json.dumps({"highest":future}))
        with self.assertRaises(RuntimeError):
            ret.state()

if __name__=="__main__":
    unittest.main()
