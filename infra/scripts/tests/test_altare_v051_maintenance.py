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
        return "f"*64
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


class PublicHealthTest(unittest.TestCase):
    def setUp(self):
        from unittest.mock import Mock
        self.host=object.__new__(m.AltareHost)
        self.host.command=Mock()
        self.health="https://covie.tanbui.io.vn/api/v1/health"
        self.sw="https://covie.tanbui.io.vn/sw.js"
        self.catalog="https://covie.tanbui.io.vn/api/v1/catalog/items?limit=2&lat=10.841&lng=106.83"

    def test_public_get_matches_exact_runbook_and_no_redirect_credentials_or_impersonation(self):
        self.host.command.return_value="200"
        for url in (self.health,self.sw):
            self.assertIs(self.host.http(url),True)
            args=self.host.command.call_args.args[0]
            self.assertEqual(args,["/usr/bin/curl","--disable","--silent","--show-error","--fail",
                "--proto","=https","--max-redirs","0","--max-time","8","--max-filesize",
                str(m.PUBLIC_HEALTH_MAX_BYTES),"--output","/dev/null","--write-out","\n%{http_code}",url])
            self.assertEqual(self.host.command.call_args.kwargs,{"timeout":10})
        self.host.command.return_value='{"items":[]}\n200'
        self.assertEqual(self.host.http(self.catalog,True),{"items":[]})
        args=self.host.command.call_args.args[0]
        self.assertEqual(args[-4:], ["-","--write-out","\n%{http_code}",self.catalog])

    def test_public_rejects_any_non200_redirect_and_wrong_target(self):
        for status in ("301","302","307","308","403","404","500","204","000",""):
            self.host.command.return_value=status
            with self.subTest(status=status),self.assertRaises(m.Hold):
                self.host.http(self.health)
        self.host.command.reset_mock()
        for url,wants_json in (("https://example.com/",False),(self.health+"?extra=1",False),
                               (self.catalog,False),(self.health,True)):
            with self.subTest(url=url,wants_json=wants_json),self.assertRaises(m.Hold):
                self.host.http(url,wants_json)
        self.host.command.assert_not_called()

    def test_public_transport_fail_and_json_shape_bound_fail_closed(self):
        from unittest.mock import patch
        import subprocess
        # Model curl exit 22 (HTTP 403), timeout (28) and overlarge (63),
        # plus process-level timeout; command suppresses all response bodies.
        host=object.__new__(m.AltareHost)
        for rc in (22,28,63):
            with patch.object(m.subprocess,"run",return_value=subprocess.CompletedProcess([],rc,b"secret",b"secret")):
                with self.assertRaises(m.Hold):host.http(self.health)
        with patch.object(m.subprocess,"run",side_effect=subprocess.TimeoutExpired([],10)):
            with self.assertRaises(m.Hold):host.http(self.health)
        for value in ("invalid\n200","{}\n403","200","x"*(m.PUBLIC_HEALTH_MAX_BYTES+1)+"\n200"):
            self.host.command.return_value=value
            with self.assertRaises(m.Hold):self.host.http(self.catalog,True)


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
            m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
        self.assertEqual([],h.trace)
        j=self.fresh()
        h=FakeEnableHost(j,"verify_off")
        with self.assertRaises(m.Hold):
            m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
        self.assertNotIn("insert",h.trace)

    def test_enable_success_only_api_restart_and_auth_proof_checkpoint(self):
        j=self.fresh()
        h=FakeEnableHost(j)
        m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
        self.assertEqual(j.data["phase"],"awaiting-enabled-proof")
        self.assertEqual(h.trace,["verify_off","backup","insert","restart_api","verify_on"])

    def test_enable_failure_restores_exact_flag_not_database(self):
        for fault in ("insert","restart_api","verify_on"):
            j=self.fresh()
            h=FakeEnableHost(j,fault)
            with self.assertRaises(m.Hold):
                m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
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
            m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
        self.assertEqual(j.data["phase"],"hold-enable-recovery-unverified")

    def test_disable_only_for_original_scoped_enable(self):
        j=self.fresh()
        h=FakeEnableHost(j)
        m.run_enable(h,j,{'expires_epoch':4102444800},'e'*64)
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

class HardeningTests(unittest.TestCase):
    def test_exact_ancestry_refuses_divergence_and_wrong_base(self):
        prior,rev="1"*40,"2"*40
        valid={"status":"ahead","base_commit":{"sha":prior},"merge_base_commit":{"sha":prior},
               "ahead_by":3,"behind_by":0}
        m.verify_ancestry_result(valid,prior,rev)
        for bad in ({**valid,"status":"diverged"},{**valid,"behind_by":1},
                    {**valid,"merge_base_commit":{"sha":"3"*40}},{**valid,"ahead_by":0},
                    {**valid,"base_commit":{"sha":"3"*40}}):
            with self.assertRaises(m.Hold):
                m.verify_ancestry_result(bad,prior,rev)

    def test_capability_proof_must_be_after_exact_phase_and_fresh(self):
        import json,tempfile,time
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/"proof.json"
            now=int(time.time())
            proof={"observed_epoch":now,"candidate_revision":"b"*40,"method":"GET",
                   "path":"/api/v1/me/need-requests/composer-capabilities","status":200,
                   "composer_capabilities_enabled":True,"authenticated_basic_composer_verified":True,
                   "read_authorization_checked":True,"no_business_mutations":True}
            with patch.object(m,"verify_evidence"):
                p.write_text(json.dumps(proof))
                m.capability_evidence(p,"x","b"*40,True,now-1)
                with self.assertRaises(m.Hold):
                    m.capability_evidence(p,"x","b"*40,True,now+1)
                for obs in (now-301,now+60):
                    p.write_text(json.dumps({**proof,"observed_epoch":obs}))
                    with self.assertRaises(m.Hold):
                        m.capability_evidence(p,"x","b"*40,True,now-1000)

    def test_post_unpause_checks_exact_active_pair_or_holds(self):
        import tempfile, time
        from unittest.mock import patch
        class Host:
            def __init__(self,root,drift):
                self.hold={"candidate_revision":"c"*40,"launcher_sha256":"d"*64}
                self.launcher=root/"api"
                self.marker=root/"pause-updates"
                self.drift=drift
                self.checked=False
            @contextlib.contextmanager
            def manual_release_lock(self): yield
            def active_v051(self,require_marker=True):
                assert require_marker is False
                self.checked=True
                if self.drift:
                    raise m.Hold("active candidate drift")
            def health_all(self,enabled):
                assert enabled is False
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"logs").mkdir()
            now=int(time.time())
            (root/"logs/demo-update.log").write_bytes((time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime(now+2))+" current "+"c"*40+"\n").encode("ascii"))
            with patch.object(m,"ROOT",root),patch.object(m.time,"time",return_value=now),patch.object(m,"sha_file",return_value="d"*64),patch.object(m.time,"sleep",return_value=None):
                for drift in (False,True):
                    h=Host(root,drift)
                    j=Journal()
                    j.data.update(phase="unpause-intent",enhanced_enabled=False)
                    if drift:
                        with self.assertRaises(m.Hold):
                            m.await_current(h,j)
                        self.assertEqual(j.data["phase"],"hold-post-unpause-drift")
                    else:
                        m.await_current(h,j)
                        self.assertEqual(j.data["phase"],"serving-off")
                    self.assertTrue(h.checked)

    @unittest.skipUnless(sys.platform.startswith("linux"),"Linux host topology fixture")
    def test_service_manifest_and_lock_identity_fail_closed(self):
        import os,tempfile
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            (root/"services").mkdir()
            for name in m.SERVICES:
                command="/opt/covie/"+({"api":"api","webv2":"webserver-v2"}.get(name,name))
                (root/"services"/(name+".ini")).write_text("[program:"+name+"]\ncommand="+command+"\n")
            with patch.object(m,"ROOT",root):
                expected=m.service_manifest()
                self.assertEqual(64,len(expected))
                (root/"services"/"api.ini").write_text("[program:api]\ncommand=/other/api\n")
                with self.assertRaises(m.Hold):
                    m.service_manifest()
            path=root/".release.lock"
            path.write_text("")
            path.chmod(0o600)
            with m.existing_lock(path) as f:
                self.assertGreaterEqual(f.fileno(),0)
            path.chmod(0o644)
            with self.assertRaises(m.Hold):
                with m.existing_lock(path): pass
            link=root/"symlink"
            link.symlink_to(path)
            with self.assertRaises(OSError):
                with m.existing_lock(link): pass


class EmergencyTests(unittest.TestCase):
    class Host:
        def __init__(self,j,fault=None):
            self.j=j
            self.fault=fault
            self.trace=[]
        def step(self,k):
            self.trace.append(k)
            if self.fault==k:
                raise m.Hold("fixture")
        def verify_emergency_target(self,already):
            self.step("existing-pause" if already else "exact-finalized")
        def reserve_emergency_pause(self,p):
            assert self.j.data["phase"]=="emergency-pause-intent"
            self.step("new-pause")
        def refresh_owned_emergency_pause(self):
            self.step("fresh-owned-pause")
        @contextlib.contextmanager
        def manual_release_lock(self):
            self.step("lock")
            yield
        def verify_emergency_paused(self,already): self.step("verify-paused")
        def restore_flag_off(self,prior,new):
            assert self.j.data["phase"]=="emergency-off-intent"
            self.step("restore-exact-flag")

    def sample(self,phase="serving-on"):
        import time
        j=Journal()
        j.data.update(phase=phase,hold_sha256="1"*64,upgrade_sha256="2"*64,
                      enable_sha256="3"*64,candidate_api_sha256="4"*64,
                      candidate_web_tree_sha256="5"*64,enabled_launcher_sha256="6"*64,
                      original_launcher_sha256="7"*64)
        p={k:j.data[k] for k in ("hold_sha256","upgrade_sha256","enable_sha256",
             "candidate_api_sha256","candidate_web_tree_sha256","enabled_launcher_sha256")}
        p.update(expires_epoch=int(time.time())+300,disable_enhanced_writes=True,expected_phase=phase)
        return j,p

    def test_finalized_emergency_reserves_own_pause_and_restores_same_api(self):
        j,p=self.sample()
        h=self.Host(j)
        m.run_emergency_disable(h,j,p,"a"*64)
        self.assertEqual(j.data["phase"],"emergency-awaiting-off-proof")
        self.assertEqual(h.trace,["exact-finalized","new-pause","lock","verify-paused","restore-exact-flag"])

    def test_interrupted_existing_pause_does_not_reserve_another(self):
        j,p=self.sample("awaiting-enabled-proof")
        h=self.Host(j)
        m.run_emergency_disable(h,j,p,"a"*64)
        self.assertNotIn("new-pause",h.trace)
        self.assertEqual(j.data["phase"],"emergency-awaiting-off-proof")

    def test_emergency_expired_or_different_artifact_refuses_before_pause(self):
        for change in ({"expires_epoch":0},{"candidate_api_sha256":"x"*64},{"expected_phase":"other"}):
            j,p=self.sample()
            h=self.Host(j)
            with self.assertRaises(m.Hold):
                m.run_emergency_disable(h,j,{**p,**change},"a"*64)
            self.assertNotIn("new-pause",h.trace)

    def test_emergency_failure_preserves_hold_no_legacy_db_rollback(self):
        j,p=self.sample()
        h=self.Host(j,"restore-exact-flag")
        with self.assertRaises(m.Hold):
            m.run_emergency_disable(h,j,p,"a"*64)
        self.assertEqual(j.data["phase"],"hold-emergency-gate-off-unverified")
        # A new explicit approval, same exact artifact and owned marker, can
        # retry the feature OFF recovery; it MUST refresh the paused heartbeat.
        p["expected_phase"]="hold-emergency-gate-off-unverified"
        h=self.Host(j)
        m.run_emergency_disable(h,j,p,"b"*64)
        self.assertEqual(h.trace,["existing-pause","fresh-owned-pause","lock","verify-paused","restore-exact-flag"])
        self.assertEqual(j.data["phase"],"emergency-awaiting-off-proof")
        self.assertEqual(j.data["emergency_sha256"],"b"*64)

    def test_interrupted_hold_cannot_retry_missing_owned_marker_or_stale_pause(self):
        for phase in ("hold-emergency-gate-off-unverified","emergency-off-intent","emergency-paused","emergency-pause-awaiting-heartbeat"):
            j,p=self.sample(phase)
            h=self.Host(j,"existing-pause")
            with self.assertRaises(m.Hold):
                m.run_emergency_disable(h,j,p,"a"*64)
            self.assertEqual(h.trace,["existing-pause"])
            self.assertEqual(j.data["phase"],phase)
            h=self.Host(j,"fresh-owned-pause")
            with self.assertRaises(m.Hold):
                m.run_emergency_disable(h,j,p,"a"*64)
            self.assertEqual(h.trace,["existing-pause","fresh-owned-pause"])
            self.assertEqual(j.data["phase"],"hold-emergency-gate-off-unverified")


class WorkflowProvenanceTests(unittest.TestCase):
    # Real GitHub default-setup metadata shape. Display name intentionally is not
    # CodeQL. IDs/path/event are from the independently observed existing workflow.
    REV="d8a3f89b055b542a55ec552df6b8e3c6201afd75"
    CI_ID=52483790610
    QL_ID=52483788955

    def run_record(self,kind):
        if kind=="CodeQL":
            return {"id":self.QL_ID,"name":"Push on main","path":"dynamic/github-code-scanning/codeql",
                    "workflow_id":381278173,"event":"dynamic","head_branch":"main","head_sha":self.REV,
                    "status":"completed","conclusion":"success"}
        return {"id":self.CI_ID,"name":"CI","path":".github/workflows/ci.yml",
                "workflow_id":332152809,"event":"push","head_branch":"main","head_sha":self.REV,
                "status":"completed","conclusion":"success"}

    def jobs(self,run_id,names):
        return {"total_count":len(names),"jobs":[{"name":name,"run_id":run_id,"head_sha":self.REV,
                "status":"completed","conclusion":"success"} for name in sorted(names)]}

    def test_actual_dynamic_codeql_with_non_codeql_display_name(self):
        expected=m.verify_workflow_identity(self.run_record("CodeQL"),"CodeQL",self.QL_ID,self.REV,self.CI_ID)
        self.assertEqual(expected,{"Analyze (javascript-typescript)","Analyze (python)","Analyze (java-kotlin)","Analyze (actions)"})
        m.verify_workflow_jobs(self.jobs(self.QL_ID,expected),expected,self.QL_ID,self.REV)

    def test_exact_ci_and_reusable_altare_bundle(self):
        for kind in ("CI","Bundle"):
            expected=m.verify_workflow_identity(self.run_record("CI"),kind,self.CI_ID,self.REV,self.CI_ID)
            self.assertEqual(expected,{"backend","frontend-and-contract","release-security-source","secret-history",
                                       "altare / build","altare / publish"})
            m.verify_workflow_jobs(self.jobs(self.CI_ID,expected),expected,self.CI_ID,self.REV)

    def test_similarly_named_wrong_codeql_wrong_sha_path_or_state_refused(self):
        base=self.run_record("CodeQL")
        for patch in ({"path":".github/workflows/codeql-lookalike.yml","name":"CodeQL"},
                      {"workflow_id":99},{"event":"push"},{"head_sha":"f"*40},{"head_branch":"other"},
                      {"id":1},{"status":"in_progress"},{"conclusion":"failure"}):
            with self.subTest(patch=patch):
                with self.assertRaises(m.Hold):
                    m.verify_workflow_identity({**base,**patch},"CodeQL",self.QL_ID,self.REV,self.CI_ID)

    def test_jobs_must_be_exact_complete_and_successful(self):
        expected=m.CODEQL_JOB_NAMES
        for patch in ({"run_id":1},{"head_sha":"1"*40},{"status":"queued"},{"conclusion":"failure"},
                      {"name":"Analyze (other)"}):
            bad=self.jobs(self.QL_ID,expected)
            bad["jobs"][0].update(patch)
            with self.assertRaises(m.Hold):
                m.verify_workflow_jobs(bad,expected,self.QL_ID,self.REV)
        missing=self.jobs(self.QL_ID,expected)
        missing["jobs"].pop()
        with self.assertRaises(m.Hold):
            m.verify_workflow_jobs(missing,expected,self.QL_ID,self.REV)


class ScopedOffRecoveryTests(unittest.TestCase):
    class API:
        def __init__(self,state,stop_deferred=False,stop_error=False):
            self.host=m.AltareHost.__new__(m.AltareHost)
            self.host.control=Path("fixture-ctl")
            self.host.journal=Journal()
            self.host.journal.data["enabled_launcher_sha256"]="b"*64
            self.state=state
            self.calls=[]
            self.host.api_restart_scope=self.scope
            self.host.command=self.command
            self.host.api_environment=self.environment
            self.stop_deferred=stop_deferred
            self.stop_error=stop_error
            self.env_off=False
        def scope(self,expected_launcher,verify_main):
            assert expected_launcher=="a"*64 and verify_main is False
            return self.state
        def command(self,args,**kwargs):
            action,service=args[1:]
            assert service=="api"
            self.calls.append((action,service))
            if action=="stop":
                if not self.stop_deferred:
                    self.state="STOPPED"
                if self.stop_error:
                    raise m.Hold("synthetic stop refusal")
            elif action=="start":
                assert self.state=="STOPPED"
                self.state="RUNNING"
            else:
                raise AssertionError("Unexpected recovery command")
        def environment(self,enabled):
            assert enabled is False
            if not self.env_off:
                raise m.Hold("runtime OFF not proven")

    def test_transitional_starting_backoff_stop_then_start_only_api(self):
        from unittest.mock import patch
        for state in ("STARTING","BACKOFF","STOPPING"):
            a=self.API(state)
            with patch.object(m.time,"monotonic",side_effect=[0,13]),patch.object(m.time,"sleep"):
                a.host.restart_api_only(recover_off=True,expected_launcher="a"*64)
            self.assertEqual(a.calls,[("stop","api"),("start","api")])

    def test_stop_error_requires_observed_stopped_before_start(self):
        from unittest.mock import patch
        a=self.API("BACKOFF",stop_deferred=True,stop_error=True)
        with patch.object(m.time,"monotonic",side_effect=[0,13]),patch.object(m.time,"sleep"):
            with self.assertRaises(m.Hold):
                a.host.restart_api_only(recover_off=True,expected_launcher="a"*64)
        self.assertEqual(a.calls,[("stop","api")])
        # A nonzero stop response with actual STOPPED is safe to continue.
        a=self.API("BACKOFF",stop_error=True)
        with patch.object(m.time,"monotonic",side_effect=[0,13]),patch.object(m.time,"sleep"):
            a.host.restart_api_only(recover_off=True,expected_launcher="a"*64)
        self.assertEqual(a.calls,[("stop","api"),("start","api")])

    def test_contain_unverified_gate_stops_only_api_not_other_services(self):
        a=self.API("RUNNING",stop_error=True)
        self.assertEqual(a.host.contain_unverified_off("a"*64),"api-stopped")
        self.assertEqual(a.calls,[("stop","api")])
        a=self.API("RUNNING")
        a.env_off=True
        self.assertEqual(a.host.contain_unverified_off("a"*64),"environment-off-health-unverified")
        self.assertEqual(a.calls,[])
        # Even if current process env is OFF, an original-bytes restore failure
        # may leave the known ON launcher ready for the next restart. Force stop.
        a=self.API("RUNNING")
        a.env_off=True
        self.assertEqual(a.host.contain_unverified_off("a"*64,force_stop=True),"api-stopped")
        self.assertEqual(a.calls,[("stop","api")])

    def test_scope_refuses_other_service_drift_or_launcher_drift(self):
        import hashlib
        raw=b"fixture"
        h=m.AltareHost.__new__(m.AltareHost)
        h.launcher=Path("fixture-api")
        h.active_v051=lambda verify_main: None
        h.launcher_bytes=lambda _:raw
        h.ctl_status=lambda:{name:("STOPPED" if name=="webv2" else "RUNNING") for name in m.SERVICES}
        with self.assertRaises(m.Hold):
            h.api_restart_scope(hashlib.sha256(raw).hexdigest(),False)
        h.ctl_status=lambda:{name:"RUNNING" for name in m.SERVICES}
        with self.assertRaises(m.Hold):
            h.api_restart_scope("f"*64,False)

    def test_stale_off_proof_preserves_owned_pause_and_unverified_state(self):
        import json,tempfile,time
        from unittest.mock import patch
        class Host:
            def __init__(self,root):
                self.maintenance=root
                self.marker=root/"pause-updates"
                self.marker.write_text("")
                self.hold={"candidate_revision":"c"*40}
            def marker_owned(self):
                assert self.marker.exists()
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            now=int(time.time())
            h=Host(root)
            j=Journal()
            j.data.update(phase="emergency-awaiting-off-proof", emergency_sha256="1"*64,
                          hold_sha256="2"*64,upgrade_sha256="3"*64,updated_epoch=now)
            p={"emergency_sha256":"1"*64,"hold_sha256":"2"*64,"upgrade_sha256":"3"*64,
               "expected_enhanced_writes_enabled":False,"capability_evidence_sha256":"4"*64,
               "expires_epoch":now+100}
            evidence={"observed_epoch":now-301,"candidate_revision":"c"*40,"method":"GET",
                      "path":"/api/v1/me/need-requests/composer-capabilities","status":200,
                      "composer_capabilities_enabled":False,"authenticated_basic_composer_verified":True,
                      "read_authorization_checked":True,"no_business_mutations":True}
            (root/"capability-evidence.json").write_text(json.dumps(evidence))
            with patch.object(m,"verify_evidence"):
                with self.assertRaises(m.Hold):
                    m.authorize_unpause(h,j,p)
            self.assertTrue(h.marker.exists())
            self.assertEqual(j.data["phase"],"emergency-awaiting-off-proof")


class StaticRouteCacheTests(unittest.TestCase):
    def fixture(self,tmp,name="favicon.ico"):
        import hashlib,json
        root=Path(tmp)
        app=root/".next/server/app"
        app.mkdir(parents=True)
        key=hashlib.sha256(("/"+name+"/route").encode()).hexdigest()
        identity={"owner":{"kind":"APP_ROUTE","sourceRoute":"/"+name+"/route"},
                  "key":"/route-cache/APP_ROUTE/"+key+"/$/"+name,"isFallback":False}
        compiled={"headers":{"content-type":"image/x-icon" if name=="favicon.ico" else "application/manifest+json"},
                  "routeCache":identity,"status":200}
        body=b"STATIC METADATA FIXTURE"
        (app/(name+".body")).write_bytes(body)
        (app/(name+".meta")).write_text(json.dumps(compiled),encoding="utf-8")
        (app/"route.js").write_bytes(b"immutable compiled route")
        before=m.tree_hash(root,allow_route_cache=False)
        cache=root/m.ROUTE_CACHE_PATH/"APP_ROUTE"/key/"$"
        cache.mkdir(parents=True)
        (cache/(name+".body")).write_bytes(body)
        (cache/(name+".meta")).write_text(json.dumps({**compiled,"routeCacheLastModified":1798536000000}),
                                         encoding="utf-8")
        return root,cache,app,before,compiled

    def test_exact_static_metadata_cache_matches_original_immutable_tree(self):
        import tempfile
        for name in ("favicon.ico","manifest.webmanifest"):
            with tempfile.TemporaryDirectory() as tmp:
                root,cache,app,before,compiled=self.fixture(tmp,name)
                self.assertEqual(before,m.tree_hash(root))
                with self.assertRaises(m.Hold):
                    m.tree_hash(root,allow_route_cache=False)

    def test_failed_body_header_owner_or_unexpected_js_not_ignored(self):
        import tempfile,json
        for mode in ("body","meta-status","meta-header","meta-owner","duplicate-meta","js","unknown-directory","wrong-category","wrong-namespace","wrong-prefix"):
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
                root,cache,app,before,compiled=self.fixture(tmp)
                if mode=="body":
                    (cache/"favicon.ico.body").write_bytes(b"Different content")
                elif mode.startswith("meta-"):
                    changed=dict(compiled)
                    if mode=="meta-status": changed["status"]=302
                    if mode=="meta-header": changed["headers"]={"set-cookie":"unexpected"}
                    if mode=="meta-owner": changed["routeCache"]={"owner":{"kind":"APP_ROUTE","sourceRoute":"/unrelated/route"}}
                    (cache/"favicon.ico.meta").write_text(json.dumps({**changed,"routeCacheLastModified":1}))
                elif mode=="duplicate-meta":
                    (cache/"favicon.ico.meta").write_text(json.dumps({**compiled,"routeCacheLastModified":1})[:-1]+',"status":200}')
                elif mode=="js": (cache/"evil.js").write_bytes(b"not allowed")
                elif mode=="unknown-directory": (cache/"extra").mkdir()
                elif mode=="wrong-category": (root/m.ROUTE_CACHE_PATH/"APP_PAGE").mkdir()
                elif mode=="wrong-namespace": (root/m.ROUTE_CACHE_PATH/"APP_ROUTE"/("9"*64)).mkdir()
                else: (cache.parent/"unexpected-prefix").mkdir()
                with self.assertRaises(m.Hold):
                    m.tree_hash(root)


    def test_metadata_type_strict_and_timestamp_js_safe(self):
        import tempfile,json,copy
        for mode in ("false-to-zero","status-float","timestamp-bool","timestamp-negative",
                     "timestamp-overflow","timestamp-float","timestamp-nan","timestamp-infinity","exotic-exponent"):
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
                root,cache,app,before,compiled=self.fixture(tmp)
                actual={**copy.deepcopy(compiled),"routeCacheLastModified":1}
                if mode=="false-to-zero":actual["routeCache"]["isFallback"]=0
                elif mode=="status-float":actual["status"]=200.0
                elif mode=="timestamp-bool":actual["routeCacheLastModified"]=True
                elif mode=="timestamp-negative":actual["routeCacheLastModified"]=-1
                elif mode=="timestamp-overflow":actual["routeCacheLastModified"]=9007199254740992
                elif mode=="timestamp-float":actual["routeCacheLastModified"]=1.0
                elif mode=="timestamp-nan":actual["routeCacheLastModified"]=float("nan")
                elif mode=="timestamp-infinity":actual["routeCacheLastModified"]=float("inf")
                raw=json.dumps(actual)
                if mode=="exotic-exponent":
                    raw=raw.replace('"routeCacheLastModified": 1','"routeCacheLastModified": 1e999')
                (cache/"favicon.ico.meta").write_text(raw,encoding="utf-8")
                with self.assertRaises(m.Hold):
                    m.tree_hash(root)
        with tempfile.TemporaryDirectory() as tmp:
            root,cache,app,before,compiled=self.fixture(tmp)
            for stamp in (0,9007199254740991):
                (cache/"favicon.ico.meta").write_text(json.dumps({**compiled,"routeCacheLastModified":stamp}))
                self.assertEqual(before,m.tree_hash(root))
            wrong=copy.deepcopy(compiled)
            wrong["routeCache"]["isFallback"]=0
            (app/"favicon.ico.meta").write_text(json.dumps(wrong))
            (cache/"favicon.ico.meta").write_text(json.dumps({**wrong,"routeCacheLastModified":1}))
            with self.assertRaises(m.Hold):
                m.tree_hash(root)
    def test_immutable_route_code_still_hashed(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            root,cache,app,before,compiled=self.fixture(tmp)
            (app/"route.js").write_bytes(b"immutable drift")
            self.assertNotEqual(before,m.tree_hash(root))
            (app/"favicon.ico.body").write_bytes(b"compiled body drift")
            with self.assertRaises(m.Hold):
                m.tree_hash(root)

    @unittest.skipUnless(sys.platform.startswith("linux"),"POSIX route-cache mode/link fixture")
    def test_executable_symlink_and_hardlink_are_refused(self):
        import os,tempfile
        for mode in ("exec","symlink","hardlink","symlink-dir"):
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as tmp:
                root,cache,app,before,compiled=self.fixture(tmp)
                body=cache/"favicon.ico.body"
                if mode=="exec": body.chmod(0o755)
                elif mode=="symlink":
                    body.unlink();body.symlink_to(app/"favicon.ico.body")
                elif mode=="hardlink":
                    body.unlink();os.link(app/"favicon.ico.body",body)
                else:
                    (cache/"sub").symlink_to(app,target_is_directory=True)
                with self.assertRaises(m.Hold):
                    m.tree_hash(root)

    def test_ci_archive_refuses_any_runtime_route_cache_even_empty_directory(self):
        import tempfile,tarfile
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"web.tgz"
            with tarfile.open(path,"w:gz") as archive:
                clean=tarfile.TarInfo("./.next/server/app");clean.type=tarfile.DIRTYPE
                archive.addfile(clean)
            m.verify_route_cache_archive(path)
            with tarfile.open(path,"w:gz") as archive:
                dirty=tarfile.TarInfo("./.next/server/route-cache");dirty.type=tarfile.DIRTYPE
                archive.addfile(dirty)
            with self.assertRaises(m.Hold):
                m.verify_route_cache_archive(path)

class BuiltinNotFoundCacheTests(unittest.TestCase):
    def fixture(self,tmp):
        import hashlib,json,shutil
        root=Path(tmp); app=root/".next/server/app"
        key=hashlib.sha256(b"/_not-found/page").hexdigest()
        route={"owner":{"kind":"APP_PAGE","sourceRoute":"/_not-found/page"},
               "key":"/route-cache/APP_PAGE/"+key+"/$/_not-found","isFallback":False}
        data={"status":404,"routeCache":route,"headers":{"x-nextjs-prerender":"1"},
              "prefetchHints":[],"segmentPaths":["/_index","/_tree","/_full","/_not-found/__PAGE__"]}
        # Fixed shape independently taken from the running b240 predecessor's 404
        # warmup, without copying any actual HTML/RSC or private application data.
        names=("_not-found.html","_not-found.rsc","_not-found.meta",
               "_not-found.segments/_index.segment.rsc","_not-found.segments/_tree.segment.rsc",
               "_not-found.segments/_full.segment.rsc","_not-found.segments/_not-found/__PAGE__.segment.rsc")
        for name in names:
            target=app/name;target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(json.dumps(data).encode() if name.endswith(".meta") else (name+" STATIC 404").encode())
        cold=m.tree_hash(root,allow_route_cache=False)
        cache=root/m.ROUTE_CACHE_PATH/"APP_PAGE"/key/"$";shutil.copytree(app,cache)
        (cache/"_not-found.meta").write_text(json.dumps({**data,"routeCacheLastModified":1798556812000}),encoding="utf-8")
        return root,app,cache,cold,data

    def test_exact_static_404_payloads_match_the_cold_immutable_release(self):
        import tempfile
        with tempfile.TemporaryDirectory() as t:
            root,app,cache,cold,data=self.fixture(t)
            self.assertEqual(cold,m.tree_hash(root))
            with self.assertRaises(m.Hold):
                m.tree_hash(root,allow_route_cache=False)
            for p in (app,cache):
                (p/"_not-found.html").write_bytes(b"new compiled and matching cached 404")
            self.assertNotEqual(cold,m.tree_hash(root))

    def test_unexpected_missing_or_ambiguous_404_material_fails(self):
        import tempfile
        for case in ("empty-namespace","other-owner","wrong-prefix","extra-html","extra-dir","extra-segment",
                     "missing-rsc","swapped-segment","changed-html","missing-compiled","oversize","file-as-dir"):
            with self.subTest(case=case),tempfile.TemporaryDirectory() as t:
                root,app,cache,cold,data=self.fixture(t)
                seg=cache/"_not-found.segments"
                if case=="empty-namespace":(cache.parent.parent/"0").mkdir()
                if case=="other-owner":cache.parent.rename(cache.parent.with_name("a"*64))
                if case=="wrong-prefix":cache.rename(cache.with_name("unexpected"))
                if case=="extra-html":(cache/"customer.html").write_bytes(b"x")
                if case=="extra-dir":(cache/"other").mkdir()
                if case=="extra-segment":(seg/"extra.segment.rsc").write_bytes(b"extra")
                if case=="missing-rsc":(cache/"_not-found.rsc").unlink()
                if case=="swapped-segment":(seg/"_index.segment.rsc").write_bytes((seg/"_tree.segment.rsc").read_bytes())
                if case=="changed-html":(cache/"_not-found.html").write_bytes(b"unrelated page")
                if case=="missing-compiled":(app/"_not-found.rsc").unlink()
                if case=="oversize":
                    for p in (app,cache):(p/"_not-found.rsc").write_bytes(b"x"*(1024*1024+1))
                if case=="file-as-dir":
                    import shutil
                    shutil.rmtree(seg);seg.write_bytes(b"not a dir")
                with self.assertRaises((m.Hold,OSError)):
                    m.tree_hash(root)

    def test_404_metadata_requires_exact_keys_types_owner_status_and_payload(self):
        import copy,json,tempfile
        for case in ("extra","missing-hints","wrong-header","wrong-segment","wrong-owner-both","wrong-route-key-both",
                     "status-200-both","status-float-both","fallback-int-both","missing-ts","ts-bool","ts-negative",
                     "ts-overflow","ts-inf","duplicate"):
            with self.subTest(case=case),tempfile.TemporaryDirectory() as t:
                root,app,cache,cold,data=self.fixture(t)
                obj=copy.deepcopy(data)
                if case=="wrong-owner-both":obj["routeCache"]["owner"]["sourceRoute"]="/users/page"
                if case=="wrong-route-key-both":obj["routeCache"]["key"]+="/changed"
                if case=="status-200-both":obj["status"]=200
                if case=="status-float-both":obj["status"]=404.0
                if case=="fallback-int-both":obj["routeCache"]["isFallback"]=0
                if case.endswith("-both"):(app/"_not-found.meta").write_text(json.dumps(obj))
                obj["routeCacheLastModified"]=1
                if case=="extra":obj["arbitrary"]=1
                if case=="missing-hints":del obj["prefetchHints"]
                if case=="wrong-header":obj["headers"]["set-cookie"]="invalid"
                if case=="wrong-segment":obj["segmentPaths"]=[]
                if case=="missing-ts":del obj["routeCacheLastModified"]
                if case=="ts-bool":obj["routeCacheLastModified"]=False
                if case=="ts-negative":obj["routeCacheLastModified"]=-1
                if case=="ts-overflow":obj["routeCacheLastModified"]=2**53
                if case=="ts-inf":obj["routeCacheLastModified"]=float("inf")
                raw=json.dumps(obj)
                if case=="duplicate":raw=raw[:-1]+',"status":404}'
                (cache/"_not-found.meta").write_text(raw,encoding="utf-8")
                with self.assertRaises(m.Hold):m.tree_hash(root)

    @unittest.skipUnless(sys.platform.startswith("linux"),"POSIX mode, link and ancestry checks")
    def test_404_rejects_untrusted_files_and_ancestors_cached_and_compiled(self):
        import os,tempfile
        for case in ("symlink-file","symlink-dir","hardlink","executable","world-writable","writable-compiled-dir"):
            with self.subTest(case=case),tempfile.TemporaryDirectory() as t:
                root,app,cache,cold,data=self.fixture(t)
                target=cache/"_not-found.rsc"
                if case=="symlink-file":
                    target.unlink();target.symlink_to(app/"_not-found.rsc")
                if case=="hardlink":
                    target.unlink();os.link(app/"_not-found.rsc",target)
                if case=="symlink-dir":
                    seg=cache/"_not-found.segments";seg.rename(root/"real-segments");seg.symlink_to(root/"real-segments",target_is_directory=True)
                if case=="executable":target.chmod(0o755)
                if case=="world-writable":target.chmod(0o666)
                if case=="writable-compiled-dir":(app/"_not-found.segments").chmod(0o777)
                with self.assertRaises(m.Hold):m.tree_hash(root)

if __name__=="__main__":
    unittest.main()
