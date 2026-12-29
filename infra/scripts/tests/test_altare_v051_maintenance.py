"""No live hosts, processes, database, auth, network or files in fault fixtures."""
import contextlib
import importlib.util
from pathlib import Path
import sys
import unittest

spec=importlib.util.spec_from_file_location("maint",Path(__file__).parents[1]/"altare-v051-maintenance.py")
m=importlib.util.module_from_spec(spec)
sys.modules[spec.name]=m
spec.loader.exec_module(m)
INITIAL={"version":"50","history_sha256":"a"*64,"business_sha256":"b"*64,"snapshot_sha256":"c"*64}
MIGRATED={**INITIAL,"version":"51","snapshot_sha256":"d"*64}


class Journal:
    def __init__(self):
        self.data={"phase":"paused"}
        self.trace=["paused"]
    def mark(self,phase,**extra):
        self.data.update(phase=phase,**extra)
        self.trace.append(phase)


class FakeHost:
    def __init__(self,j,fault=None,fault_type=m.Hold):
        self.trace=[]
        self.j=j
        self.fault=fault
        self.fault_type=fault_type
        self.locked=False
    def step(self,name):
        self.trace.append(name)
        if self.fault==name:
            raise self.fault_type("simulated")
    def preflight(self): self.step("preflight")
    def stop_updater(self): self.step("stop_updater")
    @contextlib.contextmanager
    def held_locks(self):
        self.step("locks")
        self.locked=True
        try: yield
        finally:
            self.locked=False
            self.trace.append("unlock")
    def verify_locked(self):
        assert self.locked
        self.step("verify_locked")
    def stage_candidate(self):
        assert self.locked
        self.step("stage")
    def quiesce(self):
        assert self.j.data["phase"]=="quiesce-intent"
        self.step("quiesce")
    def inspect_source(self):
        self.step("inspect")
        return INITIAL.copy()
    def backup_and_restore(self,before):
        assert before==INITIAL
        self.step("backup")
        self.step("restore")
        self.step("clone_migrate")
        return {"backup_sha256":"e"*64,"restored_snapshot":INITIAL["snapshot_sha256"]}
    def verify_before_ddl(self,before,proof):
        assert self.locked and before==INITIAL and proof["backup_sha256"]=="e"*64
        self.step("recheck")
    def migrate_source(self,before,proof):
        assert self.locked and self.j.data["phase"]=="live-migration-intent"
        self.step("migrate")
        return MIGRATED.copy()
    def verify_before_promote(self,result):
        assert self.locked and result==MIGRATED
        self.step("recheck_promote")
    def promote(self):
        assert self.locked and self.j.data["phase"]=="promotion-intent"
        self.step("promote")
    def verify_promoted_offline(self):
        self.step("verify_pair")
    def start_candidate_off(self):
        assert self.j.data["phase"]=="ordinary-exposure-intent"
        self.step("start_off")
    def check_candidate_health_off(self): self.step("check_off")
    def record_active(self): self.step("record_active")
    def restart_paused_updater(self):
        assert not self.locked
        self.step("resume_paused")
    def recover_prior_before_ddl(self):
        assert "migrate" not in self.trace
        self.step("recover_prior")
    def hold_after_ddl(self):
        assert "migrate" in self.trace
        self.step("hold_forward")


class ControllerTest(unittest.TestCase):
    def test_dry_run_is_side_effect_free(self):
        self.assertTrue(any("exposure" in step.lower() for step in m.DRY_STEPS))
        self.assertTrue(any("no V050" in step for step in m.DRY_STEPS))

    def test_success_exact_order_and_no_enable(self):
        j=Journal()
        h=FakeHost(j)
        m.run_upgrade(h,j)
        self.assertEqual(j.data["phase"],"awaiting-capability-proof")
        self.assertEqual(h.trace,["preflight","stop_updater","locks","verify_locked","stage","verify_locked",
            "quiesce","inspect","backup","restore","clone_migrate","recheck","migrate","recheck_promote",
            "promote","verify_pair","start_off","check_off","record_active","unlock","resume_paused"])
        self.assertLess(j.trace.index("live-migration-intent"),j.trace.index("v051-verified"))
        self.assertLess(j.trace.index("ordinary-exposure-intent"),j.trace.index("awaiting-capability-proof"))
        self.assertNotIn("enable",h.trace)

    def test_pre_ddl_faults_and_writer_sessions_never_execute_live_migration(self):
        for fault in ("preflight","stop_updater","locks","verify_locked","stage","quiesce","inspect","backup",
                      "restore","clone_migrate","recheck"):
            with self.subTest(fault=fault):
                j=Journal()
                h=FakeHost(j,fault)
                with self.assertRaises(m.Hold):
                    m.run_upgrade(h,j)
                self.assertNotIn("migrate",h.trace)
                self.assertNotIn("promote",h.trace)
                self.assertIn("recover_prior",h.trace)
                self.assertEqual(j.data["phase"],"hold-prior-recovered")

    def test_ddl_failure_or_health_or_flag_failure_never_starts_prior_or_restores_db(self):
        for fault in ("migrate","recheck_promote","promote","verify_pair","start_off","check_off","record_active"):
            with self.subTest(fault=fault):
                j=Journal()
                h=FakeHost(j,fault)
                with self.assertRaises(m.Hold):
                    m.run_upgrade(h,j)
                self.assertNotIn("recover_prior",h.trace)
                self.assertIn("hold_forward",h.trace)
                self.assertEqual(j.data["phase"],"hold-needs-forward-recovery")

    def test_interrupt_before_and_after_ddl_intent(self):
        for fault in ("backup","migrate","start_off"):
            with self.subTest(fault=fault):
                j=Journal()
                h=FakeHost(j,fault,KeyboardInterrupt)
                with self.assertRaises(KeyboardInterrupt):
                    m.run_upgrade(h,j)
                self.assertEqual("recover_prior" in h.trace,fault=="backup")
                self.assertEqual("hold_forward" in h.trace,fault!="backup")

    def test_restart_updater_failure_preserves_verified_candidate(self):
        j=Journal()
        h=FakeHost(j,"resume_paused")
        with self.assertRaises(m.Hold):
            m.run_upgrade(h,j)
        self.assertIn("record_active",h.trace)
        self.assertNotIn("recover_prior",h.trace)
        self.assertNotIn("hold_forward",h.trace)
        self.assertEqual(j.data["phase"],"hold-verified-candidate-updater-review")

    def test_unknown_or_interrupted_state_never_retries(self):
        for phase in ("live-migration-intent","promotion-intent","ordinary-exposure-intent","serving-off"):
            j=Journal()
            j.data["phase"]=phase
            h=FakeHost(j)
            with self.assertRaises(m.Hold):
                m.run_upgrade(h,j)
            self.assertEqual(h.trace,[])

    def test_changed_migration_invariants_fail_before_promotion(self):
        j=Journal()
        h=FakeHost(j)
        def bad(*args):
            h.trace.append("migrate")
            return {**MIGRATED,"business_sha256":"f"*64}
        h.migrate_source=bad
        with self.assertRaises(m.Hold):
            m.run_upgrade(h,j)
        self.assertIn("hold_forward",h.trace)
        self.assertNotIn("promote",h.trace)



class FakeEnableHost:
    def __init__(self,j,fault=None):
        self.trace=[]
        self.j=j
        self.fault=fault
    def step(self,k):
        self.trace.append(k)
        if self.fault==k:
            raise m.Hold("synthetic")
    def verify_enable_preconditions(self,plan): self.step("verify_off")
    def prepare_flag_backup(self):
        self.step("backup")
        return ("a"*64,"b"*64)
    def install_enabled_flag(self,prior,new):
        assert self.j.data["phase"]=="enable-intent"
        self.step("insert")
    def restart_api_only(self): self.step("restart_api")
    def verify_flag_health(self,enabled,expected):
        assert enabled and expected=="b"*64
        self.step("verify_on")
    def restore_flag_off(self,prior,new):
        assert prior=="a"*64 and new=="b"*64
        self.step("restore_off")


class FlagTests(unittest.TestCase):
    def fresh(self):
        j=Journal()
        j.data["phase"]="awaiting-capability-proof"
        return j

    def test_launcher_bytes_only_insert_one_export(self):
        raw=b'#!/bin/bash\nexport DB_PASSWORD="synthetic-fixture"\nexec /usr/bin/java -jar app.jar\n'
        expected=b'#!/bin/bash\nexport DB_PASSWORD="synthetic-fixture"\n'+m.FLAG_LINE+b'exec /usr/bin/java -jar app.jar\n'
        self.assertEqual(expected,m.patch_launcher(raw))
        self.assertEqual(raw,expected.replace(m.FLAG_LINE,b'',1))

    def test_launcher_refuses_ambiguous_or_already_enabled(self):
        for raw in (
            b'#!/bin/bash\r\nexec java -jar app.jar\r\n',
            b'#!/bin/bash\nexport COVIE_NEED_COMPOSER_WRITES_ENABLED=false\nexec java -jar app.jar\n',
            b'#!/bin/bash\njava -jar one.jar\nexec java -jar two.jar\n',
            b'#!/bin/bash\n  exec java -jar app.jar\n',
            b'#!/bin/bash\nfoo \\\nexec java -jar app.jar\n',
            b'#!/bin/bash\nexec java -jar app.jar\necho after\n',
            b'#!/usr/bin/python3\nexec java -jar app.jar\n',
        ):
            with self.subTest(raw=raw):
                with self.assertRaises(m.Hold):
                    m.patch_launcher(raw)

    def test_enable_requires_off_stage_and_proofs(self):
        j=Journal()
        h=FakeEnableHost(j)
        with self.assertRaises(m.Hold):
            m.run_enable(h,j,{},'e'*64)
        self.assertEqual([],h.trace)
        j=self.fresh()
        h=FakeEnableHost(j,"verify_off")
        with self.assertRaises(m.Hold):
            m.run_enable(h,j,{},'e'*64)
        self.assertNotIn("insert",h.trace)

    def test_enable_success_only_api_restart_and_auth_proof_checkpoint(self):
        j=self.fresh()
        h=FakeEnableHost(j)
        m.run_enable(h,j,{},'e'*64)
        self.assertEqual(j.data["phase"],"awaiting-enabled-proof")
        self.assertEqual(h.trace,["verify_off","backup","insert","restart_api","verify_on"])

    def test_enable_failure_restores_exact_flag_not_database(self):
        for fault in ("insert","restart_api","verify_on"):
            j=self.fresh()
            h=FakeEnableHost(j,fault)
            with self.assertRaises(m.Hold):
                m.run_enable(h,j,{},'e'*64)
            self.assertIn("restore_off",h.trace)
            self.assertTrue(j.data["enable_reverted"])
            self.assertEqual(j.data["phase"],"awaiting-capability-proof")

    def test_unverified_rollback_holds(self):
        j=self.fresh()
        h=FakeEnableHost(j,"verify_on")
        def failrestore(*args):
            raise m.Hold("restore failed")
        h.restore_flag_off=failrestore
        with self.assertRaises(m.Hold):
            m.run_enable(h,j,{},'e'*64)
        self.assertEqual(j.data["phase"],"hold-enable-recovery-unverified")

    def test_disable_only_for_original_scoped_enable(self):
        j=self.fresh()
        h=FakeEnableHost(j)
        m.run_enable(h,j,{},'e'*64)
        with self.assertRaises(m.Hold):
            m.run_disable(h,j,'f'*64)
        m.run_disable(h,j,'e'*64)
        self.assertEqual(j.data["phase"],"awaiting-capability-proof")
        self.assertIn("restore_off",h.trace)

    def test_actual_runtime_gate_rejects_other_flag(self):
        from unittest.mock import patch
        h=m.AltareHost.__new__(m.AltareHost)
        h.control=Path("fixture-ctl")
        h.command=lambda *a,**k:"99"
        data=b"DB_URL=jdbc:postgresql://127.0.0.1:5433/covie_demo\0DB_USERNAME=fake\0DB_PASSWORD=fake\0"+m.FLAG_KEY+b"=true\0"
        with patch.object(Path,"read_bytes",return_value=data):
            with self.assertRaises(m.Hold):
                h.api_environment(False)
            self.assertEqual({"DB_URL","DB_USERNAME","DB_PASSWORD"},set(h.api_environment(True)))

    def test_actual_db_client_guard_and_offline_evidence_parser(self):
        h=m.AltareHost.__new__(m.AltareHost)
        h.query=lambda *a,**k:"1"
        with self.assertRaises(m.Hold):
            h.no_clients()
        h.bundle=Path("fixture")
        h.command=lambda *a,**k:"version=50\nhistory_sha256=wrong"
        with self.assertRaises(m.Hold):
            h.offline("inspect",{},"fixture")
        def inspect_command(args,env,timeout):
            self.assertIn("-Duser.timezone=UTC",args)
            self.assertNotIn("COVIE_V051_OPERATOR_CONFIRM",env)
            return "\n".join(f"{k}={v}" for k,v in INITIAL.items())
        h.command=inspect_command
        self.assertEqual(INITIAL,h.offline("inspect",{},"fixture"))


class DurableCheckpointTests(unittest.TestCase):
    @unittest.skipUnless(sys.platform.startswith("linux"),"Linux operator filesystem contract")
    def test_durable_intent_reopen_and_no_resume(self):
        import os
        import tempfile
        with tempfile.TemporaryDirectory(prefix="covie-v051-fixture-") as tmp:
            path=Path(tmp)/"state.json"
            j=m.Journal(path,{"phase":"paused","hold_sha256":"a"*64})
            j.mark("live-migration-intent",backup_sha256="b"*64)
            self.assertEqual(path.stat().st_mode & 0o777,0o600)
            recovered=m.Journal(path)
            self.assertEqual(recovered.data["phase"],"live-migration-intent")
            self.assertEqual(recovered.data["backup_sha256"],"b"*64)
            h=FakeHost(recovered)
            with self.assertRaises(m.Hold):
                m.run_upgrade(h,recovered)
            self.assertEqual(h.trace,[])
            with self.assertRaises(m.Hold):
                m.Journal(path,{"phase":"paused"})
            self.assertFalse((Path(tmp)/"state.json.new").exists())
if __name__=="__main__":
    unittest.main()
