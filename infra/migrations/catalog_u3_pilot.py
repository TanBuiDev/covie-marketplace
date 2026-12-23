"""Offline one-time operator CLI for the approved 3-item / 9-public-JPEG pilot only.

Default dry-run does not write DB or objects. Apply: conditional private copy, verify every
full object and range, switch only nine storage_key values in one PostgreSQL transaction.
Rollback keeps both physical copies. Resume after an interruption by rerunning dry-run.
No production secrets in argv, logs, sources or files created by this utility.

Prerequisites: confirmed dedicated private US U3 bucket at its advertised global gateway; scoped List/Get/Put key,
legacy read-only access, limited PG UPDATE(storage_key), CoVie version with dual readers live,
U3_NEW_CATALOG_UPLOADS=false on all replicas; no other upload, bucket/provisioning or
migration operations. The cap here is storage only, not bandwidth/cost. After apply verify
all 9 existing public same-origin item image URLs before declaring the move successful.
"""
import argparse
from contextlib import closing
from dataclasses import dataclass
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import UUID

MANIFEST_SHA256 = "1be8cb50c777af24d19c1fce2dc14688a32bf2e242f57d14382ccf39c442e8a9"
PLAN_SHA256 = "5c8150c8ea624c4bd3384aef79782192f78fe8b92e39d9c54193473ba9f9be87"
PREFIX = "u3-catalog/"
CAP_BYTES = 8_000_000_000
LOCK_ID = 847221708651
REGION = "auto"
ENDPOINT = "https://u3.altare.global"
PUBLIC_ORIGIN = "https://covie.tanbui.io.vn"


class Stop(Exception):
    """Only nonsecret, static operator messages should be put in this exception."""


def require(value, reason):
    if not value:
        raise Stop(reason)


@dataclass(frozen=True)
class Photo:
    item: UUID
    media: UUID
    source: str
    mime: str
    size: int
    digest: str

    @property
    def target(self):
        return PREFIX + self.source


def validate_plan(photos):
    groups = {}
    for p in photos:
        groups.setdefault(str(p.item), []).append({"mediaId": str(p.media), "sourceKey": p.source,
            "mimeType": p.mime, "sizeBytes": p.size, "sha256": p.digest})
    canonical = {"version": 1, "items": [{"itemId": k, "images": v} for k, v in groups.items()]}
    data = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode()
    require(sha256(data).hexdigest() == PLAN_SHA256, "Unapproved plan; refusing operation.")
    require([len(x) for x in groups.values()] == [4, 2, 3] and len({p.media for p in photos}) == 9
            and len({p.source for p in photos}) == 9 and sum(p.size for p in photos) == 479493,
            "Unexpected manifest count, source collision or size.")


def load_manifest(path):
    with Path(path).open("rb") as f:
        data = f.read(16 * 1024 + 1)
    require(sha256(data).hexdigest() == MANIFEST_SHA256, "Manifest digest does not match the approved copy.")
    obj = json.loads(data)
    photos = tuple(Photo(UUID(g["itemId"]), UUID(i["mediaId"]), i["sourceKey"], i["mimeType"],
                         i["sizeBytes"], i["sha256"]) for g in obj["items"] for i in g["images"])
    validate_plan(photos)
    return photos


def not_found(exc):
    # Only an authenticated server response declaring absence is an eligible missing object.
    r = getattr(exc, "response", {})
    return (r.get("ResponseMetadata", {}).get("HTTPStatusCode") == 404
            and str(r.get("Error", {}).get("Code")) in {"404", "NoSuchKey", "NotFound"})


def verify_object(s3, bucket, key, p, allow_missing=False):
    try:
        head = s3.head_object(Bucket=bucket, Key=key)
    except Exception as exc:
        if allow_missing and not_found(exc):
            return None
        raise
    check_meta = lambda r: r.get("ContentType") == p.mime and r.get("ContentLength") == p.size
    require(check_meta(head) and head.get("ETag"), "Object HEAD metadata disagrees with manifest.")
    args = dict(Bucket=bucket, Key=key, IfMatch=head["ETag"])
    res = s3.get_object(**args)
    with closing(res["Body"]) as body:
        require(check_meta(res) and res["ResponseMetadata"]["HTTPStatusCode"] == 200,
                "Full GET response metadata disagrees with manifest.")
        data = body.read(p.size + 1)
    require(len(data) == p.size and sha256(data).hexdigest() == p.digest
            and data.startswith(b"\xff\xd8\xff"), "JPEG size, signature or SHA-256 mismatch.")
    # Validate a non-zero offset, real inclusive boundaries and matching bytes, not just a status.
    first, last = p.size // 2, min(p.size // 2 + 31, p.size - 1)
    ranged = s3.get_object(**args, Range=f"bytes={first}-{last}")
    with closing(ranged["Body"]) as body:
        require(ranged["ResponseMetadata"]["HTTPStatusCode"] == 206
                and ranged.get("ContentType") == p.mime and ranged.get("ContentLength") == last-first+1
                and ranged.get("ContentRange") == f"bytes {first}-{last}/{p.size}"
                and body.read(last-first+2) == data[first:last+1], "Range GET did not match the verified bytes.")
    return data


def check_database(cur, photos, lock=False):
    items = sorted({p.item for p in photos}); media = sorted(p.media for p in photos)
    suffix = " FOR UPDATE" if lock else ""
    cur.execute("SELECT id,listing_status,moderation_status,deleted_at FROM catalog_items "
                "WHERE id=ANY(%s) ORDER BY id"+suffix, (items,))
    rows = cur.fetchall()
    require(len(rows) == 3 and all(r[1] == "ACTIVE" and r[2] in {"APPROVED","NOT_REQUIRED"}
            and r[3] is None for r in rows), "Expected exactly three active visible items.")
    cur.execute("SELECT id,storage_key,owner_user_id,mime_type,size_bytes,media_status,upload_purpose,"
                "verified_at,deleted_at,storage_deleted_at,storage_provider FROM media_assets "
                "WHERE id=ANY(%s) ORDER BY id"+suffix, (media,))
    db = {r[0]: r[1:] for r in cur.fetchall()}; require(len(db) == 9, "Expected nine assets.")
    cur.execute("SELECT catalog_item_id,media_asset_id,media_type FROM catalog_item_media "
                "WHERE catalog_item_id=ANY(%s) OR media_asset_id=ANY(%s) ORDER BY catalog_item_id,media_asset_id"+suffix,
                (items, media))
    links = cur.fetchall()
    require(len(links) == 9 and set(links) == {(p.item,p.media,"IMAGE") for p in photos},
            "Actual gallery membership differs from the approved three galleries.")
    # Reject any unrelated row occupying the source or target key; never repoint another row.
    cur.execute("SELECT id FROM media_assets WHERE storage_key=ANY(%s) AND NOT (id=ANY(%s)) LIMIT 1",
                ([k for p in photos for k in (p.source,p.target)],media))
    require(cur.fetchone() is None, "Another asset already claims a pilot object key.")
    sides = set()
    for p in photos:
        key,owner,mime,size,status,purpose,verified,deleted,storage_deleted,provider = db[p.media]
        require(key in (p.source,p.target) and p.source == f"users/{owner}/{p.media}.jpg" and mime == p.mime
                and size == p.size and status == "READY" and purpose == "CATALOG_IMAGE" and verified is not None
                and deleted is None and storage_deleted is None and provider == "S3",
                "Existing asset identity, ownership, metadata, verification, or pointer changed.")
        sides.add("source" if key == p.source else "target")
    require(len(sides) == 1, "Mixed database pointer state; refusing automated cutover.")
    return sides.pop()


def budget(cur, photos, dest, bucket, missing_bytes):
    # Bound real bucket bytes (also includes partial/orphan objects) and independently
    # account for potential non-pilot Pending uploads that may not yet appear in listing.
    total = 0
    for page in dest.get_paginator("list_objects_v2").paginate(Bucket=bucket):
        require(page.get("ResponseMetadata", {}).get("HTTPStatusCode") == 200
                and isinstance(page.get("IsTruncated"), bool) and
                (not page["IsTruncated"] or page.get("NextContinuationToken")),
                "Bucket listing cannot prove complete usage.")
        for obj in page.get("Contents", ()):
            size = obj.get("Size")
            require(isinstance(size,int) and size >= 0, "Unexpected bucket listing metadata.")
            total += size
        require(total <= CAP_BYTES, "U3 bucket exceeds the conservative storage cap.")
    cur.execute("SELECT coalesce(sum(size_bytes),0), coalesce(sum(size_bytes) FILTER "
                "(WHERE media_status='PENDING_UPLOAD'),0) FROM media_assets "
                "WHERE storage_key LIKE 'u3-catalog/%%' AND NOT (id=ANY(%s))", ([p.media for p in photos],))
    reserved, pending = map(int,cur.fetchone())
    require(total + missing_bytes + pending <= CAP_BYTES and reserved + sum(p.size for p in photos) <= CAP_BYTES,
            "U3 usage plus reservations would exceed the conservative storage cap.")
    return total


def upload_presigned(s3, bucket, p, data, *, approved_photos=None, fixture_endpoint=None, opener=None):
    """One supported SigV4 presigned PUT for a pinned pilot asset or the fixed synthetic canary."""
    if approved_photos is None:
        require(p.target == PREFIX+"operator-canary/catalog-u3-v1.jpg" and p.mime=="image/jpeg" and p.size==286 and
                p.digest=="453947ca4df7522ba9e0b4a44934eee96a67e5ebb3431317cd3344cc78b578ad",
                "Unapproved standalone object. Only the single fixed synthetic canary is allowed.")
    else:
        validate_plan(approved_photos)
        require(p in approved_photos and p.target == PREFIX+p.source,"Object outside the approved nine.")
    endpoint,region = ENDPOINT,REGION
    if fixture_endpoint is not None:
        u=urlsplit(fixture_endpoint)
        require(u.scheme=="http" and u.hostname=="127.0.0.1" and u.port
                and fixture_endpoint==f"http://127.0.0.1:{u.port}" and bucket=="fixture-target",
                "Invalid isolated fixture destination.")
        endpoint,region=fixture_endpoint,"us-east-1"
    require(s3.meta.endpoint_url==endpoint and s3.meta.region_name==region
            and re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]",bucket),
            "Unexpected SDK gateway, region or bucket.")
    require(len(data)==p.size and sha256(data).hexdigest()==p.digest, "Upload bytes do not match the pinned source.")
    signed=s3.generate_presigned_url("put_object",Params=dict(Bucket=bucket,Key=p.target,ContentLength=p.size,
        ContentType=p.mime,IfNoneMatch="*"),ExpiresIn=120,HttpMethod="PUT")
    u=urlsplit(signed)
    q=parse_qs(u.query)
    require(signed.partition("?")[0]==f"{endpoint}/{bucket}/{p.target}" and not u.fragment
            and q.get("X-Amz-Algorithm")==["AWS4-HMAC-SHA256"] and q.get("X-Amz-Expires")==["120"]
            and len(q.get("X-Amz-Credential",[]))==1 and q["X-Amz-Credential"][0].endswith(f"/{region}/s3/aws4_request")
            and len(q.get("X-Amz-Signature",[]))==1 and re.fullmatch("[0-9a-f]{64}",q["X-Amz-Signature"][0])
            and q.get("X-Amz-SignedHeaders")==["content-length;content-type;host;if-none-match"],
            "Refusing unexpected gateway, resource, signing scope or header binding.")
    req=Request(signed,method="PUT",data=data,headers={"User-Agent":"CoVie-CatalogMigration/1",
        "Content-Type":p.mime,"Content-Length":str(p.size),"If-None-Match":"*"})
    if opener is None:
        opener=(build_opener(ProxyHandler({}), NoRedirects()) if fixture_endpoint is not None
                else build_opener(NoRedirects()))
    try:
        with closing(opener.open(req,timeout=15)) as r:
            require(r.geturl()==signed and r.status==200,
                    "Unexpected response to conditional PUT. Stop and reconcile using dry-run.")
            return r.status
    except HTTPError as err:
        code=err.code
        err.close()
        raise Stop(f"Conditional HTTPS PUT returned {code}; stopped with no fallback. Reconcile via dry-run.") from None
    except (OSError,TimeoutError):
        raise Stop("Conditional HTTPS PUT transport failed; outcome unknown. Reconcile via dry-run.") from None


def run(mode, photos, conn, source_client, source_bucket, dest_client, dest_bucket, *, fixture_endpoint=None):
    """Inject clients only for isolated tests; semantic digest is still enforced."""
    require(mode in ("dry-run", "apply", "rollback"), "Unknown operation.")
    validate_plan(photos)
    require(conn.autocommit and conn.info.transaction_status == 0, "An idle autocommit database connection is required.")
    require(source_client is not dest_client or source_bucket != dest_bucket, "Source and destination must be distinct.")
    with conn.transaction(), conn.cursor() as cur:
        if mode == "dry-run":
            cur.execute("SET TRANSACTION READ ONLY")
        cur.execute("SET LOCAL lock_timeout='3s'")
        cur.execute("SET LOCAL statement_timeout='8s'")
        cur.execute("SET LOCAL idle_in_transaction_session_timeout='90s'")
        cur.execute("SELECT pg_try_advisory_xact_lock(%s)", (LOCK_ID,))
        require(cur.fetchone()[0], "Another storage operation holds the guard.")
        initial = check_database(cur, photos)
        originals, missing = {}, []
        for p in photos:
            originals[p.media] = verify_object(source_client, source_bucket, p.source, p)
            other = verify_object(dest_client, dest_bucket, p.target, p, allow_missing=True)
            if other is None:
                missing.append(p)
            else:
                require(other == originals[p.media], "Existing private copy differs from retained source.")
        if initial == "target":
            require(not missing, "Database targets U3 but a destination copy is absent.")
        # Rollback adds no bytes; an over-cap bucket must not prevent returning to the retained source.
        usage = (None if mode == "rollback" else
                 budget(cur, photos, dest_client, dest_bucket, sum(p.size for p in missing)))
        result = dict(mode=mode, initial=initial, expected=9, copied=0, existing=9-len(missing),
                      checkedSourceBytes=sum(p.size for p in photos), bucketBytesBefore=usage, pointerChanges=0)
        if mode == "dry-run":
            return {**result, "final": initial, "wouldCopy": len(missing)}
        if mode == "apply":
            for p in missing:
                # 409/412/unsupported or ambiguous timeout stops here; rerun dry-run to reconcile.
                # Never fallback to an unconditional PUT, even on SDK/provider incompatibility.
                upload_presigned(dest_client,dest_bucket,p,originals[p.media],
                                 approved_photos=photos,fixture_endpoint=fixture_endpoint)
                require(verify_object(dest_client,dest_bucket,p.target,p)==originals[p.media],
                        "Private copy failed immediate authenticated HEAD/full/range verification.")
                result["copied"] += 1
        elif initial == "source" and missing:
            # Rollback-before-cutover is a no-op. Do not delete any legitimate pre-copies.
            return {**result, "final":"source"}
        for p in photos:
            a = verify_object(source_client, source_bucket, p.source, p)
            b = verify_object(dest_client, dest_bucket, p.target, p)
            require(a == b, "Source changed or private copy failed full/range verification.")
        if mode == "apply":
            budget(cur, photos, dest_client, dest_bucket, 0)
        # Acquire row locks only now, after network I/O. FK relations and gallery rows
        # are revalidated under locks; a changed participant fails without committing.
        require(check_database(cur, photos, lock=True) == initial, "Database changed during verification.")
        final = "target" if mode == "apply" else "source"
        if initial != final:
            pairs = [(p.media, (p.source if initial == "source" else p.target),
                                (p.target if final == "target" else p.source)) for p in photos]
            cur.execute("UPDATE media_assets AS a SET storage_key=t.dest FROM unnest(%s::uuid[],%s::text[],%s::text[]) "
                        "AS t(id,src,dest) WHERE a.id=t.id AND a.storage_key=t.src AND a.media_status='READY' "
                        "AND a.upload_purpose='CATALOG_IMAGE' AND a.deleted_at IS NULL RETURNING a.id",
                        tuple(list(col) for col in zip(*pairs)))
            require({r[0] for r in cur.fetchall()} == {p.media for p in photos}, "Cutover count mismatch; rolling back.")
            require(check_database(cur,photos) == final, "Post-update invariant mismatch; rolling back.")
            result["pointerChanges"] = 9
        return {**result,"final":final}


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def verify_public(photos, opener=None):
    """Read approved public content by existing IDs, never credentials, host input or redirects."""
    validate_plan(photos)
    opener = opener or build_opener(NoRedirects())
    for p in photos:
        url = f"{PUBLIC_ORIGIN}/api/v1/catalog/items/{p.item}/images/{p.media}"
        req = Request(url, headers={"Accept":"image/jpeg", "Accept-Encoding":"identity", "Cache-Control":"no-cache"})
        with opener.open(req, timeout=12) as response:
            require(response.geturl() == url and response.status == 200 and response.headers.get_content_type() == p.mime,
                    "Unexpected public image status, origin or MIME.")
            data = response.read(p.size+1)
        require(len(data) == p.size and sha256(data).hexdigest() == p.digest,
                "Public image bytes differ from the approved original.")
    return {"publicImagesVerified":len(photos), "publicBytesVerified":sum(p.size for p in photos)}


def cli():
    parser = argparse.ArgumentParser(description="Guarded, immutable nine-photo catalog pilot.")
    parser.add_argument("--manifest", required=True)
    op = parser.add_mutually_exclusive_group()
    op.add_argument("--apply", action="store_true")
    op.add_argument("--rollback", action="store_true")
    op.add_argument("--verify-public", action="store_true", help="Read all nine unchanged HTTPS image URLs, no credentials.")
    args = parser.parse_args()
    photos = load_manifest(args.manifest)
    if args.verify_public:
        print(json.dumps(verify_public(photos),sort_keys=True)); return
    import boto3
    from botocore.config import Config
    import psycopg
    e = os.environ
    require(e.get("COVIE_U3_NEW_CATALOG_UPLOADS","").lower()=="false", "Disable new U3 routing before this operation.")
    source_ep = urlsplit(e["COVIE_STORAGE_INTERNAL_ENDPOINT"])
    require(source_ep.scheme == "http" and source_ep.hostname in {"127.0.0.1","::1"}
            and source_ep.username is None and source_ep.password is None and source_ep.path in ("","/")
            and not source_ep.query and not source_ep.fragment, "Legacy storage must use the trusted numeric loopback endpoint.")
    require(e.get("PGDATABASE") == "covie_demo" and e.get("PGHOST") in {"127.0.0.1","::1"},
            "Expected an explicit loopback connection to covie_demo.")
    require(e.get("PGUSER") and e.get("PGPORT"), "Explicit PostgreSQL role and port required.")
    source_bucket, dest_bucket = e["COVIE_STORAGE_BUCKET"], e["COVIE_U3_BUCKET"]
    require(source_bucket=="covie-media" and re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]",dest_bucket),
            "Unexpected legacy bucket or invalid U3 bucket name.")
    cfg = Config(signature_version="s3v4",connect_timeout=4,read_timeout=12,
                 retries={"total_max_attempts":1},s3={"addressing_style":"path"})
    with closing(boto3.client("s3",config=cfg,endpoint_url=source_ep.geturl(),region_name=e["COVIE_STORAGE_REGION"],
                aws_access_key_id=e["AWS_ACCESS_KEY_ID"],aws_secret_access_key=e["AWS_SECRET_ACCESS_KEY"])) as src, \
            closing(boto3.client("s3",config=cfg,endpoint_url=ENDPOINT,region_name=REGION,
                aws_access_key_id=e["COVIE_U3_ACCESS_KEY_ID"],aws_secret_access_key=e["COVIE_U3_SECRET_ACCESS_KEY"])) as dest, \
            psycopg.connect(host=e["PGHOST"], hostaddr=e["PGHOST"], dbname=e["PGDATABASE"], connect_timeout=5, autocommit=True) as conn:
        # Operator uses the already authorized application DB role; never discover credentials or repair grants.
        db, role, standby = conn.execute("select current_database(),current_user,pg_is_in_recovery()").fetchone()
        require(db == "covie_demo" and role == e["PGUSER"] and not standby,
                "Expected active covie_demo under the explicitly selected role.")
        result = run("apply" if args.apply else "rollback" if args.rollback else "dry-run",
                     photos,conn,src,source_bucket,dest,dest_bucket)
    if args.apply or args.rollback:
        try:
            result.update(verify_public(photos))
        except Exception:
            # Transaction is already committed. Never report a rollback or retry blindly.
            print(json.dumps({**result,"publicVerification":"pending"}, sort_keys=True))
            raise Stop("Database transaction finished, public verification not complete. Run --verify-public.")
    print(json.dumps(result,sort_keys=True))


if __name__=="__main__":
    try:
        cli()
    except Stop as exc:
        sys.exit("Stopped safely: "+str(exc))
    except Exception as exc:
        # No SDK request objects, transport URLs, object keys, usernames, or messages in public logs.
        err=getattr(exc,"response",{}).get("Error",{}).get("Code","")
        err=err if isinstance(err,str) and re.fullmatch(r"[A-Za-z0-9_]{1,48}",err) else ""
        sys.exit("Stopped; run dry-run before any retry. Error: "+type(exc).__name__+(" "+err if err else ""))
