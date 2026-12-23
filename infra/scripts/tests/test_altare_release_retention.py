import fcntl
import importlib.util
import os
from pathlib import Path
import shutil
import tempfile
import unittest

P = Path(__file__).resolve().parents[1] / "altare-release-retention.py"
spec = importlib.util.spec_from_file_location("retention", P)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


class RetentionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = (Path(self.tmp.name) / "covie").resolve()
        self.r = self.root / "releases"
        self.r.mkdir(parents=True)
        self.ids = [str(i) * 40 for i in range(1, 8)]
        (self.root / "logs").mkdir()
        history = self.root / "logs/demo-update.log"
        history.write_text("".join("Demo release healthy\n2026-12-21T12:00:%02dZ deployed %s\n" % (i, rev)
                                   for i, rev in enumerate(self.ids)))
        (self.root / "active-demo").write_text(self.ids[-1] + "\n")
        for name in [".update.lock", ".release.lock"]:
            (self.root / name).touch()
        for rev in self.ids:
            self.snapshot(rev)
        self.untrusted = "a" * 64
        self.snapshot(self.untrusted)
        self.data = self.root / "data"
        self.data.mkdir()
        (self.data / "keep").write_text("unrelated")

    def snapshot(self, rev):
        p = self.r / rev
        w = p / "prior-web"
        (w / ".next").mkdir(parents=True)
        (w / "public").mkdir()
        for f in [p / "prior.jar", w / "server.js", w / ".next/BUILD_ID", w / "public/sw.js"]:
            f.write_text("fixture-" + rev)
        (w / "internal-link").symlink_to("server.js")
        return p

    def test_preview_is_nonmutating_and_exact(self):
        names = sorted(x.name for x in self.r.iterdir())
        p = m.plan(self.root)
        self.assertEqual(p["recent_confirmed"], self.ids[-1:-4:-1])
        self.assertEqual([c["id"] for c in p["eligible"]], self.ids[:-3])
        self.assertGreater(p["eligible_bytes"], 0)
        self.assertEqual(names, sorted(x.name for x in self.r.iterdir()))
        self.assertEqual(p, m.plan(self.root))

    def test_only_reviewed_candidates_removed(self):
        hits = []
        m.apply(self.root, m.plan(self.root)["approval_digest"], probe=lambda _: hits.append(1))
        self.assertEqual(len(hits), 1 + len(self.ids[:-3]))
        self.assertEqual({p.name for p in self.r.iterdir()}, {*self.ids[-3:], self.untrusted})
        self.assertEqual((self.data / "keep").read_text(), "unrelated")
        self.assertFalse(m.plan(self.root)["eligible"])

    def test_external_links_hardlinks_failed_and_inflight_are_preserved(self):
        (self.r / self.ids[0] / "prior-web/link").symlink_to(self.data)
        os.link(self.data / "keep", self.r / self.ids[1] / "prior-web/linked")
        (self.r / self.ids[2] / "failed-web").mkdir()
        (self.r / self.ids[3] / "candidate").mkdir()
        (self.r / "tmp-in-flight").mkdir()
        (self.r / ("f" * 40)).symlink_to(self.data, target_is_directory=True)
        p = m.plan(self.root)
        self.assertFalse(p["eligible"])
        m.apply(self.root, p["approval_digest"], probe=lambda _: None)
        self.assertTrue((self.data / "keep").is_file())
        self.assertEqual(len(p["preserved"]), len(list(self.r.iterdir())))

    def test_protected_invalid_or_history_ambiguous_blocks_all(self):
        marker = self.r / self.ids[-2] / "prior.jar"
        marker.unlink()
        with self.assertRaises((m.Blocked, FileNotFoundError)):
            m.plan(self.root)
        marker.write_text("restored fixture")
        history = self.root / "logs/demo-update.log"
        history.write_text(history.read_text().replace("Demo release healthy", "Unknown", 1))
        with self.assertRaises(m.Blocked):
            m.plan(self.root)

    def test_active_change_and_missing_history(self):
        marker = self.root / "active-demo"
        marker.write_text(self.ids[-2])
        with self.assertRaises(m.Blocked):
            m.plan(self.root)

    def test_paused_and_active_transition_are_blocked(self):
        for name in ["pause-updates", "active-demo.new"]:
            p = self.root / name
            p.touch()
            with self.assertRaises(m.Blocked):
                m.plan(self.root)
            p.unlink()

    def test_stale_digest_does_not_delete(self):
        digest = m.plan(self.root)["approval_digest"]
        (self.r / self.ids[0] / "candidate").mkdir()
        with self.assertRaisesRegex(m.Blocked, "plan changed"):
            m.apply(self.root, digest, probe=lambda _: None)
        self.assertTrue(all((self.r / rev).exists() for rev in self.ids))

    def test_same_size_nested_edit_invalidates_review_without_removing_anything(self):
        # In-place rewrite leaves inode, size, allocated bytes and top-level dir timestamps unchanged.
        # Cover a deletion candidate and a protected rollback tree independently.
        for rev in (self.ids[0], self.ids[-2]):
            p = self.r / rev / "prior-web/public/sw.js"
            old = p.read_bytes()
            self.assertGreater(len(old), 0)
            before = m.plan(self.root)
            initial = p.stat()
            parent = (self.r / rev).stat()
            with p.open("r+b") as f:
                f.write(bytes([old[0] ^ 1]) + old[1:])
            # Avoid dependence on wall-clock timestamp resolution.
            os.utime(p, ns=(initial.st_atime_ns, initial.st_mtime_ns + 2_000_000_000))
            self.assertEqual((p.stat().st_ino, p.stat().st_size), (initial.st_ino, initial.st_size))
            self.assertEqual((self.r / rev).stat().st_mtime_ns, parent.st_mtime_ns)
            after = m.plan(self.root)
            self.assertEqual(before["eligible_bytes"], after["eligible_bytes"])
            self.assertNotEqual(before["approval_digest"], after["approval_digest"])
            with self.assertRaisesRegex(m.Blocked, "plan changed"):
                m.apply(self.root, before["approval_digest"], probe=lambda _: None)
            self.assertTrue(all((self.r / id_).is_dir() for id_ in self.ids))

    def test_standalone_cannot_contend_with_either_lock(self):
        digest = m.plan(self.root)["approval_digest"]
        for name in [".release.lock", ".update.lock"]:
            with (self.root / name).open("r") as lock:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
                with self.assertRaisesRegex(m.Blocked, "busy"):
                    m.apply(self.root, digest, probe=lambda _: None)
        self.assertTrue(all((self.r / rev).exists() for rev in self.ids))

    def test_inherited_lock_remains_owned_and_wrong_fd_rejected(self):
        p = self.root / ".update.lock"
        with p.open("r") as daemon, (self.root / "active-demo").open("r") as wrong:
            fcntl.flock(daemon, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaisesRegex(m.Blocked, "wrong lock inode"):
                with m.locks(self.root, wrong.fileno()):
                    self.fail()
            with m.locks(self.root, daemon.fileno()):
                pass
            with p.open("r") as competitor, self.assertRaises(BlockingIOError):
                fcntl.flock(competitor, fcntl.LOCK_EX | fcntl.LOCK_NB)

    def test_mounts_release_root_and_links(self):
        with self.assertRaisesRegex(m.Blocked, "unexpected release-root mount"):
            m.plan(self.root, {self.r})
        for mounted in [self.r / self.ids[0], self.r / self.ids[0] / "prior-web/public"]:
            p = m.plan(self.root, {mounted})
            self.assertIn(self.ids[0], p["preserved"])
        target = self.r / self.ids[1]
        shutil.rmtree(target)
        target.symlink_to(self.data, target_is_directory=True)
        self.assertIn(self.ids[1], m.plan(self.root)["preserved"])

    def test_posthealth_failure_stops_further_deletions(self):
        hits = []
        def health(_):
            hits.append(True)
            if len(hits) == 2:
                raise m.Blocked("unhealthy")
        with self.assertRaisesRegex(m.Blocked, "unhealthy"):
            m.apply(self.root, m.plan(self.root)["approval_digest"], probe=health)
        self.assertFalse((self.r / self.ids[0]).exists())
        self.assertTrue(all((self.r / rev).exists() for rev in self.ids[1:]))

    def test_invalid_digest_and_unhealthy_precondition_do_not_delete(self):
        with self.assertRaises(m.Blocked):
            m.apply(self.root, "", probe=lambda _: None)
        def bad(_):
            raise m.Blocked("unhealthy")
        with self.assertRaisesRegex(m.Blocked, "unhealthy"):
            m.apply(self.root, m.plan(self.root)["approval_digest"], probe=bad)
        self.assertTrue(all((self.r / rev).exists() for rev in self.ids))

    def request(self, **overrides):
        from datetime import datetime, timezone
        payload = {"plan": m.plan(self.root)["approval_digest"],
                   "backup": {"verified_utc": datetime.now(timezone.utc).isoformat(),
                              "source_head": self.ids[-1], "dump_sha256": "c"*64, "media_sha256": "d"*64}}
        payload.update(overrides)
        path = self.root / "retention-request.json"
        path.write_text(m.json.dumps(payload))
        path.chmod(0o600)
        return path, payload

    def test_request_requires_private_regular_root_owned_file(self):
        path, _ = self.request()
        path.chmod(0o644)
        with self.assertRaisesRegex(m.Blocked, "private root-owned"):
            m.consume_request(self.root, probe=lambda _: None)
        path.unlink()
        path.symlink_to(self.data / "keep")
        with self.assertRaises(OSError):
            m.consume_request(self.root, probe=lambda _: None)
        self.assertTrue((self.data / "keep").exists())
        self.assertEqual(len(list(self.r.iterdir())), len(self.ids) + 1)

    @unittest.skipUnless(os.geteuid() == 0, "root-only request")
    def test_optin_single_use_and_backup_binding(self):
        from datetime import datetime, timezone, timedelta
        for kind in ["old", "different", "missing", "digest"]:
            path, j = self.request()
            if kind == "old":
                j["backup"]["verified_utc"] = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
            elif kind == "different":
                j["backup"]["source_head"] = self.ids[-2]
            elif kind == "missing":
                del j["backup"]["media_sha256"]
            else:
                j["plan"] = "f"*64
            path.write_text(m.json.dumps(j))
            with self.assertRaises(m.Blocked):
                m.consume_request(self.root, probe=lambda _: None)
            self.assertFalse(path.exists())
            self.assertTrue(all((self.r / id_).exists() for id_ in self.ids))
        path, _ = self.request()
        m.consume_request(self.root, probe=lambda _: None)
        self.assertFalse(path.exists())
        with self.assertRaises(FileNotFoundError):
            m.consume_request(self.root, probe=lambda _: None)

    @unittest.skipUnless(os.geteuid() == 0, "root-only request")
    def test_actual_updater_optin_dispatch_in_isolation(self):
        # Real --once loop + inherited Linux lock, fake only network/health and root path.
        import subprocess, sys
        updater = P.with_name("altare-update.py").read_text()
        decl = 'ROOT = Path("/opt/covie")'
        self.assertEqual(updater.count(decl), 1)
        main = 'if __name__ == "__main__":'
        self.assertEqual(updater.count(main), 1)
        updater = updater.replace(decl, "ROOT = Path(%r)" % str(self.root)).replace(
            main, 'fetch = lambda path: {"sha": (ROOT/"active-demo").read_text().strip()}\n\n' + main)
        u = self.root / "update.py"
        u.write_text(updater)
        helper = P.read_text().replace(decl, "ROOT = Path(%r)" % str(self.root))
        # Other tests independently exercise real pre/post health stop behavior.
        helper = helper.replace("def health(root):", "def health(root):\n    return  # fixture only")
        (self.root / "release-retention.py").write_text(helper)
        # If resource guard is imported alongside the updater, make package available from read-only source.
        env = dict(os.environ, PYTHONPATH=str(P.parent))
        def run(): return subprocess.run([sys.executable, str(u), "--once"], env=env, capture_output=True, text=True)
        result = run()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(all((self.r / id_).exists() for id_ in self.ids))
        path, _ = self.request()
        result = run()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(path.exists())
        self.assertEqual({p.name for p in self.r.iterdir()}, {*self.ids[-3:], self.untrusted})

if __name__ == "__main__":
    unittest.main()
