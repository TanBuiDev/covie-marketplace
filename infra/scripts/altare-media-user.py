"""Run inside the Altare demo only with minio-py. No keys in argv or stdout."""
import io
import os
from pathlib import Path
import secrets
import subprocess
import sys
from minio import Minio, MinioAdmin
from minio.credentials import StaticProvider
from minio.error import S3Error

def environment(program):
    pid = subprocess.check_output(["./ctl", "pid", program], text=True).strip()
    return dict(e.split("=", 1) for e in Path("/proc", pid, "environ").read_bytes().decode().split("\0") if "=" in e)

def prepare():
    os.chdir("/opt/covie")
    os.umask(0o077)
    root = environment("store")
    api = environment("api")
    if api.get("SPRING_PROFILES_ACTIVE") != "demo" or api.get("COVIE_STORAGE_BUCKET") != "covie-media":
        raise ValueError("Not a demo")
    bucket = api["COVIE_STORAGE_BUCKET"]
    endpoint = "127.0.0.1:9000"
    admin = MinioAdmin(endpoint=endpoint, secure=False,
        credentials=StaticProvider(root["MINIO_ROOT_USER"], root["MINIO_ROOT_PASSWORD"]))
    path = Path("secrets/media-api")
    if not path.exists():
        key = "covie" + secrets.token_hex(7)
        password = secrets.token_hex(20)
        name = "covie-objects-" + key
        admin.policy_add(name, policy={"Version":"2012-10-17","Statement":[{
            "Effect":"Allow","Action":["s3:GetObject","s3:PutObject","s3:DeleteObject"],
            "Resource":["arn:aws:s3:::" + bucket + "/*"]}]})
        admin.user_add(key, password)
        admin.policy_set(name, user=key)
        with path.open("x") as f:
            f.write(f"export AWS_ACCESS_KEY_ID={key}\nexport AWS_SECRET_ACCESS_KEY={password}\n")
    config = dict(line.removeprefix("export ").split("=",1) for line in path.read_text().splitlines())
    key, password = config["AWS_ACCESS_KEY_ID"], config["AWS_SECRET_ACCESS_KEY"]
    if key == root["MINIO_ROOT_USER"]:
        raise ValueError("Unexpected admin")
    s3 = Minio(endpoint, access_key=key, secret_key=password, secure=False, region=api["COVIE_STORAGE_REGION"])
    probe = "ops-check/" + secrets.token_hex(16)
    s3.put_object(bucket,probe,io.BytesIO(b"ready"),5)
    try:
        if s3.stat_object(bucket,probe).size != 5:
            raise ValueError("Unexpected size")
        with s3.get_object(bucket,probe) as response:
            if response.read() != b"ready":
                raise ValueError("Unexpected body")
    finally:
        s3.remove_object(bucket,probe)
    try:
        s3.list_buckets()
    except S3Error as error:
        if error.code != "AccessDenied":
            raise
    else:
        raise ValueError("Unexpected list access")
    print("Media CRUD OK, bucket listing denied, API using restricted identity:",api.get("AWS_ACCESS_KEY_ID")==key)

if __name__ == "__main__":
    try:
        prepare()
    except Exception as exc:
        print(type(exc).__name__,getattr(exc,"code",""),"line",__import__("traceback").extract_tb(exc.__traceback__)[-1].lineno)
        sys.exit(1)
