"""Private local health checks. No public admin endpoint or external delivery."""
import json
import os
from pathlib import Path
import altare_space as space
import subprocess
import sys
import time
import urllib.request

ROOT = Path("/opt/covie")

def command(*args):
    try:
        return subprocess.run(args, timeout=8, stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False

def web(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent":"CoVie-Demo-Health/1.0"}),timeout=8) as r:
            return r.status == 200
    except (OSError,ValueError):
        return False

def redis():
    try:
        env={"REDISCLI_AUTH":(ROOT/"secrets/redis").read_text().strip()}
        return subprocess.check_output(["/usr/bin/redis-cli","-h","127.0.0.1","-p","6380","PING"],
            env=env, stderr=subprocess.DEVNULL, timeout=5).strip()==b"PONG"
    except (OSError, subprocess.SubprocessError):
        return False

def cgroup_resources(base=Path("/sys/fs/cgroup")):
    """Kernel counters since sandbox start, not a daily peak or a load test."""
    def count(name, field=None):
        try:
            value = (base / name).read_text()
            if field:
                value = dict(line.split() for line in value.splitlines())[field]
            value = int(value)
            return value if value >= 0 else None
        except (OSError, KeyError, ValueError):
            return None
    return {"memory_bytes": count("memory.current"), "memory_limit_bytes": count("memory.max"),
            "memory_peak_bytes": count("memory.peak"), "oom_kills": count("memory.events", "oom_kill"),
            "cpu_usage_usec": count("cpu.stat", "usage_usec"), "cpu_periods": count("cpu.stat", "nr_periods"),
            "cpu_throttled_periods": count("cpu.stat", "nr_throttled")}


def inspect():
    resource = space.inspect(ROOT)
    physical = resource["physical_free_bytes"]
    free = None if physical is None else physical // space.MIB
    hold = space.decide(resource, space.PRE_FLOOR)
    resource["release_floor_status"] = hold or "ok"
    # Only expose private monitor counters. A healthy MinIO process does not prove PUT capacity.
    resource["storage_write_capacity"] = "not_verified"
    resource["cgroup"] = cgroup_resources()
    cap, available = resource["app_limit_bytes"], resource["app_free_bytes"]
    resource["quota_warning_80pct"] = (available * 5 <= cap) if cap is not None else None
    checks = {
        "supervisor": command("./ctl","status","api","db","redis","store","edge","webv2","demo-update"),
        "postgres": command("pg_isready","-q","-h","127.0.0.1","-p","5433","-d","covie_demo"),
        "redis_auth": redis(),
        "minio_live": web("http://127.0.0.1:9000/minio/health/live"),
        "api": web("http://127.0.0.1:8081/api/v1/health"),
        "web": web("http://127.0.0.1:3002/sw.js"),
        "public": web("https://covie.tanbui.io.vn/api/v1/health"),
        "origin_valid_30d": command("openssl","x509","-checkend","2592000","-noout","-in","secrets/origin.crt"),
        "release_space": hold is None,
    }
    return {"time":int(time.time()),"free_mib":free,"resources":resource,"failed":[k for k,v in checks.items() if not v]}

if __name__ == "__main__":
    os.umask(0o077)
    os.chdir(ROOT)
    previous = None
    while True:
        try:
            report = inspect()
            if report["failed"] != previous:
                print(json.dumps(report),flush=True)
                previous=report["failed"]
            tmp=ROOT/"logs/health.tmp"
            tmp.write_text(json.dumps(report))
            tmp.replace(ROOT/"logs/health.json")
        except Exception as error:
            print("Monitor failed",type(error).__name__,flush=True)
        if "--once" in sys.argv:
            break
        time.sleep(60)
