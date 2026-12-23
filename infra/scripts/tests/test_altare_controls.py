"""Real CI bundle builder + protected host-file installer on temporary fixture directories."""
import fcntl
import importlib.util
from pathlib import Path
import os
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("controls", SCRIPTS/"altare-controls.py")
ctrl = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ctrl)
REV = "a"*40


class ControlsTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)/"sandbox"
        self.root.mkdir()
        (self.root/"active-demo").write_text("f"*40)
        (self.root/"release.sh").write_bytes(b"old installer")
        (self.root/"monitor.py").write_bytes(b"old monitor")
        (self.root/"update.py").write_bytes(b"old updater")
        (self.root/"keep-service-running").write_bytes(b"untouched")
        self.bundle = Path(self.tmp.name)/"controls"
        subprocess.run([sys.executable,"-B",str(SCRIPTS/"altare-controls.py"),"pack",
                        str(self.bundle),"--revision",REV],check=True)

    def before(self):
        self.assertEqual((self.root/"release.sh").read_bytes(),b"old installer")
        self.assertEqual((self.root/"monitor.py").read_bytes(),b"old monitor")
        self.assertEqual((self.root/"update.py").read_bytes(),b"old updater")
        self.assertFalse((self.root/"altare_space.py").exists())
        self.assertFalse((self.root/"release-retention.py").exists())
        self.assertEqual((self.root/"keep-service-running").read_bytes(),b"untouched")

    def test_bundle_exact_and_helpers_installed_before_dependents(self):
        sequence=[]
        replace=os.replace
        def record(src,dst):
            sequence.append(Path(dst).name)
            replace(src,dst)
        with patch.object(ctrl.os,"replace",side_effect=record):
            self.assertIn("installed",ctrl.install(self.bundle,self.root,REV))
        self.assertEqual(sequence,list(ctrl.ORDER))
        for name in ctrl.ORDER:
            self.assertEqual(ctrl.digest(self.root/name),ctrl.digest(self.bundle/name))
        backups=list(self.root.glob(".controls-before-*"))
        self.assertEqual(len(backups),1)
        self.assertEqual((backups[0]/"release.sh").read_bytes(),b"old installer")
        self.assertEqual(ctrl.install(self.bundle,self.root,REV),"unchanged")
        self.assertEqual(len(list(self.root.glob(".controls-before-*"))),1)

    def test_updating_or_installing_refuses_without_changing_files(self):
        for name in (".update.lock",".release.lock"):
            with self.subTest(name), (self.root/name).open("w") as lock:
                fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
                with self.assertRaisesRegex(ValueError,"lock busy"):
                    ctrl.install(self.bundle,self.root,REV)
                self.before()
                self.assertFalse(list(self.root.glob(".controls-before-*")))

    def test_wrong_revision_or_tampered_bundle_never_installs(self):
        with self.assertRaisesRegex(ValueError,"revision mismatch"):
            ctrl.install(self.bundle,self.root,"b"*40)
        (self.bundle/"release-retention.py").write_bytes(b"altered")
        with self.assertRaisesRegex(ValueError,"checksum mismatch"):
            ctrl.install(self.bundle,self.root,REV)
        self.before()

    def test_partial_replace_rolls_back_original_set(self):
        replace=os.replace
        def interrupted(src,dst):
            if Path(src).name=="monitor.py":
                raise OSError("simulated pre-monitor rename error")
            replace(src,dst)
        with patch.object(ctrl.os,"replace",side_effect=interrupted):
            with self.assertRaisesRegex(OSError,"simulated"):
                ctrl.install(self.bundle,self.root,REV)
        self.before()
        self.assertFalse(list(self.root.glob(".controls-stage-*")))

    def test_interrupted_partial_set_recoverable_from_durable_manifest(self):
        replace=os.replace
        def crash(src,dst):
            if Path(src).name=="monitor.py":
                raise KeyboardInterrupt
            replace(src,dst)
        with patch.object(ctrl.os,"replace",side_effect=crash), self.assertRaises(KeyboardInterrupt):
            ctrl.install(self.bundle,self.root,REV)
        backup=next(self.root.glob(".controls-before-*"))
        self.assertTrue((backup/"inventory.json").is_file())
        self.assertTrue((self.root/"altare_space.py").exists())
        self.assertEqual(ctrl.restore(self.root,backup.name),"previous control set verified and restored")
        self.before()
        ctrl.restore(self.root,backup.name)
        self.before()

    def test_recovery_refuses_foreign_change_before_touching_files(self):
        ctrl.install(self.bundle,self.root,REV)
        backup=next(self.root.glob(".controls-before-*"))
        (self.root/"monitor.py").write_bytes(b"new independent edit")
        with self.assertRaisesRegex(ValueError,"outside this install"):
            ctrl.restore(self.root,backup.name)
        self.assertEqual((self.root/"monitor.py").read_bytes(),b"new independent edit")
        self.assertTrue((self.root/"altare_space.py").exists())

    def test_rejects_unexpected_or_linked_destination(self):
        (self.root/"update.py").unlink()
        (self.root/"update.py").symlink_to(self.root/"keep-service-running")
        with self.assertRaisesRegex(ValueError,"unexpected existing control"):
            ctrl.install(self.bundle,self.root,REV)
        self.assertEqual((self.root/"keep-service-running").read_bytes(),b"untouched")
        (self.bundle/"extra").write_text("unexpected")
        with self.assertRaisesRegex(ValueError,"inventory"):
            ctrl.install(self.bundle,self.root,REV)


if __name__=="__main__":
    unittest.main(verbosity=2)
