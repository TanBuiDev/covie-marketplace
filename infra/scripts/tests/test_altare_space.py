"""Linux sandbox tests; normal entry points with synthetic release files and no network."""
import importlib.util
import io
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import time
import unittest
from unittest.mock import patch
from types import SimpleNamespace

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))
import altare_space as space


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"altare-{name}.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


up = load("update")
mon = load("monitor")
GIB = 1 << 30
REV = "e" * 40


class ResourceTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        # Deterministic synthetic backing FS; real low-FS gating is also verified with tmpfs.
        fs = SimpleNamespace(f_bavail=3*GIB//4096, f_frsize=4096, f_bsize=4096)
        stat = patch.object(space.os, "statvfs", return_value=fs)
        stat.start()
        self.addCleanup(stat.stop)
        self.releases = self.root / "releases"
        self.releases.mkdir()
        self.jar = self.root / "covie-api-0.1.0-SNAPSHOT.jar"
        self.jar.write_bytes(b"running")
        self.folder = self.root / "candidate"
        self.folder.mkdir()
        self.artifacts(self.folder)

    @staticmethod
    def artifacts(folder):
        (folder / "api.jar").write_bytes(b"new")
        (folder / "SHA256SUMS").write_bytes(b"stub, fixture")
        with tarfile.open(folder / "web.tgz", "w:gz") as w:
            member = tarfile.TarInfo("server.js")
            member.size = 7
            w.addfile(member, io.BytesIO(b"fixture"))

    def snapshot(self, free=2 * GIB, stamp=None):
        record = {"source": "altare-control-plane", "limit_bytes": 15 * GIB,
                  "used_bytes": 15 * GIB - free, "observed_at": stamp if stamp is not None else int(time.time())}
        (self.root / "altare-quota.json").write_text(json.dumps(record))

    def test_default_is_explicit_physical_only(self):
        s = space.inspect(self.root)
        self.assertEqual((s["app_quota_status"], s["quota_enforcement"], s["app_free_bytes"]),
                         ("not_measured", "physical_only", None))
        self.assertIsNone(space.decide(dict(s, physical_free_bytes=GIB), GIB))
        self.assertEqual(space.decide(dict(s, physical_free_bytes=GIB-1), GIB), "physical_headroom_low")
        self.assertEqual(space.decide(dict(s, physical_free_bytes=None), GIB), "physical_free_unknown")

    def test_strict_quota_staging_and_unknown(self):
        (self.root / "require-app-quota").touch()
        for free, staged, reason in ((GIB, 0, None), (GIB, 1, "app_quota_headroom_low"),
                                      (GIB-1, 0, "app_quota_headroom_low")):
            with self.subTest(free=free, staged=staged):
                self.snapshot(free)
                self.assertEqual(space.decide(space.inspect(self.root),GIB,staged), reason)
        (self.root / "altare-quota.json").unlink()
        self.assertEqual(space.decide(space.inspect(self.root),GIB), "app_quota_not_measured")

    def test_invalid_and_stale_are_never_reported_as_free(self):
        target = self.root / "altare-quota.json"
        for label, action, status in (
            ("stale", lambda: self.snapshot(stamp=int(time.time())-301), "stale"),
            ("future", lambda: self.snapshot(stamp=int(time.time())+30), "invalid"),
            ("wrong schema", lambda: target.write_text('{"source":"local-du"}'), "invalid"),
            ("writable", lambda: (self.snapshot(),target.chmod(0o666)), "invalid"),
            ("symlink", lambda: target.symlink_to(self.jar), "invalid")):
            with self.subTest(label):
                target.unlink(missing_ok=True)
                action()
                s = space.inspect(self.root)
                self.assertEqual((s["app_quota_status"],s["app_free_bytes"]), (status,None))
                self.assertIsNone(space.decide(s,1))
                self.assertEqual(space.decide(dict(s,quota_enforcement="required"),1),"app_quota_"+status)

    def test_archive_and_rollback_can_raise_floor(self):
        # Sparse old JAR: no real large write. Reserve includes two old-JAR copies.
        with self.jar.open("wb") as f:
            f.truncate(400 * space.MIB)
        _, need = space.activation(self.root,self.folder)
        self.assertGreater(need, 1056 * space.MIB)
        self.assertGreater(space.expanded_bytes(self.folder/"web.tgz",4096), 4096)
        with patch.object(space,"MAX_WEB",6):
            with self.assertRaises(ValueError):
                space.activation(self.root,self.folder)

    def update(self):
        return up.update()

    def test_updater_holds_without_download_for_strict_missing_quota(self):
        (self.root/"require-app-quota").touch()
        with patch.object(up,"ROOT",self.root), patch.object(up,"fetch",return_value={"sha":REV}), \
             patch.object(up,"verified_run",return_value=True), patch.object(up,"release_assets") as query:
            self.assertIn("app_quota_not_measured", self.update())
            query.assert_not_called()
        self.assertEqual(list(self.releases.iterdir()),[])

    def test_updater_applies_extra_pre_download_budget(self):
        (self.root/"require-app-quota").touch()
        self.snapshot(free=GIB)
        with patch.object(up,"ROOT",self.root), patch.object(up,"fetch",return_value={"sha":REV}), \
             patch.object(up,"verified_run",return_value=True), \
             patch.object(up,"release_assets", return_value={"api.jar":{"size":180*space.MIB},"web.tgz":{"size":100*space.MIB}}), \
             patch.object(up,"download") as downloader:
            self.assertIn("app_quota_headroom_low", self.update())
            downloader.assert_not_called()
        self.assertEqual(list(self.releases.iterdir()),[])

    def test_updater_pause_after_download_cleans_staging_and_keeps_app(self):
        def download(rev, folder, assets):
            self.artifacts(folder)
            self.snapshot(free=space.POST_FLOOR-1)
        (self.root/"require-app-quota").touch()
        self.snapshot()
        with patch.object(up,"ROOT",self.root), patch.object(up,"fetch",return_value={"sha":REV}), \
             patch.object(up,"verified_run",return_value=True), patch.object(up,"release_assets",return_value={"asset":{"size":2000}}), \
             patch.object(up,"download",side_effect=download), patch.object(up.subprocess,"run") as install:
            self.assertIn("waiting after download: app_quota_headroom_low", self.update())
            install.assert_not_called()
        self.assertEqual(list(self.releases.iterdir()),[])
        self.assertEqual(self.jar.read_bytes(),b"running")

    def test_updater_default_without_provider_record_installs(self):
        with patch.object(up,"ROOT",self.root), patch.object(up,"fetch",return_value={"sha":REV}), \
             patch.object(up,"verified_run",return_value=True), patch.object(up,"release_assets",return_value={"file":{"size":20}}), \
             patch.object(up,"download",side_effect=lambda rev,folder,assets:self.artifacts(folder)), \
             patch.object(up.subprocess,"run") as install:
            self.assertEqual(self.update(),"deployed "+REV)
            install.assert_called_once_with(["bash","release.sh",REV],cwd=self.root,check=True)

    def test_monitor_reports_two_distinct_measurements(self):
        def check():
            with patch.object(mon,"ROOT",self.root), patch.object(mon,"web",return_value=True), \
                 patch.object(mon,"redis",return_value=True), patch.object(mon,"command",return_value=True):
                return mon.inspect()
        result = check()
        self.assertEqual(result["failed"],[])
        r = result["resources"]
        self.assertIsNone(r["app_free_bytes"])
        self.assertEqual(r["storage_write_capacity"],"not_verified")
        self.assertEqual(result["free_mib"],r["physical_free_bytes"]//space.MIB)
        self.snapshot(free=300*space.MIB)
        (self.root/"require-app-quota").touch()
        result=check()
        self.assertEqual(result["failed"],["release_space"])
        self.assertTrue(result["resources"]["quota_warning_80pct"])
        self.assertEqual(result["resources"]["release_floor_status"],"app_quota_headroom_low")
        self.assertIsNone(mon.cgroup_resources(self.root)["oom_kills"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
