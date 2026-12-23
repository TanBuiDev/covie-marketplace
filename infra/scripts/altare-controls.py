"""Build or install an explicit CoVie host-controls bundle; never reload/stop services."""
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import tempfile

# Dependencies FIRST. Running business services and their config/secrets are never targets.
TARGETS = (
    ("altare_space.py", "altare_space.py"),
    ("altare-release-retention.py", "release-retention.py"),
    ("altare-release.sh", "release.sh"),
    ("altare-monitor.py", "monitor.py"),
    ("altare-update.py", "update.py"),
)
INSTALLER = "install-controls.py"
ORDER = tuple(target for _, target in TARGETS)


def digest(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024*1024:
        raise ValueError("invalid bundle file: " + path.name)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pack(source, output, revision):
    if re.fullmatch("[0-9a-f]{40}", revision) is None:
        raise ValueError("invalid revision")
    output.mkdir(mode=0o700, parents=False, exist_ok=False)
    for origin, target in (*TARGETS, ("altare-controls.py", INSTALLER)):
        shutil.copyfile(source / origin, output / target)
    (output / "REVISION").write_text(revision+"\n")
    paths = (*ORDER, INSTALLER, "REVISION")
    (output / "SHA256SUMS").write_text("".join(f"{digest(output/name)}  {name}\n" for name in paths))


def verify(bundle, revision):
    expected = {*ORDER, INSTALLER, "REVISION"}
    if {p.name for p in bundle.iterdir()} != expected | {"SHA256SUMS"}:
        raise ValueError("unexpected bundle inventory")
    digest(bundle / "SHA256SUMS")
    wanted = {f"{digest(bundle/name)}  {name}" for name in expected}
    lines = (bundle / "SHA256SUMS").read_text().splitlines()
    if len(lines) != len(wanted) or set(lines) != wanted:
        raise ValueError("controls checksum mismatch")
    if re.fullmatch("[0-9a-f]{40}", revision) is None or (bundle / "REVISION").read_text().strip() != revision:
        raise ValueError("controls revision mismatch")
    for name in (*ORDER,INSTALLER):
        if name.endswith(".py"):
            compile((bundle / name).read_bytes(), name, "exec")
    subprocess.run(["bash","-n",str(bundle/"release.sh")],check=True)


@contextlib.contextmanager
def held(path):
    fd = os.open(path, os.O_CREAT | os.O_NOFOLLOW | os.O_RDWR, 0o600)
    try:
        try:
            fcntl.flock(fd,fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise ValueError("controls held; lock busy: " + path.name) from None
        yield
    finally:
        os.close(fd)


def flush(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def restore(root, name):
    """Explicit operator recovery after an interrupted multi-file upgrade."""
    if re.fullmatch(r"\.controls-before-[0-9a-f]{8}-[a-zA-Z0-9_-]+", name) is None:
        raise ValueError("invalid backup folder")
    backup = root/name
    if backup.is_symlink() or not backup.is_dir() or backup.stat().st_uid!=os.geteuid() or backup.stat().st_mode & 0o077:
        raise ValueError("unsafe backup folder")
    with held(root/".update.lock"), held(root/".release.lock"):
        digest(backup/"inventory.json")
        inv = json.loads((backup/"inventory.json").read_text())
        if not isinstance(inv,dict) or not inv or not set(inv)<=set(ORDER):
            raise ValueError("invalid rollback inventory")
        todo=[]
        for target in ORDER:
            if target not in inv:
                continue
            entry=inv[target]
            if not isinstance(entry,dict) or set(entry)!={"old","new"} or not isinstance(entry["new"],str) or re.fullmatch("[0-9a-f]{64}",entry["new"]) is None:
                raise ValueError("invalid rollback hash")
            before=entry["old"]; dest=root/target
            if before is not None and (not isinstance(before,str) or digest(backup/target)!=before):
                raise ValueError("old control backup mismatch")
            if dest.is_symlink():
                raise ValueError("unexpected control symlink")
            cur=digest(dest) if dest.exists() else None
            if cur==before:
                continue
            if cur!=entry["new"]:
                raise ValueError("control changed outside this install; review manually")
            todo.append((target,before))
        with tempfile.TemporaryDirectory(prefix=".controls-recover-",dir=root) as temp:
            stage=Path(temp)
            for target,before in reversed(todo):
                if before is None:
                    (root/target).unlink()
                else:
                    shutil.copy2(backup/target,stage/target)
                    flush(stage/target)
                    os.replace(stage/target,root/target)
        flush(root)
        return "previous control set verified and restored"


def install(bundle, root, revision):
    verify(bundle, revision)
    if not root.is_dir() or not (root/"active-demo").is_file():
        raise ValueError("not an existing CoVie sandbox")
    # Daemon owns .update.lock for its lifetime. Never try to stop or evict it.
    with held(root/".update.lock"), held(root/".release.lock"):
        for name in ORDER:
            dest = root/name
            if dest.is_symlink() or (dest.exists() and not dest.is_file()):
                raise ValueError("unexpected existing control: "+name)
        changed = [n for n in ORDER if not (root/n).exists() or digest(root/n)!=digest(bundle/n)]
        if not changed:
            return "unchanged"
        backup = Path(tempfile.mkdtemp(prefix=".controls-before-"+revision[:8]+"-",dir=root))
        changed_done = []
        with tempfile.TemporaryDirectory(prefix=".controls-stage-",dir=root) as tmp:
            staged = Path(tmp)
            for name in changed:
                dest = root/name
                if dest.exists():
                    shutil.copy2(dest, backup/name)
                shutil.copyfile(bundle/name, staged/name)
                (staged/name).chmod(stat.S_IRUSR | stat.S_IWUSR |
                                    (stat.S_IXUSR if name.endswith(".sh") else 0))
                if digest(staged/name) != digest(bundle/name):
                    raise ValueError("staging checksum mismatch")
            # Complete, durable pre-image BEFORE the first rename; recovery is replayable.
            inventory = {n: {"old": digest(backup/n) if (backup/n).exists() else None,
                             "new": digest(staged/n)} for n in changed}
            (backup/"inventory.json").write_text(json.dumps(inventory))
            for prev in backup.iterdir():
                flush(prev)
            for new in staged.iterdir():
                flush(new)
            flush(backup); flush(root)
            print("control rollback inventory:",backup.name,flush=True)
            try:
                for name in changed:
                    os.replace(staged/name,root/name)
                    changed_done.append(name)
                flush(root)
            except OSError:
                for name in reversed(changed_done):
                    if (backup/name).exists():
                        shutil.copy2(backup/name, staged/("restore-"+name))
                        os.replace(staged/("restore-"+name),root/name)
                    else:
                        (root/name).unlink()
                flush(root)
                raise
        return "installed; previous files: "+backup.name


def main():
    p=argparse.ArgumentParser()
    sub=p.add_subparsers(dest="kind",required=True)
    build=sub.add_parser("pack")
    build.add_argument("directory",type=Path)
    build.add_argument("--revision",required=True)
    apply=sub.add_parser("install")
    apply.add_argument("--revision",required=True)
    recover=sub.add_parser("restore")
    recover.add_argument("backup_name")
    args=p.parse_args()
    try:
        source=Path(__file__).resolve().parent
        if args.kind=="pack":
            pack(source,args.directory,args.revision)
        else:
            if os.geteuid()!=0:
                raise ValueError("operator install requires sandbox root")
            if args.kind=="restore":
                print(restore(Path("/opt/covie"),args.backup_name))
            else:
                print(install(source,Path("/opt/covie"),args.revision))
    except (OSError,ValueError,subprocess.CalledProcessError) as error:
        print("Controls not activated:",error)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
