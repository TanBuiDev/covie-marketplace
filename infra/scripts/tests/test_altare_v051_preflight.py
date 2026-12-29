"""Synthetic archive fixtures only; no shell, network, actual database or host."""
import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest
import zipfile
from dataclasses import replace

spec = importlib.util.spec_from_file_location("v051", Path(__file__).parents[1] / "altare-v051-preflight.py")
gate = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = gate
spec.loader.exec_module(gate)
SQL_FILE = Path(__file__).parents[3] / "apps/api/src/main/resources/db/migration/future/V051__need_composer.sql"


class GateTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="covie-v051-fixture-")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.active = self.root / "active.jar"
        self.bundle = self.root / "bundle"
        self.bundle.mkdir()
        self.old = {
            root + f"V{n:03d}__fixture.sql": b"fixture"
            for root in gate.ROOTS for n in range(1, 41)
        }
        self.old.update({gate.ROOTS[0] + f"future/V{n:03d}__fixture.sql": b"future"
                         for n in range(41, 51)})
        self.old[gate.ROOTS[1] + "V022__fixture.sql.conf"] = b"executeInTransaction=false\n"
        self.new = {**self.old, gate.SQL: SQL_FILE.read_bytes().replace(b"\r\n", b"\n"),
                    gate.CLASS: b"fixture class"}
        self.jar(self.active, self.old)
        self.jar(self.bundle / "api.jar", self.new)
        (self.bundle / "web.tgz").write_bytes(b"fixture")
        self.refresh()

    @staticmethod
    def jar(path, entries):
        with zipfile.ZipFile(path, "w") as z:
            for name, content in entries.items():
                z.writestr(name, content)

    def refresh(self):
        self.pair = gate.ArtifactPair("1"*40, "2"*40, gate.sha(self.active),
                                      gate.sha(self.bundle/"api.jar"),gate.sha(self.bundle/"web.tgz"))
        (self.bundle / "SHA256SUMS").write_text(
            self.pair.candidate_jar + "  api.jar\n" + self.pair.candidate_web + "  web.tgz\n", encoding="ascii")

    def check(self):
        return gate.check_bundle(self.active,self.bundle,self.pair.prior_revision,self.pair)

    def mutate_candidate(self, entries, refresh=True):
        self.jar(self.bundle/"api.jar",entries)
        if refresh:
            self.refresh()

    def test_exact_valid_source_and_candidate(self):
        self.assertEqual("artifact-preflight-only",self.check()["status"])
        self.assertEqual(gate.SQL_SHA,self.check()["v051_sha256"])

    def test_changed_prior_companion_rejected(self):
        changed = dict(self.new)
        changed[gate.ROOTS[1]+"V022__fixture.sql.conf"] = b"executeInTransaction=true"
        self.mutate_candidate(changed)
        with self.assertRaises(gate.Hold):
            self.check()

    def test_extra_or_changed_migration_rejected(self):
        for mutated in (
            {**self.new, gate.ROOTS[0]+"future/V052__not_approved.sql": b"extra"},
            {**self.new,gate.SQL:b"modified"},
            {**self.new,gate.ROOTS[0]+"V001__fixture.sql":b"modified"},
        ):
            self.mutate_candidate(mutated)
            with self.assertRaises(gate.Hold):
                self.check()

    def test_candidate_without_migrator_rejected(self):
        mutated=dict(self.new)
        del mutated[gate.CLASS]
        self.mutate_candidate(mutated)
        with self.assertRaises(gate.Hold):
            self.check()

    def test_unverified_bundle_or_stale_baseline_rejected(self):
        self.mutate_candidate({**self.new,"BOOT-INF/classes/dummy":b"changed"},False)
        with self.assertRaises(gate.Hold):
            self.check()
        self.refresh()
        with self.assertRaises(gate.Hold):
            gate.check_bundle(self.active,self.bundle,"9"*40,self.pair)
        with self.assertRaises(gate.Hold):
            gate.check_bundle(self.active,self.bundle,self.pair.prior_revision,replace(self.pair,prior_jar="9"*64))

    def test_partial_previous_release_rejected(self):
        (self.bundle / "prior.jar").write_bytes(b"not pristine")
        with self.assertRaises(gate.Hold):
            self.check()

    def test_duplicate_and_path_escape_rejected(self):
        changed=dict(self.new)
        changed[gate.ROOTS[0]+"../not-approved.sql"]=b"unexpected"
        self.mutate_candidate(changed)
        with self.assertRaises(gate.Hold):
            self.check()
        self.mutate_candidate(self.new)
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore",UserWarning)
            with zipfile.ZipFile(self.bundle/"api.jar","a") as jar:
                jar.writestr(gate.SQL,b"duplicate")
        self.refresh()
        with self.assertRaises(gate.Hold):
            self.check()

    def test_recovery_never_restores_database_after_exposure(self):
        self.assertEqual("verify-original-v050-pair-and-resume",gate.recovery_action(50,False,False,False,False))
        self.assertEqual("hold-affected-paths-and-forward-fix",gate.recovery_action(51,True,False,False,True))
        self.assertEqual("hold-affected-paths-and-forward-fix",gate.recovery_action(51,False,None,False,True))
        self.assertEqual("keep-v051-aware-api-writes-off",gate.recovery_action(51,True,True,True,True))
        self.assertEqual("hold-inspect-history-and-keep-writers-fenced",gate.recovery_action(None,None,None,False,True))


if __name__ == "__main__":
    unittest.main()
