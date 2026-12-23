"""Local synthetic fixture; invoke only inside a throwaway root Linux container (no network)."""
import contextlib,hashlib,os,pathlib,shutil,subprocess,sys
sys.path.insert(0,"/test")
import catalog_u3_launch as tool
# Deliberately refuse any initialized host; container-specific mount marker required.
assert pathlib.Path("/.dockerenv").exists() and not tool.BASE.exists()
tool.BASE.mkdir(mode=0o700); tool.DIR.mkdir(mode=0o700)
shutil.copyfile("/test/catalog_u3_launch.py",tool.HELPER); tool.HELPER.chmod(0o700)
if not pathlib.Path("/usr/bin/python3").exists(): os.symlink(sys.executable,"/usr/bin/python3")
original=b"#!/bin/bash\nexport LEGACY_MARKER=unchanged\nexec /opt/covie/test/java demo\n"
tool.WRAPPER.write_bytes(original); tool.WRAPPER.chmod(0o700)
cmd=[sys.executable,"-I",str(tool.HELPER)]
assert subprocess.run(cmd+["capture"],stdin=subprocess.DEVNULL,capture_output=True).returncode!=0
cfg={tool.KB:tool.BUCKET,tool.KA:"dummy-access-id-fixture",tool.KS:"dummy-secret-local-fixture",tool.KF:"false"}
payload=(cfg[tool.KA]+"\n"+cfg[tool.KS]+"\n").encode()
fake_ssh={**os.environ,"SSH_CONNECTION":"127.0.0.1 1234 127.0.0.1 22"}
for bad in (payload+b"extra\n",payload.splitlines(keepends=True)[0],b"not-ok\n"+payload,b"x"*600+b"\n"+payload):
    r=subprocess.run(cmd+["capture-stdin"],input=bad,capture_output=True,env=fake_ssh)
    assert r.returncode and not tool.CONFIG.exists() and b"dummy" not in r.stdout+r.stderr
assert subprocess.run(cmd+["capture-stdin"],input=payload,capture_output=True).returncode!=0
r=subprocess.run(cmd+["capture-stdin"],input=payload,capture_output=True,env=fake_ssh)
assert r.returncode==0 and b"dummy" not in r.stdout+r.stderr and tool.read_config()==cfg and tool.CONFIG.stat().st_mode&0o777==0o600
assert subprocess.run(cmd+["capture-stdin"],input=payload,capture_output=True,env=fake_ssh).returncode!=0
try: tool.persist(cfg,True)
except FileExistsError: pass
else: raise AssertionError("must reject overwrite")
r=subprocess.run(cmd+["attach","--expected-launcher-sha256","0"*64],capture_output=True)
assert r.returncode and tool.WRAPPER.read_bytes()==original
tool.attach(hashlib.sha256(original).hexdigest())
assert tool.WRAPPER.read_bytes().splitlines()[:-1]==original.splitlines()[:-1]
tool.BASE.joinpath("test").mkdir(mode=0o700)
java=tool.BASE/"test/java";java.write_text("#!/bin/sh\n[ \"$1\" = demo ] && [ \"$LEGACY_MARKER\" = unchanged ] && [ \"$COVIE_U3_BUCKET\" = covie-product-media ] && [ \"$COVIE_U3_SECRET_ACCESS_KEY\" = dummy-secret-local-fixture ] && printf 'OK %s' \"$COVIE_U3_NEW_CATALOG_UPLOADS\"\n"); java.chmod(0o700)
assert subprocess.check_output([str(tool.WRAPPER)])==b"OK false"
tool.set_writes("true");assert subprocess.check_output([str(tool.WRAPPER)])==b"OK true"
tool.CONFIG.chmod(0o640)
r=subprocess.run(cmd+["state"],capture_output=True); assert r.returncode and b"dummy" not in r.stderr+r.stdout
tool.CONFIG.chmod(0o600)
assert subprocess.run(cmd+["exec-java","env"],capture_output=True).returncode!=0
assert tool.read_safe(tool.DIR/("api-pre-u3-"+hashlib.sha256(original).hexdigest()),0o600,65536)==original
print("PASS: root-only, non-TTY rejected, no overwrite, strict permissions, compare-before-attach, final Java prefix preserved legacy environment, capable enable/disable, no secrets in errors, rollback copy verified.")
