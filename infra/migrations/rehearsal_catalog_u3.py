"""Opt-in, loopback-only operator rehearsal on disposable Postgres + private S3.
Usage: python rehearsal_catalog_u3.py --pilot-dir <local approved 3-product fixture>
Use the isolated Python environment in requirements-catalog-u3.txt. No production credentials,
SQL connection strings, endpoint or bucket arguments are accepted. Only containers created
by this invocation are removed at the end. Does not modify the supplied local pilot directory.
"""
import argparse
from contextlib import ExitStack, closing
from hashlib import sha256
from pathlib import Path
from secrets import token_hex
import subprocess
import time
from uuid import UUID, uuid4

import boto3
import psycopg
from botocore.config import Config
from catalog_u3_pilot import load_manifest, run, Stop

def docker(*args):
    return subprocess.run(["docker", *args], check=True, capture_output=True, text=True, timeout=45).stdout.strip()

def provision(stack,label,port,image,settings,command=()):
    name="covie-pilot-rehearsal-"+label+"-"+token_hex(5)
    cid=docker("run","--pull=never","--label","covie.qa=pilot-rehearsal","--name",name,"-d","--rm",
               "-p",f"127.0.0.1::{port}",*settings,image,*command)
    if len(cid)!=64 or any(c not in "abcdef0123456789" for c in cid):
        raise RuntimeError("Docker did not return the expected local container ID")
    def cleanup():
        if docker("inspect","-f","{{index .Config.Labels \"covie.qa\"}}",cid)!="pilot-rehearsal":
            raise RuntimeError("Container identity does not match fixture")
        docker("rm","-fv",cid)
    stack.callback(cleanup)
    host,actual=docker("port",cid,str(port)+"/tcp").split(":")
    if host!="127.0.0.1": raise RuntimeError("Fixture must be loopback-only")
    return int(actual)

def wait(fn):
    last=None
    for _ in range(50):
        try: return fn()
        except Exception as exc: last=exc; time.sleep(.4)
    raise RuntimeError("Local fixture did not become ready") from last

def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--pilot-dir",type=Path,required=True); args=ap.parse_args()
    if not __debug__: raise RuntimeError("Run fixtures without python -O")
    photos=load_manifest(args.pilot_dir/"u3-migration-approved.json")
    raw={sha256(b).hexdigest():b for f in (args.pilot_dir/"photos").glob("*/*.jpg") for b in (f.read_bytes(),)}
    assert all(len(raw[p.digest])==p.size for p in photos)
    with ExitStack() as stack:
        pgpass=token_hex(16); sk=token_hex(16); access="local-fixture-user"
        pg=provision(stack,"pg",5432,"postgis/postgis:18-3.6",["-e","POSTGRES_USER=fixture","-e","POSTGRES_DB=fixture",
                    "-e","POSTGRES_PASSWORD="+pgpass])
        s3=provision(stack,"s3",9000,"cgr.dev/chainguard/minio@sha256:a05a4497e8dce3cb7a7a1bf1872ba5d30ea988f1e8c22c9e0920503761c4b5f1",
                     ["-e","MINIO_ROOT_USER="+access,"-e","MINIO_ROOT_PASSWORD="+sk],["server","/data"])
        db=stack.enter_context(closing(wait(lambda: psycopg.connect(host="127.0.0.1",port=pg,dbname="fixture",
                          user="fixture",password=pgpass,autocommit=True,connect_timeout=2))))
        client=stack.enter_context(closing(boto3.client("s3",endpoint_url=f"http://127.0.0.1:{s3}",
                     region_name="us-east-1",aws_access_key_id=access,aws_secret_access_key=sk,
                     config=Config(signature_version="s3v4",proxies={},s3={"addressing_style":"path"},
                                   connect_timeout=2, read_timeout=5,retries={"total_max_attempts":1}))))
        wait(lambda: client.list_buckets())
        left,right="fixture-source","fixture-target"
        for bucket in (left,right): client.create_bucket(Bucket=bucket)
        db.execute("""create table catalog_items(id uuid primary key,listing_status text,moderation_status text,deleted_at timestamptz);
                   create table media_assets(id uuid primary key,storage_key text not null unique,owner_user_id uuid,mime_type text,
                     size_bytes bigint,media_status text,upload_purpose text,verified_at timestamptz, deleted_at timestamptz,
                     storage_deleted_at timestamptz,storage_provider text);
                   create table catalog_item_media(catalog_item_id uuid references catalog_items(id),media_asset_id uuid references media_assets(id),
                     media_type text,sort_order int,primary key(catalog_item_id,media_asset_id));""")
        for item in {p.item for p in photos}: db.execute("insert into catalog_items values(%s,'ACTIVE','APPROVED',null)",(item,))
        for pos,p in enumerate(photos):
            db.execute("insert into media_assets values(%s,%s,%s,%s,%s,'READY','CATALOG_IMAGE',now(),null,null,'S3')",
                        (p.media,p.source,UUID(p.source.split("/")[1]),p.mime,p.size))
            db.execute("insert into catalog_item_media values(%s,%s,'IMAGE',%s)",(p.item,p.media,pos))
            client.put_object(Bucket=left,Key=p.source,Body=raw[p.digest],ContentType=p.mime)
        guard=uuid4(); db.execute("insert into media_assets values(%s,'users/untouched/fixture.jpg',null,'image/jpeg',12,'READY','USER_AVATAR',now(),null,null,'S3')",(guard,))
        def check(mode): return run(mode,photos,db,client,left,client,right,fixture_endpoint=f"http://127.0.0.1:{s3}")
        def pointers(): return db.execute("select count(*) from media_assets where storage_key like 'u3-catalog/%'").fetchone()[0]
        def no_overwrite(mode,exc_type):
            try: check(mode)
            except exc_type: return
            raise AssertionError("Expected fixture to stop")
        assert check("dry-run")["wouldCopy"]==9 and pointers()==0 and client.list_objects_v2(Bucket=right)["KeyCount"]==0
        first=photos[0]
        client.put_object(Bucket=right,Key=first.target,Body=b"x"*first.size,ContentType=first.mime)
        no_overwrite("apply",Stop)
        assert pointers()==0 and client.get_object(Bucket=right,Key=first.target)["Body"].read()==b"x"*first.size
        client.delete_object(Bucket=right,Key=first.target) # synthetic corrupted test object, not provider media
        # Simulate roll-back of the database transaction after its UPDATE. Objects must be resumable.
        db.execute("""create function fail_fixture() returns trigger language plpgsql as $$ begin
                     raise exception 'injected local rehearsal'; end $$;
                     create trigger fail_fixture after update on media_assets for each statement execute function fail_fixture();""")
        no_overwrite("apply",psycopg.DatabaseError)
        assert pointers()==0 and client.list_objects_v2(Bucket=right)["KeyCount"]==9
        db.execute("drop trigger fail_fixture on media_assets"); again=check("dry-run")
        assert again["existing"]==9 and again["wouldCopy"]==0
        applied=check("apply"); assert applied["copied"]==0 and applied["pointerChanges"]==9 and pointers()==9
        assert check("apply")["pointerChanges"]==0 and check("dry-run")["final"]=="target"
        assert check("rollback")["pointerChanges"]==9 and pointers()==0 and check("rollback")["pointerChanges"]==0
        assert client.list_objects_v2(Bucket=left)["KeyCount"]==9 and client.list_objects_v2(Bucket=right)["KeyCount"]==9
        assert db.execute("select storage_key from media_assets where id=%s",(guard,)).fetchone()==("users/untouched/fixture.jpg",)
        for p in photos:
            assert db.execute("select storage_key from media_assets where id=%s",(p.media,)).fetchone()==(p.source,)
            for b,k in ((left,p.source),(right,p.target)):
                with client.get_object(Bucket=b,Key=k)["Body"] as stream: assert sha256(stream.read()).hexdigest()==p.digest
        print("PASS: pinned 9/479493 via actual presigned HTTP PUT; dry read-only, differing copy stopped without overwrite, failed transaction switched zero pointers, all-nine resume, idempotent apply/rollback, 18 hashes and unrelated row preserved.")
if __name__=="__main__": main()
