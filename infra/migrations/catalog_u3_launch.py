"""CoVie Altare operator: capture a bucket-specific U3 credential from a real TTY only.
No secrets on command line, in shell history, in exported shell files or echoed to logs.
The active launcher is never touched by capture. See README-launch.md for separate opt-in.
"""
import argparse
import contextlib
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import warnings

BASE=Path("/opt/covie")
DIR=BASE/"secrets"
CONFIG=DIR/"u3-catalog.json"
HELPER=BASE/"catalog_u3_launch.py"
WRAPPER=BASE/"api"
BUCKET="covie-product-media"
KB="COVIE_U3_BUCKET"
KA="COVIE_U3_ACCESS_KEY_ID"
KS="COVIE_U3_SECRET_ACCESS_KEY"
KF="COVIE_U3_NEW_CATALOG_UPLOADS"
class Stop(Exception): pass
def need(ok,msg):
    if not ok: raise Stop(msg)

def parent_safe(path,private=False):
    for ancestor in (path, *path.parents):
        info=ancestor.lstat()
        need(stat.S_ISDIR(info.st_mode) and info.st_uid==0 and (info.st_mode&0o022)==0,
             "Unsafe or untrusted runtime directory.")
    if private: need((path.lstat().st_mode&0o777)==0o700, "Secret directory must already be root-owned 0700.")

def read_safe(path,mode,limit):
    parent_safe(path.parent,private=(path.parent==DIR))
    with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),"rb") as f:
        info=os.fstat(f.fileno())
        need(stat.S_ISREG(info.st_mode) and info.st_nlink==1 and info.st_uid==0 and info.st_gid==0
             and info.st_mode&0o7777==mode and info.st_size<=limit,"Runtime file has unsafe type, owner, mode or size.")
        b=f.read(limit+1); need(len(b)<=limit,"Runtime file is oversized."); return b

def validate(cfg):
    need(type(cfg) is dict and set(cfg)=={KA,KS,KB,KF} and cfg[KB]==BUCKET and cfg[KF] in ("true","false")
         and all(type(cfg[k]) is str and re.fullmatch(r"[!-~]{12,512}",cfg[k]) for k in (KA,KS)),
         "Incomplete or invalid U3 configuration.")
    return cfg
def read_config():
    return validate(json.loads(read_safe(CONFIG,0o600,4096)))
def atomic(path,data,mode,create):
    parent_safe(path.parent,private=(path.parent==DIR))
    fd,tmp=tempfile.mkstemp(prefix=".covie-u3-stage-",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as out:
            os.fchmod(out.fileno(),mode);os.fchown(out.fileno(),0,0);out.write(data);out.flush();os.fsync(out.fileno())
        if create:
            os.link(tmp,path,follow_symlinks=False) # refuse replacement, even in a race
        else:
            os.replace(tmp,path)
        dfd=os.open(path.parent,os.O_RDONLY|os.O_DIRECTORY)
        try: os.fsync(dfd)
        finally: os.close(dfd)
    finally:
        with contextlib.suppress(FileNotFoundError): os.unlink(tmp)
def persist(cfg,create):
    data=(json.dumps(validate(cfg),separators=(",",":"))+"\n").encode()
    atomic(CONFIG,data,0o600,create)
def capture():
    parent_safe(DIR,private=True)
    need(not os.path.lexists(CONFIG),"Configuration already exists; capture will not overwrite it.")
    need(sys.stdin.isatty() and sys.stderr.isatty(),"Requires direct interactive TTY with echo disabled; refusing piped input.")
    warnings.filterwarnings("error",category=getpass.GetPassWarning)
    a=getpass.getpass("U3 access key ID (hidden): "); s=getpass.getpass("U3 secret access key (hidden): ")
    persist({KB:BUCKET,KA:a,KS:s,KF:"false"},True)
    print("Captured in private server storage. New catalog uploads are OFF. No launcher change.")
def capture_stdin():
    parent_safe(DIR,private=True)
    need(not os.path.lexists(CONFIG),"Configuration already exists; not accepting input.")
    need(sys.stdin.isatty() is False and not os.environ.get("SSH_TTY") and os.environ.get("SSH_CONNECTION"),
         "Requires an authenticated, non-TTY SSH stdin channel.")
    vals=[]
    for _ in range(2):
        line=sys.stdin.buffer.readline(515)
        need(line.endswith(b"\n") and len(line)<=514,"Expected two bounded credential lines.")
        val=line[:-1].removesuffix(b"\r").decode("ascii")
        need(re.fullmatch(r"[!-~]{12,512}",val),"Invalid credential field.")
        vals.append(val)
    need(sys.stdin.buffer.read(1)==b"","Expected exactly two lines and EOF; nothing stored.")
    persist({KB:BUCKET,KA:vals[0],KS:vals[1],KF:"false"},True)
    print("Captured in private server storage. New catalog uploads are OFF. No launcher change.")
def set_writes(state):
    cfg=read_config()
    if cfg[KF]!=state: cfg[KF]=state; persist(cfg,False)
    print("Private config staged. Running API has not restarted.")
def exec_java(args):
    need(args and Path(args[0]).name=="java","Only the existing Java runtime may be launched.")
    cfg=read_config(); env=dict(os.environ);env.update(cfg)
    os.execvpe(args[0],args,env)
def attach(digest):
    need(re.fullmatch(r"[0-9a-f]{64}",digest),"Expected exact pre-approved launcher digest.")
    need(os.access("/usr/bin/python3",os.X_OK), "Trusted Python interpreter is unavailable.")
    cfg=read_config(); need(cfg[KF]=="false","Stage integration with new U3 uploads OFF.")
    read_safe(HELPER,0o700,64*1024)
    b=read_safe(WRAPPER,0o700,64*1024)
    need(hashlib.sha256(b).hexdigest()==digest,"Launcher changed; re-inspect before retry.")
    need(b.startswith(b"#!/bin/bash\n") and b.endswith(b"\n") and b"catalog_u3_launch.py" not in b,"Unknown launcher layout.")
    lines=b.splitlines(keepends=True); last=lines[-1]
    need(re.match(rb'^exec[ \t]+(?:java|/[-a-zA-Z0-9_./]+/java)[ \t]+',last) is not None
         and not last.rstrip().endswith(b"\\"),"Final exec is not a single recognized Java invocation.")
    new=b"".join(lines[:-1])+b"exec /usr/bin/python3 -I /opt/covie/catalog_u3_launch.py exec-java "+last.removeprefix(b"exec").lstrip()
    subprocess.run(["/bin/bash","-n"],input=new,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
    # If this is a resumed attach, do not replace or silently accept a different rollback file.
    backup=DIR/("api-pre-u3-"+digest)
    if os.path.lexists(backup): need(read_safe(backup,0o600,64*1024)==b,"Existing rollback file mismatch.")
    else: atomic(backup,b,0o600,True)
    need(read_safe(WRAPPER,0o700,64*1024)==b,"Launcher changed during validation.")
    atomic(WRAPPER,new,0o700,False)
    print("Attached for next guarded API start; previous launcher preserved. No restart.")
def main():
    need(os.geteuid()==0,"Requires root in the intended isolated service host.")
    os.umask(0o077)
    if sys.argv[1:2]==["exec-java"]: return exec_java(sys.argv[2:])
    p=argparse.ArgumentParser(description="Private U3 operator helper; never pass a credential as an argument.")
    sub=p.add_subparsers(dest="op",required=True); sub.add_parser("capture"); sub.add_parser("capture-stdin"); sub.add_parser("state")
    sub.add_parser("set-writes").add_argument("value",choices=("true","false"))
    sub.add_parser("attach").add_argument("--expected-launcher-sha256",required=True)
    ns=p.parse_args()
    if ns.op=="capture": capture()
    elif ns.op=="capture-stdin": capture_stdin()
    elif ns.op=="state": print("Private config present; new catalog uploads="+read_config()[KF]+".")
    elif ns.op=="attach": attach(ns.expected_launcher_sha256)
    else: set_writes(ns.value)
if __name__=="__main__":
    try: main()
    except Stop as e: sys.exit("Stopped safely: "+str(e))
    except (Exception,KeyboardInterrupt) as e: sys.exit("Stopped safely: "+type(e).__name__+"; no credential values printed.")
