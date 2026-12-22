"""Pull a successful main demo prerelease from the public repository without credentials."""
import fcntl
import hashlib
import json
import os
import re
import shutil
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


def download(rev, folder):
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
    if shutil.disk_usage(ROOT).free < 1024 ** 3:
        return "waiting for 1 GiB free space " + rev
    print("Downloading", rev, flush=True)
    with tempfile.TemporaryDirectory(dir=releases) as temp:
        folder = Path(temp)
        download(rev, folder)
        if shutil.disk_usage(ROOT).free < 768 * 1024 ** 2:
            return "space dropped during download"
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
                print(time.strftime("%FT%TZ", time.gmtime()), update(), flush=True)
            except Exception as error:
                # Redirect targets can contain signed URLs. Never log exception messages.
                print("Update failed", type(error).__name__, getattr(error, "code", ""), flush=True)
                if "--once" in sys.argv:
                    sys.exit(1)
            if "--once" in sys.argv:
                break
            time.sleep(300)
