"""Offline tests for the migration's explicitly authorized conditional HTTPS transport."""
from contextlib import closing
from hashlib import sha256
from io import BytesIO
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

import boto3
from botocore.config import Config
import catalog_u3_pilot as m
from catalog_u3_canary import IMAGE


class Reply:
    status=200
    def __init__(self,url): self.url=url
    def close(self): pass
    def geturl(self): return self.url


class Recorder:
    def __init__(self,outcome): self.calls=[]; self.outcome=outcome
    def open(self,req,timeout):
        self.calls.append(req)
        if isinstance(self.outcome,int):
            raise HTTPError(req.full_url,self.outcome,"synthetic",{},BytesIO())
        if self.outcome=="timeout": raise TimeoutError()
        return Reply(req.full_url if self.outcome=="ok" else req.full_url+"/unexpected")


class TestPresignedPUT(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch("botocore.httpsession.URLLib3Session.send",side_effect=AssertionError("Network blocked")))
        self.data=IMAGE
        self.p=m.Photo(UUID(int=1),UUID(int=2),"operator-canary/catalog-u3-v1.jpg","image/jpeg",len(self.data),
                       sha256(self.data).hexdigest())
        self.sdk=self.client(m.ENDPOINT,m.REGION)
    def client(self,ep,r):
        return self.enterContext(closing(boto3.client("s3",endpoint_url=ep,region_name=r,aws_access_key_id="offline",
            aws_secret_access_key="offline",config=Config(signature_version="s3v4",s3={"addressing_style":"path"}))))
    def test_real_sdk_signature_headers_truthful_user_agent_and_no_browser_origin(self):
        op=Recorder("ok")
        m.upload_presigned(self.sdk,"qa-photos",self.p,self.data,opener=op)
        self.assertEqual(len(op.calls),1)
        q=op.calls[0]
        self.assertEqual(q.data,self.data)
        self.assertEqual(q.get_method(),"PUT")
        headers={k.lower():v for k,v in q.header_items()}
        self.assertEqual(headers,{"user-agent":"CoVie-CatalogMigration/1","content-length":str(len(self.data)),
                                 "content-type":"image/jpeg","if-none-match":"*"})
        uri=urlsplit(q.full_url)
        self.assertEqual(uri.netloc,"u3.altare.global")
        self.assertEqual(uri.path,"/qa-photos/"+self.p.target)
        self.assertEqual(parse_qs(uri.query)["X-Amz-SignedHeaders"],["content-length;content-type;host;if-none-match"])
    def test_status_timeout_redirect_stop_without_second_attempt(self):
        for failure in (301,307,403,409,412,503,"timeout","redirect"):
            with self.subTest(failure=failure):
                op=Recorder(failure)
                with self.assertRaises(m.Stop) as e:
                    m.upload_presigned(self.sdk,"qa-photos",self.p,self.data,opener=op)
                self.assertNotIn("X-Amz-",str(e.exception))
                self.assertEqual(len(op.calls),1)
    def test_actual_redirect_handler_never_redirects_a_request(self):
        self.assertIsNone(m.NoRedirects().redirect_request(None,None,307,"test",{},m.ENDPOINT+"/other"))
    def test_waits_for_trusted_target_header_and_full_bytes_before_request(self):
        for field in ("host", "signed_header", "body", "fixture"):
            with self.subTest(field=field):
                op=Recorder("ok")
                sdk=self.sdk
                if field in ("host","signed_header"):
                    base=sdk
                    def sign(*a,**kw):
                        u=base.generate_presigned_url(*a,**kw)
                        return u.replace("u3.altare.global","unapproved.invalid") if field=="host" else u.replace("if-none-match","x-other")
                    sdk=SimpleNamespace(meta=base.meta,generate_presigned_url=sign)
                with self.assertRaises(m.Stop):
                    m.upload_presigned(sdk,"qa-photos",self.p,b"x" if field=="body" else self.data,
                                         fixture_endpoint="http://unapproved.invalid" if field=="fixture" else None,opener=op)
                self.assertFalse(op.calls)
    def test_loopback_can_only_be_injected_for_fixed_fixture_bucket(self):
        ep="http://127.0.0.1:30001"; sdk=self.client(ep,"us-east-1")
        good=Recorder("ok")
        m.upload_presigned(sdk,"fixture-target",self.p,self.data,fixture_endpoint=ep,opener=good)
        self.assertEqual(len(good.calls),1)
        for bucket,fixture in (("qa-photos",ep),("fixture-target",None)):
            op=Recorder("ok")
            with self.assertRaises(m.Stop): m.upload_presigned(sdk,bucket,self.p,self.data,fixture_endpoint=fixture,opener=op)
            self.assertFalse(op.calls)


if __name__=="__main__": unittest.main()
