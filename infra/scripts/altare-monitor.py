"""Private local health checks. No public admin endpoint or external delivery."""
import json
import os
from pathlib import Path
import shutil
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

def inspect():
    free = shutil.disk_usage(ROOT).free // (1024**2)
    checks = {
        "supervisor": command("./ctl","status","api","db","redis","store","edge","webv2","demo-update"),
        "postgres": command("pg_isready","-q","-h","127.0.0.1","-p","5433","-d","covie_demo"),
        "redis_auth": redis(),
        "minio_live": web("http://127.0.0.1:9000/minio/health/live"),
        "api": web("http://127.0.0.1:8081/api/v1/health"),
        "web": web("http://127.0.0.1:3002/sw.js"),
        "public": web("https://covie.tanbui.io.vn/api/v1/health"),
        "origin_valid_30d": command("openssl","x509","-checkend","2592000","-noout","-in","secrets/origin.crt"),
        "release_space": free >= 1024,
    }
    return {"time":int(time.time()),"free_mib":free,"failed":[k for k,v in checks.items() if not v]}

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
