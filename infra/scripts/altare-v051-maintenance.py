#!/usr/bin/env python3
"""One-time V051 maintenance controller. Separate from normal updater. Linux Altare only.

Dry run never touches /opt/covie. Live commands require explicit approved plan
hash, approved private quota source, correct root-owned evidence and verified
candidate. No automatic DB restore or legacy binary rollback after DDL begins.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import shutil
import stat
import subprocess
import sys
import tarfile
import time
import urllib.request

ROOT = Path("/opt/covie")
JAR = "covie-api-0.1.0-SNAPSHOT.jar"
SERVICES = {"api", "webv2", "db", "redis", "store", "edge", "demo-update", "demo-monitor"}
DATA_SERVICES = SERVICES - {"api", "webv2", "demo-update"}
PG = Path("/usr/lib/postgresql/18/bin")
REV = re.compile(r"[a-f0-9]{40}")
DIGEST = re.compile(r"[a-f0-9]{64}")
HEARTBEAT = re.compile(r"^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) paused$", re.M)
# Exact existing public release.sh probes; regular curl TLS GET, no browser
# impersonation, credentials, redirects, or Cloudflare policy changes.
PUBLIC_HEALTH_PROBES = {
    "https://covie.tanbui.io.vn/api/v1/health": False,
    "https://covie.tanbui.io.vn/sw.js": False,
    "https://covie.tanbui.io.vn/api/v1/catalog/items?limit=2&lat=10.841&lng=106.83": True,
}
PUBLIC_HEALTH_MAX_BYTES = 1024*1024
DRY_STEPS = [
    "Verify explicit approved hold plan; reserve owned pause marker before main publication.",
    "Wait for a fresh updater paused heartbeat. No pending release or retention.",
    "Verify CI artifact plan, exact active lineage and independent digests.",
    "Stop only updater, acquire update then release lock, repeat baseline and quota checks.",
    "Stage candidate assets safely; quiesce API/web and verify zero other DB clients.",
    "Inspect V050 snapshot, custom dump + SHA, restore into private disposable PG18 copy.",
    "Apply exactly V051 on the restored copy; verify history/business unchanged and source unchanged.",
    "Recheck approval, locks, quota, writer quiescence, snapshot and digest before live migration.",
    "Journal irreversible DDL intent, run offline V051 migrator, verify exact preserved data.",
    "Journal promotion, place exact verified candidate API/web pair, keep enhanced writes OFF.",
    "Journal exposure before starting API/web; verify real health and running flag OFF.",
    "Keep updater paused until authenticated capability/basic composer evidence.",
    "Optional exact approved enable: atomically insert only the composer flag, restart API, verify ON; rollback flag OFF on failure.",
    "Finalize only matching authenticated GET proof and healthy exact V051 artifact; verify fresh current heartbeat.",
    "On uncertainty after DDL intent: keep deliberate pause, no V050 or snapshot restore.",
]


class Hold(Exception):
    pass


def require(ok, explanation):
    if not ok:
        raise Hold(explanation)


def sha_file(path):
    require(path.is_file() and not path.is_symlink(), "Expected regular immutable file missing.")
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()



def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    sys.modules[name] = m
    spec.loader.exec_module(m)
    return m


def check_hash(value):
    require(isinstance(value, str) and DIGEST.fullmatch(value), "Expected exact SHA-256.")


def private(path, directory=False):
    mode = path.lstat()
    require(mode.st_uid == os.geteuid() and (mode.st_mode & 0o077) == 0 and
            (stat.S_ISDIR(mode.st_mode) if directory else stat.S_ISREG(mode.st_mode)),
            "Expected owner-only private regular material.")


def load_approval(path, expected, keys, allow_expired=False):
    private(path)
    check_hash(expected)
    require(path.stat().st_size <= 16384 and sha_file(path) == expected, "Approval file changed.")
    obj = json.loads(path.read_text(encoding="utf-8"))
    require(isinstance(obj, dict) and set(obj) == keys, "Unexpected approval fields.")
    require(type(obj["expires_epoch"]) is int and (allow_expired or time.time() < obj["expires_epoch"]),
            "Approval expired.")
    return obj


def sync_dir(path):
    dfd=os.open(path,os.O_DIRECTORY)
    try:
        os.fsync(dfd)
    finally:
        os.close(dfd)


def sync_file(path):
    with path.open("rb") as inp:
        os.fsync(inp.fileno())


def sync_tree(root):
    directories=[root]
    for path in root.rglob("*"):
        if path.is_symlink():
            continue
        if path.is_dir():
            directories.append(path)
        elif path.is_file():
            sync_file(path)
        else:
            raise Hold("Unexpected staged web material.")
    for directory in sorted(directories,key=lambda p:len(p.parts),reverse=True):
        sync_dir(directory)

def persist(path, value):
    """Atomic and durable owner-only evidence. No credentials or private rows."""
    new = path.with_name(path.name + ".new")
    fd = os.open(new, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(value, f, sort_keys=True)
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(new, path)
        dfd = os.open(path.parent, os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)
    finally:
        if new.exists() and not new.is_symlink():
            # Only this just-created staging file; never remove a previous divergent file.
            new.unlink()


ROUTE_CACHE_PATH=".next/server/route-cache"
# These two routes are the actual static metadata-route outputs in CoVie.
# robots/sitemap are force-dynamic; APP_PAGE, PAGES and other runtime paths
# are not covered by this narrowly reviewed exception.
ROUTE_CACHE_ROUTES={hashlib.sha256(("/"+name+"/route").encode()).hexdigest():name
                    for name in ("favicon.ico","manifest.webmanifest")}


def route_cache_path(name):
    return name==ROUTE_CACHE_PATH or name.startswith(ROUTE_CACHE_PATH+"/")


def verify_route_cache_archive(path):
    """The approved CI artifact must start without any runtime route-cache."""
    count=0
    with tarfile.open(path,"r|gz") as archive:
        for member in archive:
            count+=1
            require(count<=50000,"Unexpected archive member count.")
            p=PurePosixPath(member.name)
            require(not p.is_absolute() and ".." not in p.parts and "\\" not in member.name,
                    "Ambiguous web archive path.")
            require(not route_cache_path(p.as_posix()),"CI web archive contains runtime route-cache material.")


def cache_directory(path):
    st=path.lstat()
    require(stat.S_ISDIR(st.st_mode) and not path.is_symlink()
            and (os.name!="posix" or (st.st_uid==os.geteuid() and st.st_mode&0o022==0)),
            "Unexpected route-cache directory type or permissions.")


def cache_file(path,max_size):
    st=path.lstat()
    require(stat.S_ISREG(st.st_mode) and not path.is_symlink() and st.st_nlink==1
            and st.st_mode&0o111==0 and st.st_size<=max_size
            and (os.name!="posix" or (st.st_uid==os.geteuid() and st.st_mode&0o022==0)),
            "Unexpected route-cache file type, mode or size.")


def route_cache_json(path):
    def unique(pairs):
        obj={}
        for key,value in pairs:
            require(key not in obj,"Duplicate runtime metadata key.")
            obj[key]=value
        return obj
    def invalid_constant(_):
        raise Hold("Nonfinite runtime metadata number.")
    try:
        return json.loads(path.read_bytes(),object_pairs_hook=unique,parse_constant=invalid_constant)
    except (UnicodeError,ValueError):
        raise Hold("Malformed runtime route-cache metadata.") from None


def canonical_route_json(value):
    try:
        # Canonical serialized comparison preserves JSON types; Python equality
        # alone incorrectly treats false == 0, true == 1, and 200 == 200.0.
        return json.dumps(value,sort_keys=True,separators=(",",":"),allow_nan=False)
    except (ValueError,TypeError):
        raise Hold("Unsupported runtime metadata JSON value.") from None

# A built-in static 404 is the only reviewed APP_PAGE. Next materializes this
# exact subtree on the first not-found request. Dynamic/other error pages,
# partial trees and user-controlled cache keys remain ineligible.
_NOT_FOUND_NS=hashlib.sha256(b"/_not-found/page").hexdigest()
_NOT_FOUND_FILES={
    "_not-found.html", "_not-found.meta", "_not-found.rsc",
    "_not-found.segments/_full.segment.rsc", "_not-found.segments/_index.segment.rsc",
    "_not-found.segments/_tree.segment.rsc", "_not-found.segments/_not-found/__PAGE__.segment.rsc",
}


def validate_not_found_page_cache(root,category):
    def exact_children(directory,expected):
        cache_directory(directory)
        # Fixed, bounded tree; stop on any unexpected member.
        seen=set()
        for item in directory.iterdir():
            require(item.name in expected,"Unreviewed static 404 cache member.")
            seen.add(item.name)
        require(seen==expected,"Incomplete static 404 cache tree.")

    exact_children(category,{_NOT_FOUND_NS})
    namespace=category/_NOT_FOUND_NS
    exact_children(namespace,{"$"})
    cache=namespace/"$"
    exact_children(cache,{"_not-found.html","_not-found.meta","_not-found.rsc","_not-found.segments"})
    for prefix,expected in (
        ("_not-found.segments",{"_full.segment.rsc","_index.segment.rsc","_tree.segment.rsc","_not-found"}),
        ("_not-found.segments/_not-found",{"__PAGE__.segment.rsc"}),
    ):
        exact_children(cache/prefix,expected)
    app=root/".next/server/app"
    for parent in (app,app/"_not-found.segments",app/"_not-found.segments/_not-found"):
        cache_directory(parent)
    for name in sorted(_NOT_FOUND_FILES):
        actual=cache/name
        compiled=app/name
        is_meta=name=="_not-found.meta"
        cap=64*1024 if is_meta else 1024*1024
        cache_file(actual,cap)
        cache_file(compiled,cap)
        if not is_meta:
            require(actual.stat().st_size==compiled.stat().st_size and sha_file(actual)==sha_file(compiled),
                    "Static 404 payload differs from its exact compiled counterpart.")
            continue
        src=route_cache_json(compiled)
        copy=route_cache_json(actual)
        route={"owner":{"kind":"APP_PAGE","sourceRoute":"/_not-found/page"},
               "key":"/route-cache/APP_PAGE/"+_NOT_FOUND_NS+"/$/_not-found","isFallback":False}
        require(isinstance(src,dict) and set(src)=={"headers","prefetchHints","routeCache","segmentPaths","status"}
                and type(src["status"]) is int and src["status"]==404
                and canonical_route_json(src["routeCache"])==canonical_route_json(route)
                and isinstance(copy,dict) and set(copy)==set(src)|{"routeCacheLastModified"}
                and type(copy["routeCacheLastModified"]) is int
                and 0<=copy["routeCacheLastModified"]<=9007199254740991
                and canonical_route_json({k:v for k,v in copy.items() if k!="routeCacheLastModified"})
                ==canonical_route_json(src),
                "Cached 404 metadata differs from immutable compiled page.")


def validate_static_route_cache(root,allow_route_cache):
    """Permit only exact copies of reviewed static metadata-route artifacts.

    Next 16.4.5 migrates legacy static APP_ROUTE body/meta into route-cache
    on first access, as well as the reviewed built-in 404 APP_PAGE. Runtime
    payloads and all metadata except the generated timestamp
    must match the immutable compiled artifact. Every compiled file stays
    in the web fingerprint; this does NOT permit arbitrary response caches.
    """
    cache=root/ROUTE_CACHE_PATH
    if not os.path.lexists(cache):
        return
    require(allow_route_cache,"Unstarted candidate contains runtime route-cache.")
    for parent in (root/".next",root/".next/server",cache):
        cache_directory(parent)
    for category in cache.iterdir():
        if category.name=="APP_PAGE":
            validate_not_found_page_cache(root,category)
            continue
        require(category.name=="APP_ROUTE","Unreviewed runtime cache category.")
        cache_directory(category)
        for namespace in category.iterdir():
            name=ROUTE_CACHE_ROUTES.get(namespace.name)
            require(name is not None,"Unexpected runtime route-cache namespace.")
            cache_directory(namespace)
            for prefix in namespace.iterdir():
                require(prefix.name=="$","Unexpected runtime route-cache path.")
                cache_directory(prefix)
                for runtime in prefix.iterdir():
                    require(runtime.name in {name+".body",name+".meta"},
                            "Unexpected runtime route-cache file.")
                    suffix=runtime.suffix
                    cap=1024*1024 if suffix==".body" else 64*1024
                    cache_file(runtime,cap)
                    compiled=root/".next/server/app"/runtime.name
                    cache_file(compiled,cap)
                    if suffix==".body":
                        require(sha_file(runtime)==sha_file(compiled),
                                "Cached body differs from immutable compiled metadata route.")
                    else:
                        actual=route_cache_json(runtime)
                        original=route_cache_json(compiled)
                        route={"owner":{"kind":"APP_ROUTE","sourceRoute":"/"+name+"/route"},
                               "key":"/route-cache/APP_ROUTE/"+namespace.name+"/$/"+name,
                               "isFallback":False}
                        require(isinstance(original,dict) and set(original)=={"headers","routeCache","status"}
                                and canonical_route_json(original["routeCache"])==canonical_route_json(route)
                                and type(original["status"]) is int and original["status"]==200
                                and isinstance(actual,dict) and set(actual)==set(original)|{"routeCacheLastModified"}
                                and type(actual["routeCacheLastModified"]) is int
                                and 0<=actual["routeCacheLastModified"]<=9007199254740991
                                and canonical_route_json({k:v for k,v in actual.items() if k!="routeCacheLastModified"})
                                ==canonical_route_json(original),
                                "Cached metadata differs from immutable compiled metadata route.")

def tree_hash(root,allow_route_cache=True):
    """Fingerprint full prior/candidate web tree, excluding Next's runtime cache only."""
    require(root.is_dir() and not root.is_symlink(), "Web tree is absent or ambiguous.")
    validate_static_route_cache(root,allow_route_cache)
    h = hashlib.sha256()
    for p in sorted(root.rglob("*"), key=lambda p: p.relative_to(root).as_posix()):
        rel = p.relative_to(root).as_posix()
        if rel == ".next/cache" or rel.startswith(".next/cache/") or route_cache_path(rel):
            continue
        if p.is_symlink():
            link = os.readlink(p)
            require(not os.path.isabs(link) and (p.parent / link).resolve().is_relative_to(root.resolve()),
                    "Unexpected external web symlink.")
            digest = "L:" + link
        elif p.is_dir():
            digest = "D"
        elif p.is_file():
            digest = "F:" + sha_file(p)
        else:
            raise Hold("Unexpected web tree material.")
        h.update((rel + "\0" + digest + "\n").encode())
    validate_static_route_cache(root,allow_route_cache)
    return h.hexdigest()


class Journal:
    def __init__(self, path, payload=None):
        self.path = path
        if payload is not None:
            require(not path.exists(), "Existing maintenance state requires review.")
            self.data = payload
            persist(path, payload)
        else:
            private(path)
            self.data = json.loads(path.read_text(encoding="utf-8"))

    def mark(self, phase, **extra):
        self.data.update(extra)
        self.data.update(phase=phase, updated_epoch=int(time.time()))
        persist(self.path, self.data)


# Pure operation sequencing: the production host adapter below is not used by fault tests.
# The durable journal is committed BEFORE any ambiguous irreversible action.
def run_upgrade(host, journal):
    require(journal.data["phase"] == "paused", "Require reviewed pre-publication pause.")
    irreversible = False
    verified_serving = False
    try:
        host.preflight()
        journal.mark("updater-stop-intent")
        host.stop_updater()
        with host.held_locks():
            host.verify_locked()
            staged_web=host.stage_candidate()
            check_hash(staged_web)
            journal.mark("candidate-staged",candidate_web_tree_sha256=staged_web)
            host.verify_locked()
            journal.mark("quiesce-intent")
            host.quiesce()
            journal.mark("quiesced")
            initial = host.inspect_source()
            journal.mark("source-inspected", baseline_snapshot=initial["snapshot_sha256"])
            proof = host.backup_and_restore(initial)
            journal.mark("backup-restored", backup_sha256=proof["backup_sha256"],
                         restored_snapshot=proof["restored_snapshot"])
            host.verify_before_ddl(initial, proof)
            journal.mark("live-migration-intent")
            irreversible = True
            migrated = host.migrate_source(initial, proof)
            require(migrated["version"] == "51" and migrated["history_sha256"] == initial["history_sha256"]
                    and migrated["business_sha256"] == initial["business_sha256"], "Migration invariants differ.")
            journal.mark("v051-verified", migrated_snapshot=migrated["snapshot_sha256"])
            host.verify_before_promote(migrated)
            journal.mark("promotion-intent")
            host.promote()
            journal.mark("promoted")
            host.verify_promoted_offline()
            journal.mark("ordinary-exposure-intent")
            host.start_candidate_off()
            host.check_candidate_health_off()
            host.record_active()
            journal.mark("awaiting-capability-proof")
            verified_serving = True
        host.restart_paused_updater()
    except BaseException:
        # A process crash leaving *_intent is handled exactly like uncertainty. The
        # next operator must inspect, never infer safety from an old active marker.
        if verified_serving:
            journal.mark("hold-verified-candidate-updater-review")
        elif irreversible:
            try:
                host.hold_after_ddl()
            finally:
                journal.mark("hold-needs-forward-recovery")
        else:
            # The ONLY automatic old-app recovery is before any live DDL invocation.
            try:
                host.recover_prior_before_ddl()
                journal.mark("hold-prior-recovered")
            except BaseException:
                journal.mark("hold-prior-recovery-unverified")
        raise


HOLD_KEYS = {"expires_epoch", "prior_revision", "candidate_revision", "prior_api_sha256",
             "prior_web_tree_sha256", "launcher_sha256", "supervisor_sha256", "space_helper_sha256", "ctl_sha256", "updater_sha256", "release_guard_sha256", "web_launcher_sha256", "edge_config_sha256", "https_config_sha256", "public_config_sha256", "service_manifest_sha256", "expected_web_trust_forwarded_ip", "controller_sha256", "preflight_sha256"}
UPGRADE_KEYS = {"expires_epoch", "hold_sha256", "candidate_api_sha256", "candidate_web_sha256",
                "ci_provenance_sha256", "reviewed_clone_procedure_sha256", "dispose_rehearsal_clone", "exclusive_db_writer_window_approved", "backup_retain_until_epoch", "private_backup_only"}
FINAL_KEYS = {"expires_epoch", "hold_sha256", "upgrade_sha256", "capability_evidence_sha256", "expected_enhanced_writes_enabled"}


FLAG_KEY = b"COVIE_NEED_COMPOSER_WRITES_ENABLED"
FLAG_LINE = b"export " + FLAG_KEY + b"=true\n"
ENABLE_KEYS = {"expires_epoch","hold_sha256","upgrade_sha256","off_evidence_sha256","enable_enhanced_writes"}


def patch_launcher(raw):
    """One unambiguous insertion into the exact reviewed Altare launcher."""
    require(b"\r" not in raw and raw.endswith(b"\n") and FLAG_KEY not in raw,
            "Launcher flag already present or unsupported newline.")
    lines=raw.splitlines(keepends=True)
    require(lines[0].strip() in (b"#!/bin/bash",b"#!/bin/sh",b"#!/usr/bin/env bash"),
            "Unsupported launcher shell.")
    hits=[i for i,line in enumerate(lines) if re.search(rb"\bjava\b[^\n]*\s-jar\s",line)]
    require(len(hits)==1,"Ambiguous launcher Java invocation.")
    i=hits[0]
    require(i>0 and lines[i].startswith(b"exec ") and not lines[i-1].rstrip().endswith(b"\\")
            and all(not line.strip() for line in lines[i+1:]),"Unsupported launcher insertion point.")
    return b"".join(lines[:i]+[FLAG_LINE]+lines[i:])


def capability_evidence(path,digest,revision,enabled,phase_epoch):
    verify_evidence(path,digest)
    e=json.loads(path.read_text())
    require(type(e.get("observed_epoch")) is int and phase_epoch<=e["observed_epoch"]<=time.time()
            and time.time()-e["observed_epoch"]<=300 and
            e.get("candidate_revision")==revision and e.get("method")=="GET"
            and e.get("path")=="/api/v1/me/need-requests/composer-capabilities"
            and e.get("status")==200 and e.get("composer_capabilities_enabled") is enabled
            and e.get("authenticated_basic_composer_verified") is True
            and e.get("read_authorization_checked") is True
            and e.get("no_business_mutations") is True,"Authenticated capability proof missing or differs.")
    return e


def run_enable(host,journal,plan,approval_sha):
    require(journal.data["phase"]=="awaiting-capability-proof","Need verified V051 serving OFF first.")
    host.verify_enable_preconditions(plan)
    prior_hash,new_hash=host.prepare_flag_backup()
    require(time.time()<plan["expires_epoch"], "Enable approval expired before mutation.")
    journal.mark("enable-intent",enable_sha256=approval_sha,original_launcher_sha256=prior_hash,
                 enabled_launcher_sha256=new_hash)
    try:
        host.install_enabled_flag(prior_hash,new_hash)
        host.restart_api_only()
        host.verify_flag_health(True,new_hash)
        journal.mark("awaiting-enabled-proof")
    except BaseException:
        try:
            host.restore_flag_off(prior_hash,new_hash)
            journal.mark("awaiting-capability-proof",enable_reverted=True)
        except BaseException:
            journal.mark("hold-enable-recovery-unverified")
        raise


def run_disable(host,journal,approval_sha):
    require(journal.data["phase"] in {"enable-intent","awaiting-enabled-proof","hold-enable-recovery-unverified"}
            and journal.data.get("enable_sha256")==approval_sha,
            "Expected matching interrupted/failed scoped enable.")
    try:
        host.restore_flag_off(journal.data["original_launcher_sha256"],journal.data["enabled_launcher_sha256"])
        journal.mark("awaiting-capability-proof",enable_reverted=True)
    except BaseException:
        journal.mark("hold-enable-recovery-unverified")
        raise

EMERGENCY_KEYS = {"expires_epoch","hold_sha256","upgrade_sha256","enable_sha256",
                  "candidate_api_sha256","candidate_web_tree_sha256","enabled_launcher_sha256",
                  "disable_enhanced_writes","expected_phase"}
EMERGENCY_FINAL_KEYS = FINAL_KEYS | {"emergency_sha256"}


def run_emergency_disable(host,journal,plan,approval_sha):
    require(journal.data["phase"] in ("serving-on","awaiting-enabled-proof","enable-intent","hold-enable-recovery-unverified",
                                      "hold-emergency-gate-off-unverified","emergency-off-intent",
                                      "emergency-paused","emergency-pause-awaiting-heartbeat")
            and plan["expected_phase"]==journal.data["phase"],"Emergency OFF phase no longer matches approved candidate.")
    already_paused=journal.data["phase"]!="serving-on"
    for key in ("hold_sha256","upgrade_sha256","enable_sha256","candidate_api_sha256",
                "candidate_web_tree_sha256","enabled_launcher_sha256"):
        require(plan[key]==journal.data.get(key),"Emergency plan does not bind exact finalized V051 identity.")
    require(plan["disable_enhanced_writes"] is True,"Explicit fresh emergency OFF approval required.")
    host.verify_emergency_target(already_paused)
    require(time.time()<plan["expires_epoch"],"Emergency OFF approval expired.")
    journal.mark("emergency-pause-intent",emergency_sha256=approval_sha)
    try:
        if not already_paused:
            host.reserve_emergency_pause(plan)
        else:
            host.refresh_owned_emergency_pause()
        with host.manual_release_lock():
            host.verify_emergency_paused(already_paused)
            require(time.time()<plan["expires_epoch"],"Emergency approval expired before flag restoration.")
            journal.mark("emergency-off-intent")
            host.restore_flag_off(journal.data["original_launcher_sha256"],journal.data["enabled_launcher_sha256"])
            journal.mark("emergency-awaiting-off-proof",enable_reverted=True)
    except BaseException:
        journal.mark("hold-emergency-gate-off-unverified")
        raise

def verify_ancestry_result(compare,prior,rev):
    require(REV.fullmatch(prior) and REV.fullmatch(rev) and prior!=rev and
            compare.get("status")=="ahead" and compare.get("base_commit",{}).get("sha")==prior
            and compare.get("merge_base_commit",{}).get("sha")==prior
            and type(compare.get("ahead_by")) is int and compare["ahead_by"]>0
            and type(compare.get("behind_by")) is int and compare["behind_by"]==0,
            "Candidate is not a descendant of approved active prior.")

CI_WORKFLOW_ID = 332152809
CODEQL_WORKFLOW_ID = 381278173
CI_JOB_NAMES = {"backend","frontend-and-contract","release-security-source","secret-history",
                "altare / build","altare / publish"}
CODEQL_JOB_NAMES = {"Analyze (javascript-typescript)","Analyze (python)","Analyze (java-kotlin)","Analyze (actions)"}


def verify_workflow_identity(run,kind,run_id,rev,ci_run_id):
    require(type(run_id) is int and run_id>0 and run.get("id")==run_id and
            run.get("head_sha")==rev and run.get("head_branch")=="main" and
            run.get("status")=="completed" and run.get("conclusion")=="success",
            "Exact approved workflow run is not successful.")
    # The actual default-setup CodeQL display name is "Push on main". A display
    # name is neither stable nor proof of workflow identity.
    if kind=="CI" or (kind=="Bundle" and run_id==ci_run_id):
        require(run.get("path")==".github/workflows/ci.yml" and run.get("event")=="push"
                and run.get("workflow_id")==CI_WORKFLOW_ID,
                "Unexpected CI/reusable bundle workflow identity.")
        return CI_JOB_NAMES
    if kind=="CodeQL":
        require(run.get("path")=="dynamic/github-code-scanning/codeql" and run.get("event")=="dynamic"
                and run.get("workflow_id")==CODEQL_WORKFLOW_ID,
                "Unexpected CodeQL default-setup workflow identity.")
        return CODEQL_JOB_NAMES
    require(kind=="Bundle" and run.get("path")==".github/workflows/altare-demo.yml"
            and run.get("event")=="workflow_dispatch" and type(run.get("workflow_id")) is int
            and run["workflow_id"]>0,"Unexpected standalone bundle workflow identity.")
    return {"build","publish"}


def verify_workflow_jobs(response,expected,run_id,rev):
    jobs=response.get("jobs")
    require(isinstance(jobs,list) and response.get("total_count")==len(expected) and
            len(jobs)==len(expected) and {job.get("name") for job in jobs}==expected,
            "Exact required workflow jobs are absent or ambiguous.")
    require(all(job.get("run_id")==run_id and job.get("head_sha")==rev and
                job.get("status")=="completed" and job.get("conclusion")=="success" for job in jobs),
            "Approved workflow contains incomplete, unsuccessful or different jobs.")

def service_manifest():
    import configparser
    import shlex
    directory=ROOT/"services"
    require(directory.is_dir() and not directory.is_symlink() and directory.stat().st_uid==0,
            "Supervisor service directory changed.")
    paths=sorted(directory.glob("*.ini"))
    require({p.name for p in paths}=={n+".ini" for n in SERVICES},"Supervisor included service set changed.")
    h=hashlib.sha256()
    for path in paths:
        st=path.lstat()
        require(stat.S_ISREG(st.st_mode) and st.st_uid==0 and st.st_mode&0o022==0 and st.st_size<=64*1024,
                "Untrusted Supervisor service INI.")
        h.update((path.name+"="+sha_file(path)+"\n").encode("ascii"))
    for name,target in (("api","/opt/covie/api"),("webv2","/opt/covie/webserver-v2")):
        c=configparser.RawConfigParser()
        try:
            c.read(directory/(name+".ini"))
            require(shlex.split(c.get("program:"+name,"command"))==[target],"Supervisor service command drift.")
        except (configparser.Error,ValueError):
            raise Hold("Supervisor service command configuration changed.") from None
    return h.hexdigest()


@contextlib.contextmanager
def existing_lock(path):
    fd=os.open(path,os.O_RDWR|os.O_NOFOLLOW)
    with os.fdopen(fd,"r+b") as f:
        st=os.fstat(f.fileno())
        current=path.lstat()
        require(stat.S_ISREG(st.st_mode) and st.st_uid==0 and stat.S_IMODE(st.st_mode)==0o600
                and (st.st_dev,st.st_ino)==(current.st_dev,current.st_ino),
                "Release lock path identity or permissions changed.")
        yield f

class AltareHost:
    def __init__(self, maintenance, hold, journal):
        require(os.geteuid() == 0 and ROOT.resolve() == ROOT and ROOT.is_dir(), "Expected exact Altare root context.")
        self.maintenance, self.hold, self.journal = maintenance, hold, journal
        self.bundle = maintenance / "bundle"
        self.release = ROOT / "releases" / hold["candidate_revision"]
        self.jar, self.web = ROOT / JAR, ROOT / "web-v2"
        self.active = ROOT / "active-demo"
        self.marker = ROOT / "pause-updates"
        self.control = ROOT / "ctl"
        self.launcher = ROOT / "api"
        self.backup = maintenance / "backup"
        self.upgrade_plan = None
        self.db_env = self.clone_env = None
        self._manifest_ok = False
        self._locked = False
        self._started_stop = False
        controller=Path(__file__).resolve()
        preflight=controller.with_name("altare-v051-preflight.py")
        private(controller)
        private(preflight)
        require(sha_file(controller)==hold["controller_sha256"] and sha_file(preflight)==hold["preflight_sha256"],
                "Exact reviewed operator/preflight script identity differs.")
        self.preflight_module = module("v051_preflight", preflight)
        require(self.controls_match(),"Reviewed host control identity changed.")
        self.space = module("v051_space", ROOT / "altare_space.py")

    def controls_match(self):
        mapping={"super.conf":"supervisor_sha256","ctl":"ctl_sha256",
                 "altare_space.py":"space_helper_sha256","update.py":"updater_sha256",
                 "release.sh":"release_guard_sha256","webserver-v2":"web_launcher_sha256",
                 "edge.conf":"edge_config_sha256","https.conf":"https_config_sha256","public.inc":"public_config_sha256"}
        return (all(sha_file(ROOT/name)==self.hold[key] for name,key in mapping.items())
                and service_manifest()==self.hold["service_manifest_sha256"])
    def command(self, args, env=None, timeout=60, capture=True, accepted=(0,)):
        """Fixed argv only, no shell, no private output on failure."""
        try:
            r = subprocess.run(list(map(str, args)), cwd=ROOT,
                env=env or {"PATH":"/usr/bin:/bin","LANG":"C.UTF-8"},
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE if capture else subprocess.DEVNULL,
                stderr=subprocess.DEVNULL, check=False, timeout=timeout)
            require(r.returncode in accepted, "Fixed maintenance command refused.")
            return r.stdout.decode("utf-8", errors="strict").strip() if capture else ""
        except (OSError, subprocess.SubprocessError, UnicodeError):
            raise Hold("A fixed maintenance command failed; inspect private state before recovery.") from None

    def ctl_status(self):
        return dict(line.split()[:2] for line in self.command([self.control,"status"],accepted=(0,3)).splitlines()
                    if len(line.split()) >= 2)

    def services(self, stopped=()):
        states = self.ctl_status()
        require(set(states) == SERVICES, "Unexpected Supervisor topology.")
        require(all(states[n] == ("STOPPED" if n in stopped else "RUNNING") for n in SERVICES),
                "Supervisor state changed.")
        return states

    def marker_owned(self):
        st = self.marker.lstat()
        require(stat.S_ISREG(st.st_mode) and st.st_uid == 0 and st.st_size == 0
                and [st.st_dev,st.st_ino] == self.journal.data.get("pause_identity"),
                "Pause marker is not ours or changed.")

    def baseline(self, check_web=False):
        self.marker_owned()
        require(self.active.read_text().strip() == self.hold["prior_revision"]
                and sha_file(self.jar) == self.hold["prior_api_sha256"]
                and sha_file(self.launcher) == self.hold["launcher_sha256"]
                and self.controls_match(),
                "Baseline revision/launcher/control drift.")
        if check_web:
            require(tree_hash(self.web) == self.hold["prior_web_tree_sha256"], "Prior web tree changed.")
        require(not (ROOT/"retention-request.json").exists(), "Retention pending.")
        require(time.time() < self.hold["expires_epoch"], "Hold approval expired.")
        if self.upgrade_plan:
            require(time.time() < self.upgrade_plan["expires_epoch"], "Upgrade approval expired.")

    def latest_paused(self, since, wait=True):
        deadline=time.monotonic()+(360 if wait else 0)
        import calendar
        while True:
            p=ROOT/"logs/demo-update.log"
            if p.is_file():
                with p.open("rb") as f:
                    f.seek(max(0,p.stat().st_size-131072))
                    text=f.read().decode("ascii",errors="ignore")
                stamps=[calendar.timegm(time.strptime(m,"%Y-%m-%dT%H:%M:%SZ"))
                        for m in HEARTBEAT.findall(text)]
                if stamps and max(stamps)>since:
                    return max(stamps)
            if time.monotonic()>=deadline:
                raise Hold("No fresh paused updater heartbeat.")
            time.sleep(3)

    def api_environment(self, enabled=False):
        pid=int(self.command([self.control,"pid","api"]))
        require(pid>1, "API PID invalid.")
        raw=Path(f"/proc/{pid}/environ").read_bytes()
        env=dict(x.split("=",1) for x in raw.decode("utf-8").split("\0") if "=" in x)
        require(env.get("DB_URL") in ("jdbc:postgresql://127.0.0.1:5433/covie_demo",
                "jdbc:postgresql://localhost:5433/covie_demo") and env.get("DB_USERNAME") and env.get("DB_PASSWORD")
                and not env.get("SPRING_DATASOURCE_URL") and
                not any(k.startswith("SPRING_FLYWAY_") for k in env)
                and env.get("COVIE_NEED_COMPOSER_WRITES_ENABLED","false") == ("true" if enabled else "false"),
                "Unexpected runtime database/flag override.")
        return {key:env[key] for key in ("DB_URL","DB_USERNAME","DB_PASSWORD")}

    def verify_web_runtime(self):
        pid=int(self.command([self.control,"pid","webv2"]))
        require(pid>1,"Web PID invalid.")
        raw=Path(f"/proc/{pid}/environ").read_bytes()
        env=dict(x.split("=",1) for x in raw.decode("utf-8").split("\0") if "=" in x)
        require(self.hold["expected_web_trust_forwarded_ip"] is True and
                env.get("COVIE_TRUST_EDGE_FORWARDED_IP")=="true","Approved web edge trust flag drift.")
    def pg_env(self, db_env, name, port):
        return {"PATH":"/usr/bin:/bin","LANG":"C.UTF-8","PGHOST":"127.0.0.1","PGPORT":str(port),
                "PGDATABASE":name,"PGUSER":db_env["DB_USERNAME"],"PGPASSWORD":db_env["DB_PASSWORD"],
                "PGCONNECT_TIMEOUT":"5"}

    def query(self,sql,db_env=None,name="covie_demo",port=5433):
        return self.command(["/usr/bin/psql","-XAtq","-v","ON_ERROR_STOP=1","-c",sql],
                self.pg_env(db_env or self.db_env,name,port),timeout=15)

    def quota(self, fresh_margin=False):
        sample=ROOT/"altare-quota.json"
        private(sample)
        sample_hash=sha_file(sample)
        record=self.space.inspect(ROOT)
        require(record["app_quota_status"]=="measured" and sha_file(sample)==sample_hash,
                "Verified recent stable tenant quota sample required.")
        if fresh_margin:
            # Require a real provider observation with >=180s remaining in the standard
            # 300s sample freshness bound before the irreversible step. Do NOT refresh it here.
            sample=ROOT/"altare-quota.json"
            require(sample.is_file() and not sample.is_symlink() and sample.stat().st_size<=1024
                    and 0<=time.time()-json.loads(sample.read_text())["observed_at"]<=120,
                    "Fresh provider quota sample needed before DDL.")
        _,base=self.space.activation(ROOT,self.bundle)
        packed=sum((self.bundle/f).stat().st_size for f in ("api.jar","web.tgz","SHA256SUMS"))
        required=base+max(512*1024**2, 6*self.db_bytes)
        require(record["physical_free_bytes"] is not None and
                record["physical_free_bytes"]>=required and record["app_free_bytes"]>=required+packed,
                "Insufficient verified tenant/physical headroom.")

    def socket_free(self,port):
        import socket
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1",port))
            except OSError:
                raise Hold("Reserved clone port is occupied.") from None

    def verify_ci(self):
        self.verify_ancestry()
        rev=self.hold["candidate_revision"]
        require(self.current_main()==rev,"Candidate is not current repository main.")
        base="https://api.github.com/repos/TanBuiDev/covie-marketplace"
        def fetch(path):
            try:
                request=urllib.request.Request(base+path,headers={"User-Agent":"CoVie-v051-maintenance"})
                with urllib.request.urlopen(request,timeout=20) as r:
                    return json.loads(r.read(2*1024*1024).decode())
            except (OSError,ValueError):
                raise Hold("GitHub verification unavailable.") from None
        evidence=self.maintenance/"ci-evidence.json"
        verify_evidence(evidence,self.upgrade_plan["ci_provenance_sha256"])
        attestation=json.loads(evidence.read_text())
        verified={}
        for key,kind in (("ci_run_id","CI"),("codeql_run_id","CodeQL"),("bundle_run_id","Bundle")):
            run_id=attestation.get(key)
            require(type(run_id) is int and run_id>0,"Missing exact verified workflow run ID.")
            if run_id not in verified:
                verified[run_id]=(fetch("/actions/runs/"+str(run_id)),
                    fetch("/actions/runs/"+str(run_id)+"/jobs?per_page=100&filter=latest"))
            run,jobs=verified[run_id]
            expected=verify_workflow_identity(run,kind,run_id,rev,attestation["ci_run_id"])
            verify_workflow_jobs(jobs,expected,run_id,rev)
        release=fetch("/releases/tags/demo-"+rev)
        require(not release["draft"] and release["prerelease"] and release["tag_name"]=="demo-"+rev
                and release["target_commitish"]==rev and release["author"]["login"]=="github-actions[bot]",
                "Unexpected CI package release.")
        assets={item["name"]:item for item in release["assets"]}
        require(len(release["assets"])==3 and set(assets)=={"api.jar","web.tgz","SHA256SUMS"},
                "Unexpected CI release assets.")
        for name,item in assets.items():
            require(item["uploader"]["login"]=="github-actions[bot]" and
                    item["size"]==(self.bundle/name).stat().st_size and
                    item["digest"]=="sha256:"+sha_file(self.bundle/name),"CI published asset differs.")

    def preflight(self):
        self.baseline(check_web=True)
        self.services()
        self.latest_paused(self.journal.data["pause_created_epoch"],wait=False)
        require(not os.path.lexists(self.release), "Candidate release directory has prior state.")
        p=self.upgrade_plan
        pair=self.preflight_module.ArtifactPair(self.hold["prior_revision"],self.hold["candidate_revision"],
            self.hold["prior_api_sha256"],p["candidate_api_sha256"],p["candidate_web_sha256"])
        private(self.bundle,True)
        for name in ("api.jar","web.tgz","SHA256SUMS"):
            private(self.bundle/name)
        self.preflight_module.check_bundle(self.jar,self.bundle,self.active.read_text().strip(),pair)
        verify_route_cache_archive(self.bundle/"web.tgz")
        self.verify_ci()
        self._manifest_ok=True
        self.db_env=self.api_environment()
        self.db_bytes=int(self.query("select pg_database_size(current_database())"))
        self.locale=self.query("""
            select case when datlocprovider='c' and datcollate=datctype
              and pg_encoding_to_char(encoding)='UTF8' then datcollate else '' end
            from pg_database where datname=current_database()
            """)
        require(re.fullmatch(r"[A-Za-z0-9_.@-]{1,64}",self.locale) is not None
                and self.query("select (current_setting('server_version_num')::int/10000)::text")=="18",
                "Clone locale/PG major not supported by reviewed procedure.")
        self.socket_free(55351)
        require(all((PG/n).is_file() for n in ("initdb","pg_ctl","postgres","createdb"))
                and Path("/usr/share/postgresql/18/extension/postgis.control").is_file(),
                "PG18/PostGIS clone tools missing.")
        self.quota()

    def stop_updater(self):
        self._started_stop=True
        self.command([self.control,"stop","demo-update"],timeout=250)
        self.services({"demo-update"})

    @contextlib.contextmanager
    def held_locks(self):
        import fcntl
        with existing_lock(ROOT/".update.lock") as u, existing_lock(ROOT/".release.lock") as r:
            for f in (u,r):
                try:
                    fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
                except OSError:
                    raise Hold("Release lock busy.") from None
            self._locked=True
            try:
                yield
            finally:
                self._locked=False

    def verify_locked(self):
        require(self._locked and self._manifest_ok, "Required release locks/artifact proof missing.")
        self.baseline()
        self.services({"demo-update"})
        self.quota()

    def stage_candidate(self):
        self.release.mkdir(mode=0o700)
        private(self.release,True)
        sync_dir(self.release.parent)
        shutil.copy2(self.jar,self.release/"prior.jar")
        require(sha_file(self.release/"prior.jar")==self.hold["prior_api_sha256"],"Prior JAR copy mismatch.")
        stage=self.release/"candidate"
        stage.mkdir(mode=0o700)
        require(sha_file(self.bundle/"web.tgz")==self.upgrade_plan["candidate_web_sha256"],"Candidate web archive changed.")
        self.space.expanded_bytes(self.bundle/"web.tgz",4096)
        with tarfile.open(self.bundle/"web.tgz","r:gz") as web:
            web.extractall(stage,filter="data")
        require((stage/"server.js").is_file() and (stage/"server.js").stat().st_size>0
                and (stage/"public/sw.js").is_file() and (stage/".next/static").is_dir(),
                "Candidate web layout invalid.")
        self.staged_web=tree_hash(stage,allow_route_cache=False)
        shutil.copy2(self.bundle/"api.jar",self.release/"candidate-api.jar")
        require(sha_file(self.release/"candidate-api.jar")==self.upgrade_plan["candidate_api_sha256"],
                "Staged candidate JAR mismatch.")
        sync_file(self.release/"prior.jar")
        sync_file(self.release/"candidate-api.jar")
        sync_tree(stage)
        sync_dir(self.release)
        return self.staged_web

    def quiesce(self):
        self.command([self.control,"stop","webv2","api"],timeout=250)
        self.services({"demo-update","api","webv2"})
        self.no_clients()

    def no_clients(self):
        require(self.query("""select count(*)::text from pg_stat_activity
                where datname=current_database() and pid<>pg_backend_pid() and backend_type='client backend'""")=="0",
                "Unexpected connected DB clients.")

    def offline(self,action,db_env,name,*args):
        env={"PATH":"/usr/bin:/bin","LANG":"C.UTF-8",**db_env}
        if action=="apply-v051":
            env["COVIE_V051_OPERATOR_CONFIRM"]="V051-OFFLINE-MAINTENANCE"
        text=self.command(["/usr/bin/java","-Duser.timezone=UTC","-Dloader.main=vn.covie.database.NeedV051OfflineMigration",
            "-cp",self.bundle/"api.jar","org.springframework.boot.loader.launch.PropertiesLauncher",
            action,name,*args],env,timeout=300)
        result={}
        for k in ("version","history_sha256","business_sha256","snapshot_sha256"):
            match=re.findall(r"(?m)^"+k+r"=([0-9a-f]+)$",text)
            require(len(match)==1,"Missing offline migration evidence.")
            result[k]=match[0]
        require(result["version"] in ("50","51") and
                all(DIGEST.fullmatch(result[k]) for k in result if k!="version"),"Invalid offline evidence.")
        return result

    def inspect_source(self):
        self.no_clients()
        result=self.offline("inspect",self.db_env,"covie_demo")
        require(result["version"]=="50","Expected unexposed V050.")
        return result

    def backup_and_restore(self,initial):
        self.backup.mkdir(mode=0o700)
        private(self.backup,True)
        dump=self.backup/"covie-v050.dump"
        self.command(["/usr/bin/pg_dump","--format=custom","--compress=6","--no-owner","--no-acl","--file",dump],
                    self.pg_env(self.db_env,"covie_demo",5433),timeout=180,capture=False)
        os.chmod(dump,0o600)
        self.command(["/usr/bin/pg_restore","--list",dump],timeout=30,capture=False)
        sync_file(dump)
        backup_sha=sha_file(dump)
        # Compatible with the repository's checked restore tools; use root-only
        # durable sidecars and never log the dump, roles or private data.
        for suffix,body in (
            (".sha256",backup_sha+"  "+dump.name+"\n"),
            (".meta","database=covie_demo\ncreated_utc="+time.strftime("%Y%m%dT%H%M%SZ",time.gmtime())
                +"\nsha256="+backup_sha+"\nhighest_flyway=050\n"),
        ):
            fd=os.open(dump.with_name(dump.name+suffix),os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
            with os.fdopen(fd,"w") as f:
                f.write(body)
                f.flush()
                os.fsync(f.fileno())
        persist(self.backup/"metadata.json",{"sha256":backup_sha,"source_snapshot":initial["snapshot_sha256"],
                 "retain_until_epoch":self.upgrade_plan["backup_retain_until_epoch"],"private_host_only":True})
        require(self.inspect_source()==initial,"Source changed while backing up.")
        restored=self.rehearse_clone(dump,initial,backup_sha)
        require(self.inspect_source()==initial and sha_file(dump)==backup_sha,"Source/backup drift after rehearsal.")
        return {"backup_sha256":backup_sha,"restored_snapshot":restored}

    def rehearse_clone(self,dump,initial,backup_sha):
        import pwd
        account=pwd.getpwnam("postgres")
        clone=ROOT/("v051-clone-"+self.hold["candidate_revision"])
        require(not os.path.lexists(clone),"Existing clone path requires review.")
        clone.mkdir(mode=0o700)
        identity=(clone.stat().st_dev,clone.stat().st_ino)
        os.chown(clone,account.pw_uid,account.pw_gid)
        password=secrets.token_urlsafe(36)
        p=clone/"password"
        fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,"w") as f:
            f.write(password+"\n")
        os.chown(p,account.pw_uid,account.pw_gid)
        data=clone/"data"
        name="covie_v051_rehearsal_"+self.hold["candidate_revision"][:12]
        self.clone_env={"DB_URL":f"jdbc:postgresql://127.0.0.1:55351/{name}",
                        "DB_USERNAME":"postgres","DB_PASSWORD":password}
        cmd=lambda *args: self.command(["/usr/sbin/runuser","-u","postgres","--",*args],
                                       timeout=180,capture=False)
        started=False
        successful=False
        try:
            self.socket_free(55351)
            cmd(PG/"initdb","-D",data,"--username=postgres","--auth-local=peer",
                "--auth-host=scram-sha-256","--pwfile",p,"--encoding=UTF8","--locale",self.locale)
            p.unlink()
            # No app server, network beyond loopback, live Redis, storage, email or workers.
            started=True
            cmd(PG/"pg_ctl","-D",data,"-l",clone/"server.log","-w","-t","30","-o",
                f"-p 55351 -h 127.0.0.1 -k {clone}","start")
            env=self.pg_env(self.clone_env,"postgres",55351)
            self.command([PG/"createdb",name],env,timeout=30,capture=False)
            env=self.pg_env(self.clone_env,name,55351)
            self.command(["/usr/bin/pg_restore","--exit-on-error","--no-owner","--no-acl",
                          "--dbname",name,dump],env,timeout=180,capture=False)
            restored=self.offline("inspect",self.clone_env,name)
            require(restored==initial,"Restored history/business snapshot differs.")
            migrated=self.offline("apply-v051",self.clone_env,name,initial["snapshot_sha256"],
                                  restored["snapshot_sha256"],backup_sha)
            require(migrated["version"]=="51" and migrated["history_sha256"]==initial["history_sha256"]
                    and migrated["business_sha256"]==initial["business_sha256"]
                    and self.offline("inspect",self.clone_env,name)==migrated,
                    "Disposable migration rehearsal failed.")
            successful=True
            return restored["snapshot_sha256"]
        finally:
            # Do not auto-delete any uncertain cluster or backup. Stop only this owned
            # cluster after checking its identity, then retain private evidence for cleanup.
            st=clone.lstat()
            require((st.st_dev,st.st_ino)==identity and stat.S_ISDIR(st.st_mode),"Clone identity changed.")
            if started and (data/"postmaster.pid").is_file():
                cmd(PG/"pg_ctl","-D",data,"-m","fast","-w","-t","30","stop")
            if p.exists() and not p.is_symlink():
                p.unlink()
            self.clone_env=None
            if successful:
                require(self.upgrade_plan["dispose_rehearsal_clone"] is True
                        and clone.resolve()==clone and clone.parent==ROOT
                        and clone.name=="v051-clone-"+self.hold["candidate_revision"]
                        and (clone.stat().st_dev,clone.stat().st_ino)==identity
                        and not (data/"postmaster.pid").exists()
                        and shutil.rmtree.avoids_symlink_attacks,
                        "Disposable clone cleanup boundary unverified; preserve stopped clone.")
                # The user-approved isolated rehearsal clone ONLY. Preserve original
                # backup and all other host data.
                shutil.rmtree(clone)

    def verify_before_ddl(self,initial,proof):
        require(self._locked,"Release locks lost.")
        self.baseline(check_web=True)
        self.services({"demo-update","api","webv2"})
        require(self.current_main()==self.hold["candidate_revision"],"Candidate main drift before DDL.")
        require(self.inspect_source()==initial and proof["restored_snapshot"]==initial["snapshot_sha256"]
                and sha_file(self.backup/"covie-v050.dump")==proof["backup_sha256"],"Cutover snapshot drift.")
        require(sha_file(self.bundle/"api.jar")==self.upgrade_plan["candidate_api_sha256"],
                "Migration JAR changed.")
        self.quota(fresh_margin=True)
        require(time.time()<min(self.hold["expires_epoch"],self.upgrade_plan["expires_epoch"]),"Maintenance approval expired before DDL.")

    def migrate_source(self,initial,proof):
        return self.offline("apply-v051",self.db_env,"covie_demo",initial["snapshot_sha256"],
                            proof["restored_snapshot"],proof["backup_sha256"])

    def verify_before_promote(self,migrated):
        require(self._locked,"Release locks lost.")
        self.baseline(check_web=True)
        self.services({"demo-update","api","webv2"})
        require(self.current_main()==self.hold["candidate_revision"],"Candidate main drift before promotion.")
        self.no_clients()
        require(self.offline("inspect",self.db_env,"covie_demo")==migrated,"Post-DDL snapshot drift.")
        require(sha_file(self.release/"candidate-api.jar")==self.upgrade_plan["candidate_api_sha256"]
                and tree_hash(self.release/"candidate",allow_route_cache=False)==self.staged_web,"Staged pair changed.")
        self.quota()

    def promote(self):
        require(time.time()<min(self.hold["expires_epoch"],self.upgrade_plan["expires_epoch"]),"Maintenance approval expired before promotion.")
        os.replace(self.release/"candidate-api.jar",self.jar)
        sync_dir(ROOT)
        sync_dir(self.release)
        os.replace(self.web,self.release/"prior-web")
        sync_dir(ROOT)
        sync_dir(self.release)
        os.replace(self.release/"candidate",self.web)
        sync_dir(ROOT)
        sync_dir(self.release)

    def verify_promoted_offline(self):
        self.marker_owned()
        self.services({"demo-update","api","webv2"})
        self.no_clients()
        require(sha_file(self.jar)==self.upgrade_plan["candidate_api_sha256"]
                and tree_hash(self.web,allow_route_cache=False)==self.staged_web==self.journal.data["candidate_web_tree_sha256"]
                and sha_file(self.launcher)==self.hold["launcher_sha256"]
                and self.controls_match(),"Candidate pair/launcher drift.")

    def start_candidate_off(self):
        self.command([self.control,"start","api","webv2"],timeout=180)

    def public_health(self,url,require_json=False):
        require(url in PUBLIC_HEALTH_PROBES and PUBLIC_HEALTH_PROBES[url] is require_json,
                "Unexpected public health target.")
        # --disable must be the first option: never inherit root's .curlrc.
        # No -L: HTTP 3xx fails the exact status check and is not followed.
        # self.command uses a stripped environment with no credentials or proxies.
        args=["/usr/bin/curl","--disable","--silent","--show-error","--fail",
              "--proto","=https","--max-redirs","0","--max-time","8",
              "--max-filesize",str(PUBLIC_HEALTH_MAX_BYTES),
              "--output","-" if require_json else "/dev/null",
              "--write-out","\n%{http_code}",url]
        result=self.command(args,timeout=10)
        body,separator,status=result.rpartition("\n") if require_json else ("","",result)
        require(status=="200" and (not require_json or bool(separator)),"Unexpected public health HTTP status.")
        if not require_json:
            return True
        require(len(body.encode("utf-8"))<=PUBLIC_HEALTH_MAX_BYTES,"Public health body exceeds bound.")
        try:
            return json.loads(body)
        except (ValueError,TypeError):
            raise Hold("Malformed public health JSON.") from None

    def http(self,url,require_json=False):
        if url.startswith("https://"):
            return self.public_health(url,require_json)
        try:
            with urllib.request.urlopen(url,timeout=8) as response:
                require(response.status==200 and response.url==url,"Unexpected HTTP result.")
                if require_json:
                    return json.loads(response.read(1024*1024).decode("utf-8"))
                return True
        except (OSError,ValueError):
            raise Hold("Candidate health probe failed.") from None

    def check_candidate_health_off(self):
        deadline=time.monotonic()+180
        while True:
            try:
                self.services({"demo-update"})
                self.api_environment()  # Verify actual live flag is unset/false, same safe DB target.
                self.verify_web_runtime()
                require(self.http("http://127.0.0.1:8081/api/v1/auth/google/status",True).get("configured") is True,
                        "OAuth status changed.")
                self.http("http://127.0.0.1:3002/")
                self.http("https://covie.tanbui.io.vn/api/v1/health")
                self.http("https://covie.tanbui.io.vn/sw.js")
                catalog=self.http("https://covie.tanbui.io.vn/api/v1/catalog/items?limit=2&lat=10.841&lng=106.83",True)
                require(bool(catalog["page"]["items"]),"Catalog unexpectedly empty.")
                return
            except (Hold,KeyError,TypeError):
                if time.monotonic()>=deadline:
                    raise Hold("Candidate failed health checks.") from None
                time.sleep(2)

    def record_active(self):
        require(sha_file(self.jar)==self.upgrade_plan["candidate_api_sha256"] and
                tree_hash(self.web)==self.journal.data["candidate_web_tree_sha256"] and self.controls_match(),
                "Active API/web or controls differ.")
        temp=ROOT/"active-demo.v051.new"
        fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        with os.fdopen(fd,"w") as f:
            f.write(self.hold["candidate_revision"]+"\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp,self.active)
        dfd=os.open(ROOT,os.O_DIRECTORY)
        try:
            os.fsync(dfd)
        finally:
            os.close(dfd)

    def restart_paused_updater(self):
        self.marker_owned()
        started=int(time.time())
        self.command([self.control,"start","demo-update"],timeout=180)
        self.services()
        self.latest_paused(started)

    @contextlib.contextmanager
    def manual_release_lock(self):
        import fcntl
        with existing_lock(ROOT/".release.lock") as f:
            try:
                fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
            except OSError:
                raise Hold("Manual release lock busy during recovery.") from None
            yield

    def recover_prior_before_ddl(self):
        with self.manual_release_lock():
            self._recover_prior()

    def _recover_prior(self):
        self.marker_owned()
        require(sha_file(self.jar)==self.hold["prior_api_sha256"] and
                self.active.read_text().strip()==self.hold["prior_revision"] and
                sha_file(self.launcher)==self.hold["launcher_sha256"] and
                self.controls_match(),"Prior app no longer exact.")
        states=self.ctl_status()
        for n in ("api","webv2"):
            if states.get(n)=="STOPPED":
                self.command([self.control,"start",n],timeout=180)
        # Keep deliberate pause even if main is already V051; never expose its normal updater guard.
        if self._started_stop and self.ctl_status().get("demo-update")=="STOPPED":
            self.restart_paused_updater()
        self.health_all()

    def hold_after_ddl(self):
        with self.manual_release_lock():
            self._hold_after_ddl()

    def _hold_after_ddl(self):
        self.marker_owned()
        # Never reinstall V050 or restore data after any possible live migration.
        # If candidate startup could have exposed traffic, stop the affected pair only on failure.
        for name in ("webv2","api"):
            if self.ctl_status().get(name)!="STOPPED":
                self.command([self.control,"stop",name],timeout=250)
        # A restarted updater remains paused; no unpause or further release.


    @staticmethod
    def launcher_bytes(path):
        st=path.lstat()
        require(st.st_uid==0 and stat.S_ISREG(st.st_mode) and stat.S_IMODE(st.st_mode)==0o700
                and st.st_size<=64*1024,"API launcher ownership/mode/layout changed.")
        return path.read_bytes()

    def active_v051(self, verify_main=True, require_marker=True):
        if require_marker:
            self.marker_owned()
        require(self.active.read_text().strip()==self.hold["candidate_revision"] and
                (not verify_main or self.current_main()==self.hold["candidate_revision"]) and
                sha_file(self.jar)==self.journal.data["candidate_api_sha256"] and
                tree_hash(self.web)==self.journal.data["candidate_web_tree_sha256"] and self.controls_match(),
                "Active V051 candidate or Supervisor drift.")

    def verify_enable_preconditions(self,plan):
        self.active_v051()
        require(plan.get("hold_sha256")==self.journal.data["hold_sha256"] and
                plan.get("upgrade_sha256")==self.journal.data["upgrade_sha256"]
                and plan.get("enable_enhanced_writes") is True,
                "Enable approval is not exact and affirmative.")
        capability_evidence(self.maintenance/"capability-off-evidence.json",plan["off_evidence_sha256"],
                            self.hold["candidate_revision"],False,self.journal.data["updated_epoch"])
        self.health_all()
        self.latest_paused(self.journal.data["pause_created_epoch"],wait=False)
        raw=self.launcher_bytes(self.launcher)
        require(hashlib.sha256(raw).hexdigest()==self.hold["launcher_sha256"],"API launcher drift.")

    def flag_backup_path(self):
        return self.maintenance/"api-launcher.prior"

    def prepare_flag_backup(self):
        raw=self.launcher_bytes(self.launcher)
        prior=hashlib.sha256(raw).hexdigest()
        candidate=patch_launcher(raw)
        require(prior==self.hold["launcher_sha256"],"Unexpected launcher hash.")
        backup=self.flag_backup_path()
        # Contains original protected launcher. Never copy off-host or print.
        fd=os.open(backup,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
        with os.fdopen(fd,"wb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        dfd=os.open(backup.parent,os.O_DIRECTORY)
        try: os.fsync(dfd)
        finally: os.close(dfd)
        private(backup)
        require(sha_file(backup)==prior,"Launcher backup digest mismatch.")
        return prior,hashlib.sha256(candidate).hexdigest()

    def replace_launcher(self,expected,new):
        self.active_v051(verify_main=False)
        require(hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest()==expected,
                "Unexpected concurrent launcher modification.")
        temp=ROOT/"api.v051.new"
        fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o700)
        try:
            with os.fdopen(fd,"wb") as f:
                f.write(new)
                f.flush()
                os.fsync(f.fileno())
            self.command(["/bin/bash","-n",temp],timeout=10,capture=False)
            require(hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest()==expected,
                    "Launcher changed before atomic replacement.")
            os.replace(temp,self.launcher)
            dfd=os.open(ROOT,os.O_DIRECTORY)
            try: os.fsync(dfd)
            finally: os.close(dfd)
            require(self.launcher_bytes(self.launcher)==new,"Launcher replacement digest differs.")
        finally:
            if temp.is_file() and not temp.is_symlink():
                temp.unlink()

    def install_enabled_flag(self,prior_hash,new_hash):
        backup=self.flag_backup_path()
        private(backup)
        require(sha_file(backup)==prior_hash,"Launcher rollback material changed.")
        candidate=patch_launcher(backup.read_bytes())
        require(hashlib.sha256(candidate).hexdigest()==new_hash,"Flag insertion digest changed.")
        self.replace_launcher(prior_hash,candidate)

    def api_restart_scope(self,expected_launcher,verify_main):
        # Exact active V051, owned maintenance pause, protected controls and
        # launcher bytes are rechecked before every service command.
        self.active_v051(verify_main=verify_main)
        require(hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest()==expected_launcher,
                "Launcher changed before scoped API restart.")
        states=self.ctl_status()
        require(set(states)==SERVICES and all(states[n]=="RUNNING" for n in SERVICES-{"api"}),
                "Another service is not in its expected running state.")
        return states["api"]

    def restart_api_only(self,recover_off=False,expected_launcher=None):
        self._flag_restart_epoch=int(time.time())
        expected=expected_launcher or self.journal.data["enabled_launcher_sha256"]
        state=self.api_restart_scope(expected,verify_main=not recover_off)
        if not recover_off:
            require(state in {"RUNNING","STOPPED","EXITED","FATAL"},"API is transitioning; hold before enable restart.")
            action="restart" if state=="RUNNING" else "start"
            self.command([self.control,action,"api"],timeout=180)
            return

        # OFF recovery is intentionally different from normal opt-in. A failed
        # enable may leave Java STARTING or Supervisor BACKOFF, even after the
        # exact original launcher bytes are back. Briefly allow transitions to
        # settle, then stop ONLY api to fence the possibly ON process.
        transitional={"STARTING","BACKOFF","STOPPING"}
        deadline=time.monotonic()+12
        while state in transitional and time.monotonic()<deadline:
            time.sleep(1)
            state=self.api_restart_scope(expected,verify_main=False)
        require(state in transitional|{"RUNNING","STOPPED","EXITED","FATAL"},
                "Unknown API state during scoped OFF recovery.")
        if state!="STOPPED":
            self.api_restart_scope(expected,verify_main=False)
            try:
                self.command([self.control,"stop","api"],timeout=180)
            except Hold:
                # Supervisor may report "not running" for EXITED/BACKOFF.
                # Never trust an error message or assume stop: verify STOPPED.
                pass
        require(self.api_restart_scope(expected,verify_main=False)=="STOPPED",
                "Could not prove API stopped; remain paused with flag recovery unverified.")
        self._flag_restart_epoch=int(time.time())
        self.command([self.control,"start","api"],timeout=180)
        # Caller must then verify actual process flag OFF, the same artifact,
        # all services and a new monitor heartbeat; start success alone is not proof.

    def verify_flag_health(self,enabled,expected_launcher):
        deadline=time.monotonic()+180
        while True:
            try:
                self.active_v051(verify_main=enabled)
                require(sha_file(self.launcher)==expected_launcher,"Launcher flag state changed.")
                self.health_all(enabled)
                status=json.loads((ROOT/"logs/health.json").read_text())
                require(status["time"]>getattr(self,"_flag_restart_epoch",0),"Monitor predates API restart.")
                return
            except (Hold,KeyError,ValueError):
                if time.monotonic()>=deadline:
                    raise Hold("Could not verify gate/health on same V051 binary.") from None
                time.sleep(2)

    def contain_unverified_off(self,expected_launcher,force_stop=False):
        state=self.api_restart_scope(expected_launcher,verify_main=False)
        if state=="STOPPED":
            return "api-stopped"
        if not force_stop:
            try:
                self.api_environment(False)
                # Process env matches OFF but actual capability/health still unverified.
                return "environment-off-health-unverified"
            except (Hold,OSError,ValueError):
                pass
        self.api_restart_scope(expected_launcher,verify_main=False)
        try:
            self.command([self.control,"stop","api"],timeout=180)
        except Hold:
            pass
        require(self.api_restart_scope(expected_launcher,verify_main=False)=="STOPPED",
                "Could not contain possibly enabled API; preserve pause and investigate.")
        return "api-stopped"
    def restore_flag_off(self,prior_hash,new_hash):
        self.active_v051(verify_main=False)
        backup=self.flag_backup_path()
        private(backup)
        require(prior_hash==self.hold["launcher_sha256"] and sha_file(backup)==prior_hash,
                "Exact previous launcher unavailable.")
        old=backup.read_bytes()
        require(hashlib.sha256(patch_launcher(old)).hexdigest()==new_hash,"Unknown enabled launcher.")
        actual=hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest()
        require(actual in (prior_hash,new_hash),"Unexpected launcher change; do not overwrite.")
        try:
            if actual==new_hash:
                self.replace_launcher(new_hash,old)
            self.restart_api_only(recover_off=True,expected_launcher=prior_hash)
            self.verify_flag_health(False,prior_hash)
        except BaseException:
            outcome="containment-unverified"
            try:
                current=hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest()
                require(current in (prior_hash,new_hash),"Launcher changed during failed flag recovery.")
                outcome=self.contain_unverified_off(current,force_stop=current==new_hash)
            except BaseException:
                pass
            self.journal.mark(self.journal.data["phase"],off_recovery_containment=outcome)
            raise
    def verify_emergency_target(self,already_paused):
        # API may be unhealthy; do not make repairing the flag depend on healthy API.
        self.active_v051(require_marker=already_paused)
        require((already_paused or not os.path.lexists(self.marker)) and not (ROOT/"retention-request.json").exists(),
                "Unexpected pause or retention ownership.")
        states=self.ctl_status()
        require(set(states)==SERVICES and all(states[n]=="RUNNING" for n in SERVICES-{"api"})
                and states["api"] in {"RUNNING","STARTING","STOPPED","EXITED","FATAL","BACKOFF","STOPPING"},
                "Unexpected emergency Supervisor topology.")
        prior=self.flag_backup_path()
        private(prior)
        require(sha_file(prior)==self.journal.data["original_launcher_sha256"]==self.hold["launcher_sha256"]
                and hashlib.sha256(self.launcher_bytes(self.launcher)).hexdigest() in ((self.journal.data["enabled_launcher_sha256"],self.journal.data["original_launcher_sha256"]) if already_paused else (self.journal.data["enabled_launcher_sha256"],))
                and hashlib.sha256(patch_launcher(prior.read_bytes())).hexdigest()==self.journal.data["enabled_launcher_sha256"],
                "Emergency flag rollback pair differs.")

    def reserve_emergency_pause(self,plan):
        require(time.time()<plan["expires_epoch"],"Emergency approval expired before pause.")
        fd=os.open(self.marker,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
        with os.fdopen(fd,"wb") as marker:
            os.fsync(marker.fileno())
            st=os.fstat(marker.fileno())
        sync_dir(ROOT)
        since=int(time.time())
        self.journal.mark("emergency-pause-awaiting-heartbeat",pause_identity=[st.st_dev,st.st_ino],
                          pause_created_epoch=since)
        stamp=self.latest_paused(since)
        self.journal.mark("emergency-paused",paused_heartbeat_epoch=stamp)

    def refresh_owned_emergency_pause(self):
        self.marker_owned()
        self.active_v051()
        since=int(time.time())
        stamp=self.latest_paused(since)
        self.marker_owned()
        self.journal.mark("emergency-paused",paused_heartbeat_epoch=stamp)
    def verify_emergency_paused(self,already_paused):
        self.active_v051()
        self.latest_paused(self.journal.data["pause_created_epoch"],wait=False)
        require(sha_file(self.launcher) in ((self.journal.data["enabled_launcher_sha256"],self.journal.data["original_launcher_sha256"]) if already_paused else (self.journal.data["enabled_launcher_sha256"],))
                and not (ROOT/"retention-request.json").exists(),"Emergency runtime drift.")
    def verify_ancestry(self):
        prior,rev=self.hold["prior_revision"],self.hold["candidate_revision"]
        require(REV.fullmatch(prior) and REV.fullmatch(rev) and prior!=rev,
                "Exact prior/candidate required for ancestry.")
        request=urllib.request.Request(
            "https://api.github.com/repos/TanBuiDev/covie-marketplace/compare/"+prior+"..."+rev+"?per_page=1",
            headers={"User-Agent":"CoVie-v051-maintenance","Accept":"application/vnd.github+json"})
        try:
            with urllib.request.urlopen(request,timeout=20) as r:
                compare=json.loads(r.read(8*1024*1024).decode())
            verify_ancestry_result(compare,prior,rev)
        except (OSError,ValueError,KeyError,TypeError):
            raise Hold("Exact Git ancestry unavailable or invalid.") from None
    def current_main(self):
        req=urllib.request.Request("https://api.github.com/repos/TanBuiDev/covie-marketplace/commits/main",
                headers={"User-Agent":"CoVie-v051-maintenance","Accept":"application/vnd.github+json"})
        try:
            with urllib.request.urlopen(req,timeout=20) as r:
                return json.loads(r.read(2*1024*1024).decode())["sha"]
        except (OSError,ValueError,KeyError):
            raise Hold("Could not verify current repository main.") from None

    def health_all(self, enabled=False):
        self.services()
        status=json.loads((ROOT/"logs/health.json").read_text())
        require(not status["failed"] and 0<=time.time()-status["time"]<=180,"Monitor stale or unhealthy.")
        self.http("https://covie.tanbui.io.vn/api/v1/health")
        self.http("https://covie.tanbui.io.vn/sw.js")
        self.api_environment(enabled)
        self.verify_web_runtime()


@contextlib.contextmanager
def operator_lock(maintenance):
    import fcntl
    p=maintenance/"operator.lock"
    fd=os.open(p,os.O_RDWR|os.O_CREAT|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"r+b") as f:
        private(p)
        try:
            fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError:
            raise Hold("V051 operator is already running.") from None
        yield


def validate_hold(hold,candidate):
    require(hold["candidate_revision"]==candidate and REV.fullmatch(hold["prior_revision"])
            and hold["prior_revision"]!=candidate,"Invalid prior/candidate revision.")
    require(hold["expected_web_trust_forwarded_ip"] is True,"Existing approved web trust flag must remain enabled.")
    for k in HOLD_KEYS-{"expires_epoch","prior_revision","candidate_revision","expected_web_trust_forwarded_ip"}:
        check_hash(hold[k])


def prepublication_hold(maintenance,hold,hold_digest):
    require(not os.path.lexists(ROOT/"pause-updates"),"Already paused; do not commandeer someone else's pause.")
    j=Journal(maintenance/"state.json",{"hold_sha256":hold_digest,"phase":"pause-preflight",
            "prior_revision":hold["prior_revision"],"candidate_revision":hold["candidate_revision"]})
    h=AltareHost(maintenance,hold,j)
    h.health_all()
    h.verify_ancestry()
    require(h.active.read_text().strip()==hold["prior_revision"] and
            h.current_main()==hold["prior_revision"] and sha_file(h.jar)==hold["prior_api_sha256"] and
            sha_file(h.launcher)==hold["launcher_sha256"] and
            h.controls_match() and
            tree_hash(h.web)==hold["prior_web_tree_sha256"] and not h.release.exists() and
            not (ROOT/"retention-request.json").exists(),"Prior release changed before hold.")
    sample=ROOT/"altare-quota.json"
    private(sample)
    require(sample.stat().st_size<=1024,"Unexpected quota sample size.")
    sample_sha=sha_file(sample)
    quota=h.space.inspect(ROOT)
    require(sha_file(sample)==sample_sha and quota["app_quota_status"]=="measured" and quota["physical_free_bytes"]>=1536*1024**2
            and quota["app_free_bytes"]>=1536*1024**2,"Verified tenant headroom required before publication.")
    require(time.time()<hold["expires_epoch"],"Hold approval expired before pause.")
    j.mark("pause-intent")
    fd=os.open(h.marker,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,"wb") as marker:
        os.fsync(marker.fileno())
        st=os.fstat(marker.fileno())
    sync_dir(ROOT)
    since=int(time.time())
    j.mark("pause-awaiting-heartbeat",pause_identity=[st.st_dev,st.st_ino],pause_created_epoch=since)
    stamp=h.latest_paused(since)
    with h.manual_release_lock():
        h.baseline()
        h.services()
        require(h.current_main()==hold["prior_revision"],"Main changed during pre-publication hold.")
        h.verify_ancestry()
        j.mark("paused",paused_heartbeat_epoch=stamp)


def verify_evidence(path,digest):
    private(path)
    check_hash(digest)
    require(0<path.stat().st_size<=8*1024*1024 and sha_file(path)==digest,
            "Reviewed evidence file missing or modified.")


def final_unpause(host,journal,plan):
    with host.manual_release_lock():
        authorize_unpause(host,journal,plan)
    await_current(host,journal)


def authorize_unpause(host,journal,plan):
    require(journal.data["phase"] in ("awaiting-capability-proof","awaiting-enabled-proof","emergency-awaiting-off-proof"),"Candidate not ready for finalize.")
    if journal.data["phase"]=="emergency-awaiting-off-proof":
        require(plan.get("emergency_sha256")==journal.data.get("emergency_sha256"),"Emergency finalize plan mismatch.")
    enabled=journal.data["phase"]=="awaiting-enabled-proof"
    require(plan["expected_enhanced_writes_enabled"] is enabled,"Finalize flag expectation differs.")
    host.marker_owned()
    require(plan["hold_sha256"]==journal.data["hold_sha256"] and
            plan["upgrade_sha256"]==journal.data["upgrade_sha256"],"Finalize plan mismatch.")
    capability_evidence(host.maintenance/"capability-evidence.json",plan["capability_evidence_sha256"],
                        host.hold["candidate_revision"],enabled,journal.data["updated_epoch"])
    expected_launcher=journal.data["enabled_launcher_sha256"] if enabled else host.hold["launcher_sha256"]
    host.active_v051()
    require(sha_file(host.launcher)==expected_launcher and
            not (ROOT/"retention-request.json").exists(),"Final active state changed.")
    host.health_all(enabled)
    host.latest_paused(journal.data["pause_created_epoch"],wait=False)
    capability_evidence(host.maintenance/"capability-evidence.json",plan["capability_evidence_sha256"],
                        host.hold["candidate_revision"],enabled,journal.data["updated_epoch"])
    require(time.time()<plan["expires_epoch"],"Finalize approval expired before unpause.")
    journal.mark("unpause-intent",enhanced_enabled=enabled)
    host.marker_owned()
    host.marker.unlink()
    sync_dir(ROOT)


def await_current(host,journal):
    # Evidence of unpause request is not evidence of a fresh updater poll.
    deadline=time.monotonic()+360
    after=int(time.time())
    import calendar
    while time.monotonic()<deadline:
        with (ROOT/"logs/demo-update.log").open("rb") as f:
            f.seek(max(0,(ROOT/"logs/demo-update.log").stat().st_size-131072))
            log=f.read().decode("ascii",errors="ignore")
        stamps=re.findall(r"(?m)^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) current "+
                         re.escape(host.hold["candidate_revision"])+r"$",log)
        if any(calendar.timegm(time.strptime(s,"%Y-%m-%dT%H:%M:%SZ"))>after for s in stamps):
            try:
                with host.manual_release_lock():
                    host.active_v051(require_marker=False)
                    expected=journal.data["enabled_launcher_sha256"] if journal.data["enhanced_enabled"] else host.hold["launcher_sha256"]
                    require(sha_file(host.launcher)==expected and not os.path.lexists(host.marker)
                            and not (ROOT/"retention-request.json").exists(),"Post-unpause runtime drift.")
                    host.health_all(journal.data["enhanced_enabled"])
                    journal.mark("serving-on" if journal.data["enhanced_enabled"] else "serving-off")
                    return
            except BaseException:
                journal.mark("hold-post-unpause-drift")
                raise
        time.sleep(3)
    journal.mark("hold-unpause-unverified")
    raise Hold("Updater intent restored but fresh current heartbeat not verified.")


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=("dry-run","hold","upgrade","enable","disable","finalize","emergency-disable","emergency-finalize"))
    p.add_argument("--candidate")
    p.add_argument("--approved-hold-sha256")
    p.add_argument("--approved-stage-sha256")
    a=p.parse_args()
    if a.action=="dry-run":
        print("\n".join(f"{n}. {s}" for n,s in enumerate(DRY_STEPS,1)))
        return 0
    try:
        require(os.name=="posix" and os.geteuid()==0,"Altare root-only, no execution on local Windows.")
        import signal
        def interrupted(signum,frame):
            raise KeyboardInterrupt()
        signal.signal(signal.SIGTERM,interrupted)
        signal.signal(signal.SIGHUP,interrupted)
        os.umask(0o077)
        require(a.candidate and REV.fullmatch(a.candidate), "Exact candidate SHA required.")
        private(ROOT/"maintenance-v051",True)
        maintenance=ROOT/"maintenance-v051"/a.candidate
        private(maintenance,True)
        hold=load_approval(maintenance/"hold.json",a.approved_hold_sha256,HOLD_KEYS,
                           allow_expired=a.action in ("emergency-disable","emergency-finalize"))
        validate_hold(hold,a.candidate)
        with operator_lock(maintenance):
            if a.action=="hold":
                prepublication_hold(maintenance,hold,a.approved_hold_sha256)
            else:
                j=Journal(maintenance/"state.json")
                require(j.data["hold_sha256"]==a.approved_hold_sha256,"Hold approval changed.")
                h=AltareHost(maintenance,hold,j)
                if a.action=="upgrade":
                    plan=load_approval(maintenance/"upgrade.json",a.approved_stage_sha256,UPGRADE_KEYS)
                    require(plan["hold_sha256"]==a.approved_hold_sha256,"Upgrade approval not bound to hold.")
                    require(plan["dispose_rehearsal_clone"] is True and plan["exclusive_db_writer_window_approved"] is True,
                            "Explicit clone cleanup and exclusive no-other-writers window approval required.")
                    require(type(plan["backup_retain_until_epoch"]) is int and plan["backup_retain_until_epoch"]>plan["expires_epoch"]
                            and plan["private_backup_only"] is True,"Explicit private backup retention window required.")
                    for k in UPGRADE_KEYS-{"expires_epoch","dispose_rehearsal_clone","exclusive_db_writer_window_approved","backup_retain_until_epoch","private_backup_only"}:
                        check_hash(plan[k])
                    verify_evidence(maintenance/"ci-evidence.json",plan["ci_provenance_sha256"])
                    ci=json.loads((maintenance/"ci-evidence.json").read_text())
                    require(ci.get("candidate_revision")==hold["candidate_revision"] and
                            ci.get("ci_conclusion")=="success" and ci.get("codeql_conclusion")=="success" and
                            ci.get("bundle_conclusion")=="success" and
                            all(type(ci.get(key)) is int and ci[key]>0 for key in ("ci_run_id","codeql_run_id","bundle_run_id")) and
                            ci.get("candidate_api_sha256")==plan["candidate_api_sha256"] and
                            ci.get("candidate_web_sha256")==plan["candidate_web_sha256"],
                            "Exact reviewer CI/security/package attestation differs.")
                    verify_evidence(maintenance/"clone-procedure-review.json",plan["reviewed_clone_procedure_sha256"])
                    clone_review=json.loads((maintenance/"clone-procedure-review.json").read_text())
                    require(clone_review.get("pg_major")==18 and clone_review.get("private_loopback_port")==55351 and
                            clone_review.get("source_db_role_unchanged") is True and
                            clone_review.get("exclusive_db_writer_window_confirmed") is True and
                            clone_review.get("disposable_host_style_rehearsal_passed") is True and
                            clone_review.get("disposable_v051_migrator_rehearsal_passed") is True and
                            clone_review.get("no_production_service_credentials_in_clone") is True,
                            "Clone procedure review incomplete.")
                    h.upgrade_plan=plan
                    require(h.current_main()==hold["candidate_revision"],"Candidate is not current main.")
                    require(j.data["phase"]=="paused","Previous attempt must be reviewed, no retry.")
                    j.mark("paused",upgrade_sha256=a.approved_stage_sha256,
                           candidate_api_sha256=plan["candidate_api_sha256"])
                    run_upgrade(h,j)
                elif a.action in ("enable","disable"):
                    plan=load_approval(maintenance/"enable.json",a.approved_stage_sha256,ENABLE_KEYS)
                    require(plan["hold_sha256"]==a.approved_hold_sha256 and
                            plan["upgrade_sha256"]==j.data["upgrade_sha256"] and
                            plan["enable_enhanced_writes"] is True,"Enable plan mismatch.")
                    with h.manual_release_lock():
                        if a.action=="enable":
                            run_enable(h,j,plan,a.approved_stage_sha256)
                        else:
                            run_disable(h,j,a.approved_stage_sha256)
                elif a.action=="emergency-disable":
                    plan=load_approval(maintenance/"emergency-off.json",a.approved_stage_sha256,EMERGENCY_KEYS)
                    run_emergency_disable(h,j,plan,a.approved_stage_sha256)
                elif a.action=="emergency-finalize":
                    plan=load_approval(maintenance/"emergency-finalize.json",a.approved_stage_sha256,EMERGENCY_FINAL_KEYS)
                    require(j.data["phase"]=="emergency-awaiting-off-proof","Emergency OFF not yet verified.")
                    final_unpause(h,j,plan)
                else:
                    plan=load_approval(maintenance/"finalize.json",a.approved_stage_sha256,FINAL_KEYS)
                    try:
                        final_unpause(h,j,plan)
                    except BaseException:
                        if j.data["phase"]=="awaiting-enabled-proof":
                            # Approved enable includes rollback of this exact flag. A failed ON
                            # capability/health checkpoint must return to the same V051 API OFF.
                            with h.manual_release_lock():
                                run_disable(h,j,j.data["enable_sha256"])
                        raise
        print("Verified stage completed; consult next approved checkpoint.")
        return 0
    except (Hold,OSError,ValueError,KeyError,TypeError,KeyboardInterrupt):
        print("V051 maintenance held; preserve the private journal and deliberate pause. No automatic database restore.")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
