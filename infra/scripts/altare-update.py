"""Pull a successful main demo prerelease from the public repository without credentials."""
import fcntl
import hashlib
import json
import os
import re
import altare_space as space
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path("/opt/covie")
REPO = "TanBuiDev/covie-marketplace"
API = "https://api.github.com/repos/" + REPO
FILES = {"api.jar": 180 << 20, "web.tgz": 180 << 20, "SHA256SUMS": 512}


def fetch(path):
    request = urllib.request.Request(API + path, headers={"User-Agent": "CoVie-demo"})
    with urllib.request.urlopen(request, timeout=25) as response:
        return json.load(response)


def verified_run(rev):
    runs = fetch("/actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=" + rev + "&per_page=1")["workflow_runs"]
    return bool(runs and runs[0]["head_sha"] == rev and runs[0]["head_branch"] == "main"
                and runs[0]["event"] == "push" and runs[0]["conclusion"] == "success")


def release_assets(rev):
    tag = "demo-" + rev
    release = fetch("/releases/tags/" + tag)
    if (release["draft"] or not release["prerelease"] or release["tag_name"] != tag
            or release["target_commitish"] != rev or release["author"]["login"] != "github-actions[bot]"):
        raise ValueError("unexpected release")
    assets = {a["name"]: a for a in release["assets"]}
    if set(assets) != set(FILES):
        raise ValueError("incomplete release")
    for name, limit in FILES.items():
        asset = assets[name]
        if not 0 < asset["size"] <= limit or asset["uploader"]["login"] != "github-actions[bot]":
            raise ValueError("invalid asset")
    return assets


def download(rev, folder, assets):
    tag = "demo-" + rev
    for name, limit in FILES.items():
        asset = assets[name]
        url = f"https://github.com/{REPO}/releases/download/{tag}/{name}"
        file = folder / name
        with urllib.request.urlopen(url, timeout=90) as response, file.open("xb") as out:
            if not response.url.startswith("https://"):
                raise ValueError("download requires TLS")
            while block := response.read(1 << 20):
                if out.tell() + len(block) > limit:
                    raise ValueError("oversized asset")
                out.write(block)
        with file.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if file.stat().st_size != asset["size"] or asset["digest"] != "sha256:" + digest:
            raise ValueError("asset digest mismatch")
    lines = (folder / "SHA256SUMS").read_text().splitlines()
    for name in ("api.jar", "web.tgz"):
        if assets[name]["digest"][7:] + "  " + name not in lines or len(lines) != 2:
            raise ValueError("manifest mismatch")


def update():
    if (ROOT / "pause-updates").exists():
        return "paused"
    rev = fetch("/commits/main")["sha"]
    if not re.fullmatch("[a-f0-9]{40}", rev):
        raise ValueError("invalid revision")
    active = ROOT / "active-demo"
    if active.exists() and active.read_text().strip() == rev:
        return "current " + rev
    releases = ROOT / "releases"
    target = releases / rev
    if target.exists():
        return "review previous attempt " + rev
    if not verified_run(rev):
        return "waiting for CI " + rev
    reason = space.decide(space.inspect(ROOT), space.PRE_FLOOR)
    if reason:
        return "waiting: " + reason + " " + rev
    assets = release_assets(rev)
    packed = sum(a["size"] for a in assets.values())
    # Preserve the old 1-GiB floor and leave at least 768 MiB after all downloads.
    reason = space.decide(space.inspect(ROOT), space.download_headroom(packed))
    if reason:
        return "waiting: " + reason + " " + rev
    print("Downloading", rev, flush=True)
    with tempfile.TemporaryDirectory(dir=releases) as temp:
        folder = Path(temp)
        download(rev, folder, assets)
        # Check exact expanded web + Java rollback size while the temp directory can
        # still be cleaned up. The installer repeats under lock for manual and CI use.
        reason, _ = space.activation(ROOT, folder)
        if reason:
            return "waiting after download: " + reason + " " + rev
        if (ROOT / "pause-updates").exists() or fetch("/commits/main")["sha"] != rev or not verified_run(rev):
            return "superseded or paused"
        folder.rename(target)
    subprocess.run(["bash", "release.sh", rev], cwd=ROOT, check=True)
    for name in FILES:
        (target / name).unlink(missing_ok=True)
    return "deployed " + rev


if __name__ == "__main__":
    os.umask(0o077)
    with (ROOT / ".update.lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        while True:
            try:
                status = update()
                print(time.strftime("%FT%TZ", time.gmtime()), status, flush=True)
                # Explicit, single-use operator plan only; never prune on deployment.
                if re.fullmatch(r"current [a-f0-9]{40}", status) and os.path.lexists(ROOT / "retention-request.json"):
                    subprocess.run([sys.executable, str(ROOT / "release-retention.py"), "--consume-request",
                                    "--update-lock-fd", str(lock.fileno())], cwd=ROOT,
                                   pass_fds=(lock.fileno(),), check=True)
            except Exception as error:
                # Redirect targets can contain signed URLs. Never log exception messages.
                print("Update failed", type(error).__name__, getattr(error, "code", ""), flush=True)
                if "--once" in sys.argv:
                    sys.exit(1)
            if "--once" in sys.argv:
                break
            time.sleep(300)
