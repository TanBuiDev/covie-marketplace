"""Guarded private-bucket canary: one fixed synthetic image, no bucket settings changes.
Default is read-only reconciliation. Only --run allows conditional PUT. Intended for a
separate approved operator window, after a confirmed private, dedicated bucket setup.
Use `python catalog_u3_canary.py` first, and `python catalog_u3_canary.py --run` only when approved.
A timeout/non-200 requires a new read-only reconciliation, never an unconditional retry.
A reconciled existing object cannot independently prove the earlier 200; retain the prior receipt.
Optional --run --cleanup-after-success removes only an object freshly created during THIS run,
using its verified ETag condition; pre-existing objects are never deleted.
"""
import argparse
import base64
from contextlib import closing
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import re
import stat
import sys
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

EDGE = "https://u3.altare.global"
REGION = "auto"
SITE = "https://covie.tanbui.io.vn"
OTHER_ORIGIN = "https://not-covie.invalid"
KEY = "operator-canary/catalog-u3-v1.jpg"
MIME = "image/jpeg"
# Deterministic one-pixel synthetic JPEG; no user images or identifying metadata.
IMAGE = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEY"
    "Gh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4e"
    "Hh4eHh4eHh4eHh4eHh7/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAA"
    "AAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAABP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AIkAWC//2Q==")
MODULE = Path("/opt/covie/catalog_u3_launch.py")
CONFIG = Path("/opt/covie/secrets/u3-catalog.json")


class Halt(Exception):
    """These messages must remain static and credential-free."""


def need(ok, msg):
    if not ok:
        raise Halt(msg)


def protected_config():
    for path in (Path("/"),Path("/opt"),Path("/opt/covie"),CONFIG.parent):
        st=path.lstat()
        need(stat.S_ISDIR(st.st_mode) and st.st_uid == 0 and not st.st_mode & 0o022,
             "Trusted operator directory check failed.")
    for path, mask in ((MODULE,0o022),(CONFIG,0o077)):
        st=path.lstat()
        need(stat.S_ISREG(st.st_mode) and st.st_uid == 0 and not st.st_mode & mask,
             "Trusted launcher or private settings file fails ownership/mode checks.")
    spec=importlib.util.spec_from_file_location("_covie_trusted_u3_launch",MODULE)
    need(spec and spec.loader,"Cannot load the trusted launcher.")
    module=importlib.util.module_from_spec(spec)
    before=sys.dont_write_bytecode
    try:
        sys.dont_write_bytecode=True
        spec.loader.exec_module(module)
    finally:
        sys.dont_write_bytecode=before
    conf=module.read_config()
    need(isinstance(conf,dict) and conf.get("COVIE_U3_NEW_CATALOG_UPLOADS") == "false",
         "Protected U3 configuration is unavailable or catalog writes not explicitly off.")
    for k in ("COVIE_U3_BUCKET","COVIE_U3_ACCESS_KEY_ID","COVIE_U3_SECRET_ACCESS_KEY"):
        need(isinstance(conf.get(k),str) and conf[k], "Missing protected U3 configuration.")
    return conf


def pinned(url, bucket):
    u=urlsplit(url)
    need(u.scheme=="https" and u.netloc=="u3.altare.global"
         and u.path in {"/"+bucket, "/"+bucket+"/", "/"+bucket+"/"+KEY} and not u.fragment,
         "Unexpected S3 gateway or resource; stopped.")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def http_status(method, url, headers, payload=None):
    """No redirects, no cookie jar or auth handler, no error URL logging."""
    request=Request(url,data=payload,headers=headers,method=method)
    try:
        r=build_opener(NoRedirect()).open(request,timeout=10)
    except HTTPError as failure:
        r=failure
    with closing(r):
        need(r.geturl()==url,"Unexpected redirect from U3 edge.")
        return r.status,{k.lower():v for k,v in r.headers.items()}


def is_missing(err):
    response=getattr(err,"response",{})
    return (response.get("ResponseMetadata",{}).get("HTTPStatusCode")==404 and
            response.get("Error",{}).get("Code") in {"404","NoSuchKey","NotFound"})


def head(s3,bucket,may_be_absent):
    try:
        obj=s3.head_object(Bucket=bucket,Key=KEY)
    except Exception as err:
        if may_be_absent and is_missing(err):
            return None
        # 403 is not evidence of absence, whether before or after the first PUT.
        if may_be_absent and getattr(err,"response",{}).get("ResponseMetadata",{}).get("HTTPStatusCode")==403:
            raise Halt("Authenticated object HEAD returned 403; absence is unknown. No PUT attempted. Check existing scoped access.")
        raise
    need(obj["ResponseMetadata"]["HTTPStatusCode"]==200 and obj.get("ETag")
         and obj.get("ContentLength")==len(IMAGE) and obj.get("ContentType")==MIME,
         "Object exists but HEAD does not match the single intended canary.")
    return obj


def verify(s3,bucket,obj):
    opts=dict(Bucket=bucket,Key=KEY,IfMatch=obj["ETag"])
    for part in (False,True):
        res=s3.get_object(**opts,**({"Range":"bytes=16-47"} if part else {}))
        with closing(res["Body"]) as body:
            expected=IMAGE[16:48] if part else IMAGE
            need(res["ResponseMetadata"]["HTTPStatusCode"]==(206 if part else 200)
                 and res.get("ContentType")==MIME and res.get("ContentLength")==len(expected)
                 and (not part or res.get("ContentRange")==f"bytes 16-47/{len(IMAGE)}")
                 and body.read(len(expected)+1)==expected,"Canary GET or Range metadata/bytes mismatch.")


def signed_url(s3,bucket):
    params=dict(Bucket=bucket,Key=KEY,ContentLength=len(IMAGE),ContentType=MIME,IfNoneMatch="*")
    url=s3.generate_presigned_url("put_object",Params=params,ExpiresIn=120,HttpMethod="PUT")
    if not isinstance(url,str): raise Halt("Malformed canary signature.")
    pinned(url,bucket)
    parsed=urlsplit(url)
    q=parse_qs(parsed.query)
    req_headers=set((q.get("X-Amz-SignedHeaders") or [""])[0].split(";"))
    need(parsed.path=="/"+bucket+"/"+KEY and q.get("X-Amz-Algorithm")==["AWS4-HMAC-SHA256"]
         and q.get("X-Amz-Expires")==["120"] and len(q.get("X-Amz-Credential",[]))==1
         and q["X-Amz-Credential"][0].endswith("/auto/s3/aws4_request")
         and {"host","content-type","content-length","if-none-match"}<=req_headers,
         "The gateway, signing scope, or required upload headers are not pinned.")
    return url


def signed_put(s3,bucket,http):
    url=signed_url(s3,bucket)
    code,h=http("PUT",url,{"Origin":SITE,"Content-Type":MIME,"Content-Length":str(len(IMAGE)),"If-None-Match":"*"},IMAGE)
    return code,h


def cleanup_created(s3,bucket,etag):
    # No identifier from user input, no delete of pre-existing objects, no retry or fallback.
    try:
        r=s3.delete_object(Bucket=bucket,Key=KEY,IfMatch=etag)
        status=r.get("ResponseMetadata",{}).get("HTTPStatusCode")
    except Exception as exc:
        status=getattr(exc,"response",{}).get("ResponseMetadata",{}).get("HTTPStatusCode")
        # Some providers ignore unrecognized args or reject them; never retry without If-Match.
        # Only a strictly received 204 response + authenticated absence counts as confirmation.
        return {"cleanup":"conditional-delete-not-confirmed", "deleteHttp":status,
                "cleanupHead":None, "cleanupVerified":False}
    if status != 204:
        return {"cleanup":"unexpected-delete-status", "deleteHttp":status,"cleanupHead":None,"cleanupVerified":False}
    try:
        s3.head_object(Bucket=bucket,Key=KEY)
    except Exception as exc:
        if is_missing(exc):
            return {"cleanup":"verified-current-object-absent","deleteHttp":status,"cleanupHead":404,"cleanupVerified":True}
        head_status=getattr(exc,"response",{}).get("ResponseMetadata",{}).get("HTTPStatusCode")
    else:
        head_status=200
    return {"cleanup":"delete-returned-204-but-absence-not-confirmed","deleteHttp":status,
            "cleanupHead":head_status,"cleanupVerified":False}


def guard_signed_request(request,bucket):
    pinned(request.url,bucket)
    if request.method=="DELETE":
        # Confirm SDK actually SERIALIZED and SIGNED the conditional header.
        auth=request.headers.get("Authorization","")
        if isinstance(auth,bytes): auth=auth.decode("ascii")
        signed=re.search(r"SignedHeaders=([^, ]+)",auth)
        need(urlsplit(request.url).path=="/"+bucket+"/"+KEY and request.headers.get("If-Match")
             and signed and "if-match" in signed[1].split(";"),"Refusing unguarded or unsigned DELETE.")


def canary(s3,bucket,do_write=False,http=http_status,*,cleanup_after_success=False):
    need(not cleanup_after_success or do_write,"Cleanup requires an explicitly enabled write canary.")
    need(re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]",bucket),"Invalid private bucket name.")
    url=EDGE+"/"+bucket+"/"+KEY
    # Do not list the account or create a bucket. 403 at any authenticated preflight stops before PUT.
    try:
        hbucket=s3.head_bucket(Bucket=bucket)
    except Exception as err:
        if getattr(err,"response",{}).get("ResponseMetadata",{}).get("HTTPStatusCode")==403:
            raise Halt("Bucket HEAD returned 403; existence/permission is inconclusive. No PUT attempted or permissions changed.")
        raise
    need(hbucket["ResponseMetadata"]["HTTPStatusCode"]==200,"Existing private bucket not authenticated.")
    obj=head(s3,bucket,True)
    if obj: verify(s3,bucket,obj)
    cors={}
    preflight_url=signed_url(s3,bucket)
    for origin in (SITE,OTHER_ORIGIN):
        code,h=http("OPTIONS",preflight_url,{"Origin":origin,"Access-Control-Request-Method":"PUT",
                    "Access-Control-Request-Headers":"content-type,if-none-match"})
        aca=h.get("access-control-allow-origin","")
        if origin==SITE:
            methods={v.strip().upper() for v in h.get("access-control-allow-methods","").split(",")}
            hdrs={v.strip().lower() for v in h.get("access-control-allow-headers","").split(",")}
            need(code in {200,204} and aca==SITE and "PUT" in methods and ({"content-type","if-none-match"}<=hdrs and "*" not in hdrs),
                 "Browser upload preflight not allowed for the exact CoVie origin.")
        else:
            need(code in {200,204,400,401,403,404} and aca in {"",SITE},
                 "Unexpected cross-origin grant or unrelated-origin preflight status.")
        cors["app" if origin==SITE else "other"]=code
    report={"mode":"conditional-write" if do_write else "read-only", "bucketHead":200, "cors":cors,
            "previous":"verified" if obj else "absent", "newPutStatus":None, "repeatPutStatus":None,
            "verifiedBytes":None, "anonymousGet":None, "cleanup":"no deletion"}
    if not obj:
        if not do_write:
            return {**report,"complete":False,"next":"approved conditional PUT required"}
        code,h=signed_put(s3,bucket,http)
        need(code==200,"Conditional create did not return 200; reconcile with default mode before retrying.")
        need(h.get("access-control-allow-origin")==SITE,
             "Conditional create returned 200, but actual PUT CORS headers did not grant the exact site. Reconcile object.")
        report["newPutStatus"]=code
        obj=head(s3,bucket,False);verify(s3,bucket,obj)
    # Authenticated HEAD/GET for this exact object already succeeded, distinguishing
    # private 403/404 from an unknown object. Anonymous GET requests only 1 byte.
    anon,_=http("GET",url,{"Range":"bytes=0-0","Accept":MIME})
    need(anon in {403,404},"Existing canary is anonymously readable or gateway behavior is inconclusive.")
    report["anonymousGet"]=anon
    if do_write:
        etag=obj["ETag"]; modified=obj.get("LastModified")
        code,_=signed_put(s3,bucket,http)
        need(code==412,"Provider did not prove non-overwriting conditional PUT; do not cut over.")
        final=head(s3,bucket,False);verify(s3,bucket,final)
        need(final["ETag"]==etag and final.get("LastModified")==modified,"Provider changed existing canary unexpectedly.")
        report["repeatPutStatus"]=code
    complete = report["newPutStatus"]==200 and report["repeatPutStatus"]==412
    if cleanup_after_success:
        if complete and report["previous"]=="absent":
            report.update(cleanup_created(s3,bucket,etag))
        else:
            report.update(cleanup="retained-pre-existing-no-delete",cleanupVerified=False)
    return {**report,"complete":complete, "reconciledExistingVerified":report["previous"]=="verified",
            "needsPriorCreateReceipt":bool(do_write and not complete),
            "verifiedBytes":len(IMAGE),"sha256":sha256(IMAGE).hexdigest()}


def cli():
    parser=argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--run",action="store_true",help="Allow a conditional create/reconciliation test of the single synthetic object.")
    parser.add_argument("--cleanup-after-success",action="store_true",
        help="With --run only: conditionally delete this run's newly created canary after all gates; never remove an existing object.")
    args=parser.parse_args()
    if args.cleanup_after_success and not args.run: parser.error("--cleanup-after-success requires --run")
    conf=protected_config()
    import boto3
    from botocore.config import Config
    bucket=conf["COVIE_U3_BUCKET"]
    cfg=Config(signature_version="s3v4",connect_timeout=4,read_timeout=10,
               retries={"total_max_attempts":1},s3={"addressing_style":"path"})
    with closing(boto3.client("s3",endpoint_url=EDGE,region_name=REGION,config=cfg,
                aws_access_key_id=conf["COVIE_U3_ACCESS_KEY_ID"],aws_secret_access_key=conf["COVIE_U3_SECRET_ACCESS_KEY"])) as s3:
        # Also pin the target of every authenticated SDK attempt, including any region redirects.
        s3.meta.events.register("before-send.s3",lambda request, **kwargs: guard_signed_request(request,bucket))
        result=canary(s3,bucket,args.run,cleanup_after_success=args.cleanup_after_success)
    print(json.dumps(result,sort_keys=True))
    if args.cleanup_after_success and result.get("complete") and not result.get("cleanupVerified"): sys.exit(2)


if __name__=="__main__":
    try:
        cli()
    except Halt as err:
        sys.exit("Stopped: "+str(err))
    except Exception as err:
        resp=getattr(err,"response",{})
        code=resp.get("Error",{}).get("Code","") if isinstance(resp,dict) else ""
        code=code if isinstance(code,str) and re.fullmatch(r"[A-Za-z0-9_]{1,40}",code) else ""
        sys.exit("Stopped. Do not repeat a write without read-only reconciliation: "+type(err).__name__+(" "+code if code else ""))
