"""Read-only disk decisions for CoVie. 'host' is the backing FS, NOT Altare's app quota."""
import argparse
import json
import os
import stat
import tarfile
import time
from pathlib import Path

MIB = 1 << 20
PRE_FLOOR = 1024 * MIB
POST_FLOOR = 768 * MIB
RESERVE = 256 * MIB  # working room for running services during activation/rollback
MAX_WEB = 768 * MIB
MAX_MEMBERS = 50000
MAX_AGE = 300


def inspect(root, now=None):
    now = time.time() if now is None else now
    try:
        fs = os.statvfs(root)
        physical = fs.f_bavail * fs.f_frsize
    except OSError:
        physical = None
    # Local operator opt-in; default demo updater has no control-plane token.
    gate = root / "require-app-quota"
    try:
        gate.lstat()
        enforce = True
    except FileNotFoundError:
        enforce = False
    except OSError:
        enforce = True
    status, free, limit = "not_measured", None, None
    try:
        # Never read from a symlink, FIFO, large or non-owner-controlled input.
        fd = os.open(root / "altare-quota.json", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as inp:
            statbuf = os.fstat(inp.fileno())
            if not stat.S_ISREG(statbuf.st_mode) or statbuf.st_uid != os.geteuid() or statbuf.st_mode & 0o022:
                raise ValueError
            data = inp.read(1025)
        if len(data) > 1024:
            raise ValueError
        record = json.loads(data)
        if not isinstance(record, dict) or record.get("source") != "altare-control-plane":
            raise ValueError
        cap, used, measured = (record[k] for k in ("limit_bytes", "used_bytes", "observed_at"))
        if any(type(x) is not int for x in (cap, used, measured)) or cap <= 0 or used < 0:
            raise ValueError
        if measured > now:
            raise ValueError
        if now - measured > MAX_AGE:
            status = "stale"
        else:
            status, free, limit = "measured", max(0, cap - used), cap
    except FileNotFoundError:
        pass
    except (OSError, ValueError, TypeError, KeyError, UnicodeError):
        status = "invalid"
    return {"physical_free_bytes": physical, "app_quota_status": status,
            "app_free_bytes": free, "app_limit_bytes": limit,
            "quota_enforcement": "required" if enforce else "physical_only"}


def decide(s, required, staged=0):
    """Do not subtract existing artifacts from physical free a second time.
    Their size can be absent from control-plane usage; subtract it there conservatively.
    """
    if required < 0 or staged < 0:
        raise ValueError("invalid size")
    if s["physical_free_bytes"] is None:
        return "physical_free_unknown"
    if s["physical_free_bytes"] < required:
        return "physical_headroom_low"
    if s["quota_enforcement"] == "required":
        if s["app_quota_status"] != "measured":
            return "app_quota_" + s["app_quota_status"]
        if s["app_free_bytes"] < required + staged:
            return "app_quota_headroom_low"
    return None


def download_headroom(packed):
    if type(packed) is not int or packed <= 0:
        raise ValueError("invalid download size")
    return max(PRE_FLOOR, packed + POST_FLOOR)


def expanded_bytes(archive, block):
    size = total = count = 0
    with tarfile.open(archive, "r|gz") as web:
        for item in web:
            count += 1
            size += item.size
            if count > MAX_MEMBERS or size > MAX_WEB or item.size < 0:
                raise ValueError("archive_bounds")
            # Round each file up and allow a metadata block per member (including directories).
            total += block + ((item.size + block - 1) // block) * block
    return total


def activation(root, folder):
    old = (root / "covie-api-0.1.0-SNAPSHOT.jar").stat().st_size
    fs = os.statvfs(root)
    block = max(4096, fs.f_frsize, fs.f_bsize)
    packed = sum((folder / n).stat().st_size for n in ("api.jar", "SHA256SUMS"))
    web_bytes = 0
    if (folder / "web.tgz").exists():
        packed += (folder / "web.tgz").stat().st_size
        web_bytes = expanded_bytes(folder / "web.tgz", block)
    # prior.jar copy + a second jar on rollback; prior-web is moved on this same FS.
    required = max(POST_FLOOR, web_bytes + 2 * old + RESERVE)
    return decide(inspect(root), required, packed), required


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("folder", nargs="?", type=Path)
    group.add_argument("--before-upload", type=int, metavar="BYTES")
    args = parser.parse_args()
    try:
        if args.before_upload is not None:
            required = download_headroom(args.before_upload)
            reason = decide(inspect(Path.cwd()), required)
        else:
            reason, required = activation(Path.cwd(), args.folder)
    except (OSError, ValueError, EOFError, tarfile.TarError):
        print("Release held: invalid or unavailable disk/archive measurement")
        return 1
    if reason:
        print(f"Release held: {reason} (need {required // MIB} MiB headroom)")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
