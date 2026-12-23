#!/usr/bin/env python3
"""Plan default; opt in with the exact digest of a reviewed plan. Linux only."""
import argparse
import contextlib
import datetime
import fcntl
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import urllib.request
from pathlib import Path

ROOT = Path("/opt/covie")
REV = re.compile(r"[0-9a-f]{40}")
SUCCESS = re.compile(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) deployed ([0-9a-f]{40})")
SERVICES = {"api", "db", "demo-monitor", "demo-update", "edge", "redis", "store", "webv2"}


class Blocked(RuntimeError):
    pass


def require(ok, message):
    if not ok:
        raise Blocked(message)


def regular(path):
    return stat.S_ISREG(path.lstat().st_mode) and path.stat().st_nlink == 1


def realdir(path):
    return stat.S_ISDIR(path.lstat().st_mode) and path.resolve(strict=True) == path


def deploy_history(root):
    log = root / "logs" / "demo-update.log"
    require(realdir(log.parent) and regular(log), "untrusted updater log")
    last, history, stamps = "", [], []
    with log.open(encoding="utf8") as stream:
        for line in stream:
            line = line.rstrip("\n")
            found = SUCCESS.fullmatch(line)
            if found:
                require(last == "Demo release healthy", "deployment without adjacent health evidence")
                stamp = datetime.datetime.strptime(found[1], "%Y-%m-%dT%H:%M:%SZ")
                require(not stamps or stamp > stamps[-1], "ambiguous deployment order")
                history.append(found[2])
                stamps.append(stamp)
            last = line
    require(len(history) >= 3 and len(history) == len(set(history)), "insufficient or duplicate history")
    return history


def mounts():
    def unescape(s):
        return re.sub(r"\\([0-7]{3})", lambda m: chr(int(m[1], 8)), s)
    with open("/proc/self/mountinfo", encoding="utf8") as f:
        return {Path(unescape(line.split()[4])) for line in f}


def inventory(path, mountpoints):
    """Only final artefacts, no hard links, devices, stray files, or embedded mounts."""
    require(realdir(path) and path.stat().st_dev == path.parent.stat().st_dev, "release is not local directory")
    require(not any(m == path or path in m.parents for m in mountpoints), "release contains a mount")
    require({p.name for p in path.iterdir()} == {"prior.jar", "prior-web"}, "not a completed full release")
    w = path / "prior-web"
    require(realdir(w), "not a rollback web tree")
    for marker in [path / "prior.jar", w / "server.js", w / ".next/BUILD_ID", w / "public/sw.js"]:
        require(marker.resolve(strict=True) == marker and regular(marker) and marker.stat().st_size > 0, "missing rollback marker")
    header = path.lstat()
    size = header.st_blocks * 512
    # Fingerprint metadata only (including ctime for an edit that restores its old mtime).
    # Canonically encode relative names; do not read or log file contents or link targets.
    def row(relative, st):
        return (relative, st.st_dev, st.st_ino, st.st_mode, st.st_size,
                st.st_mtime_ns, st.st_ctime_ns)

    rows = [row(".", header)]
    stack = [(path, "")]
    while stack:
        directory, prefix = stack.pop()
        with os.scandir(directory) as listing:
            for item in listing:
                st = item.stat(follow_symlinks=False)
                relative = prefix + item.name
                rows.append(row(relative, st))
                size += st.st_blocks * 512
                require(st.st_dev == header.st_dev, "different device")
                if stat.S_ISDIR(st.st_mode):
                    stack.append((item.path, relative + "/"))
                elif stat.S_ISREG(st.st_mode):
                    require(st.st_nlink == 1, "hard-linked release file")
                elif stat.S_ISLNK(st.st_mode):
                    # pnpm uses internal links. Never follow them when counting or deleting.
                    require(Path(item.path).resolve(strict=True).is_relative_to(w), "unresolved or external release link")
                else:
                    raise Blocked("special file")
    fingerprint = hashlib.sha256()
    for entry in sorted(rows):
        fingerprint.update(json.dumps(entry, ensure_ascii=True, separators=(",", ":")).encode("ascii") + b"\n")
    return {"id": path.name, "bytes": size, "dev": header.st_dev, "ino": header.st_ino,
            "mtime_ns": header.st_mtime_ns, "tree_sha256": fingerprint.hexdigest()}


def plan(root, mountpoints=None):
    base = root / "releases"
    active = root / "active-demo"
    require(realdir(root) and realdir(base) and regular(active), "unsafe release roots")
    require(not os.path.lexists(root / "active-demo.new"), "active transition pending")
    require(not os.path.lexists(root / "pause-updates"), "maintenance pause active")
    history = deploy_history(root)
    current = active.read_text().strip()
    require(history[-1] == current and REV.fullmatch(current), "active release not last known healthy")
    protected = history[-3:][::-1]
    # Current executable/web live outside releases. The newest dirs contain their predecessors' bits.
    mountpoints = mounts() if mountpoints is None else mountpoints
    require(base not in mountpoints and base.stat().st_dev == root.stat().st_dev,
            "unexpected release-root mount")
    entries = {p.name: p for p in base.iterdir()}
    rollback_trees = {}
    for rev in protected:
        require(rev in entries, "required rollback directory absent")
        rollback_trees[rev] = inventory(entries[rev], mountpoints)["tree_sha256"]
    keep = dict.fromkeys(protected, "recent confirmed deployment / rollback")
    candidates = []
    for name, p in sorted(entries.items()):
        if name in keep:
            continue
        if not REV.fullmatch(name) or name not in history:
            keep[name] = "unconfirmed or in flight"
            continue
        try:
            candidates.append(inventory(p, mountpoints))
        except (Blocked, OSError, RuntimeError):
            keep[name] = "incomplete or unsafe"
    doc = {"active": current, "recent_confirmed": protected, "rollback_trees": rollback_trees,
           "preserved": keep, "eligible": candidates,
           "eligible_bytes": sum(x["bytes"] for x in candidates)}
    doc["approval_digest"] = hashlib.sha256(json.dumps(doc, sort_keys=True).encode()).hexdigest()
    return doc


@contextlib.contextmanager
def locks(root, update_fd=None):
    # Updater owns .update.lock for its lifetime. Never unlock its inherited open-file description.
    with contextlib.ExitStack() as stack:
        for name, handed_fd in [(".update.lock", update_fd), (".release.lock", None)]:
            p = root / name
            require(regular(p), "lock missing or unsafe")
            fd = (os.dup(handed_fd) if handed_fd is not None
                  else os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC))
            stack.callback(os.close, fd)
            require(os.path.samestat(p.stat(), os.fstat(fd)), "wrong lock inode")
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as e:
                raise Blocked("updater or release is busy") from e
        yield


def health(root):
    s = subprocess.run([str(root / "ctl"), "status"], cwd=root, check=True, timeout=10,
                       stdin=subprocess.DEVNULL, capture_output=True, text=True)
    rows = [row.split() for row in s.stdout.splitlines() if row.strip()]
    require(len(rows) == len(SERVICES) and {r[0] for r in rows} == SERVICES and
            all(len(r) > 1 and r[1] == "RUNNING" for r in rows), "service not healthy")
    for url in ["http://127.0.0.1:8081/api/v1/health", "http://127.0.0.1:3002/sw.js"]:
        with urllib.request.urlopen(url, timeout=8) as response:
            require(response.geturl() == url and response.status == 200, "service probe failed")


def apply(root, digest, update_fd=None, probe=health):
    require(shutil.rmtree.avoids_symlink_attacks, "fd-safe deletion unavailable")
    require(re.fullmatch("[a-f0-9]{64}", digest), "explicit dry-run digest required")
    require(realdir(root), "unsafe root")
    with locks(root, update_fd):
        probe(root)
        doc = plan(root)
        require(digest == doc["approval_digest"], "plan changed; run dry-run again")
        base = root / "releases"
        fd = os.open(base, os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            for c in doc["eligible"]:
                # All writers must honor these locks; additionally validate exact inode/tree/mounts.
                require(os.path.samestat(base.stat(), os.fstat(fd)), "release root changed")
                require((root / "active-demo").read_text().strip() == doc["active"] and
                        not os.path.lexists(root / "pause-updates") and
                        not os.path.lexists(root / "active-demo.new"), "release changed or paused")
                name = c["id"]
                require(REV.fullmatch(name) and name not in doc["preserved"] and
                        c == inventory(base / name, mounts()), "candidate changed")
                shutil.rmtree(name, dir_fd=fd)
                print("removed verified old rollback dir", name, flush=True)
                probe(root)  # stop at first unhealthy condition; never delete through a failure
        finally:
            os.close(fd)
        return doc


def consume_request(root, update_fd=None, probe=health):
    """Local administrator attests an independently restored, still-current offline backup."""
    path = root / "retention-request.json"
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        st = os.fstat(fd)
        require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1 and
                st.st_uid == 0 and stat.S_IMODE(st.st_mode) == 0o600 and 0 < st.st_size <= 2048,
                "request must be a private root-owned regular file")
        data = os.read(fd, 2049)
        require(len(data) == st.st_size and os.path.samestat(st, path.lstat()),
                "request changed")
        # One shot: no retries after failed backup evidence, failed health, or plan drift.
        path.unlink()
    finally:
        os.close(fd)
    doc = json.loads(data)
    require(isinstance(doc, dict) and set(doc) == {"plan", "backup"}, "invalid request shape")
    b = doc["backup"]
    require(isinstance(b, dict) and set(b) == {"source_head", "verified_utc", "dump_sha256", "media_sha256"},
            "invalid backup attestation")
    require(all(isinstance(v, str) and re.fullmatch("[a-f0-9]{64}", v)
                for v in [doc["plan"], b["dump_sha256"], b["media_sha256"]]),
            "invalid backup or plan digest")
    require(isinstance(b["source_head"], str) and REV.fullmatch(b["source_head"]) and
            regular(root / "active-demo") and b["source_head"] == (root / "active-demo").read_text().strip(),
            "backup not from current release")
    when = datetime.datetime.fromisoformat(b["verified_utc"])
    require(when.utcoffset() is not None, "missing backup timezone")
    seconds = (datetime.datetime.now(datetime.timezone.utc) - when).total_seconds()
    require(0 <= seconds <= 7200, "backup verification not fresh (2h)")
    return apply(root, doc["plan"], update_fd, probe)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--consume-request", action="store_true", help="consume the private reviewed-plan + verified-backup attestation")
    parser.add_argument("--update-lock-fd", type=int, help="only if passed by the running updater")
    args = parser.parse_args()
    if not args.consume_request:
        require(args.update_lock_fd is None, "inherited FD only for apply")
        health(ROOT)
        print(json.dumps({"mode": "read-only preview; rechecked under locks before apply", **plan(ROOT)}, indent=2))
    else:
        consume_request(ROOT, args.update_lock_fd)


if __name__ == "__main__":
    try:
        main()
    except (Blocked, OSError, subprocess.SubprocessError, TypeError, ValueError) as error:
        raise SystemExit("Retention blocked: " + str(error))
