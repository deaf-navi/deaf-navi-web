"""Linux cryptographic compatibility and portable ciphertext placement checks; fixtures only."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

DEPLOY=Path(__file__).resolve().parents[1]/"deploy/offsite"
def load(name):
    spec=importlib.util.spec_from_file_location(name,DEPLOY/(name+".py"))
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

class OffsiteTests(unittest.TestCase):
    def test_streaming_gcm(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            def openssl(*args):
                return subprocess.run(["openssl",*args],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode
            self.assertEqual(openssl("req","-x509","-newkey","rsa:3072","-nodes","-subj","/CN=test-only","-days","1","-keyout","key","-out","cert"),0)
            data=bytes(range(256))*100
            (root/"input").write_bytes(data)
            self.assertEqual(openssl("cms","-encrypt","-binary","-stream","-aes-256-gcm","-outform","DER","-in","input","-out","cipher","-recip","cert","-keyopt","rsa_padding_mode:oaep","-keyopt","rsa_oaep_md:sha256","-keyopt","rsa_mgf1_md:sha256"),0)
            def decrypt():
                return openssl("cms","-decrypt","-binary","-inform","DER","-in","cipher","-inkey","key","-recip","cert","-out","result")
            self.assertEqual(decrypt(),0)
            self.assertEqual((root/"result").read_bytes(),data)
            ciphertext=bytearray((root/"cipher").read_bytes())
            ciphertext[len(ciphertext)//2]^=1
            (root/"cipher").write_bytes(ciphertext)
            self.assertNotEqual(decrypt(),0)

    def test_cloud_folder_and_receipt(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            os.environ.setdefault("LOCALAPPDATA",td)
            client=load("client")
            client.ROOT=root
            for name in ["cloud","temp","receipts","store"]:
                (root/name).mkdir()
            digest=hashlib.sha256(b"test").hexdigest()
            stamp="snapshot-20261201T150000Z"
            name=stamp+"-"+digest+".cms"
            (root/"store"/name).write_bytes(b"test")
            (root/"receipts"/(stamp+".json")).write_text(json.dumps({"name":name,"sha256":digest,"bytes":4}))
            with patch.object(client,"restore",side_effect=ValueError("synthetic failed restore")):
                with self.assertRaises(ValueError):
                    client.verify_pending()
                self.assertEqual(list((root/"proofs").iterdir()),[])
            with patch.object(client,"restore") as verified:
                client.verify_pending()
                client.verify_pending()
                verified.assert_called_once_with(root/"store"/name,False)
            stats=(root/"cloud").stat()
            config={"drive_path":str(root/"cloud"),"drive_identity":[stats.st_dev,stats.st_ino]}
            self.assertEqual(client.place_in_drive(config),1)
            self.assertEqual(client.place_in_drive(config),0)
            self.assertEqual((root/"cloud"/name).read_bytes(),b"test")
            (root/"cloud"/name).write_bytes(b"else")
            with self.assertRaises(RuntimeError):
                client.place_in_drive(config)
            with self.assertRaises(RuntimeError):
                client.place_in_drive(dict(config,drive_identity=[0,-1]))

if __name__=="__main__":
    unittest.main()
