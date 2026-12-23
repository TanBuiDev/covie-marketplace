"""Offline canary regression; operations are stubbed, AWS SDK signing is real. No provider I/O."""
from contextlib import closing
from io import BytesIO
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
import catalog_u3_canary as c


BUCKET = "covie-offline-fixture"
ETAG = '"fixture-etag"'


def response_error(code):
    return ClientError({"Error":{"Code":str(code)}, "ResponseMetadata":{"HTTPStatusCode":code}},"fixture")


class Store:
    def __init__(self, sdk):
        self.sign=sdk
        self.exists=False
        self.puts=self.deletes=0
        self.headers="content-type,if-none-match"
        self.head_denied=False
        self.public=False
        self.ignore_condition=False
        self.delete_denied=False
        self.retain_on_delete=False
        self.bad_range=False
        self.delete_args=None
    def head_bucket(self,**_):
        return {"ResponseMetadata":{"HTTPStatusCode":200}}
    def head_object(self,**kw):
        assert kw=={"Bucket":BUCKET,"Key":c.KEY}
        if self.head_denied: raise response_error(403)
        if not self.exists: raise response_error(404)
        return {"ResponseMetadata":{"HTTPStatusCode":200},"ContentType":c.MIME,"ContentLength":len(c.IMAGE),
                "ETag":ETAG,"LastModified":"fixed-fixture"}
    def get_object(self,**kw):
        assert kw["Key"]==c.KEY and kw["Bucket"]==BUCKET and kw["IfMatch"]==ETAG
        part="Range" in kw
        data=c.IMAGE[16:48] if part else c.IMAGE
        res={"ResponseMetadata":{"HTTPStatusCode":206 if part else 200},
             "ContentType":c.MIME,"ContentLength":len(data),"Body":BytesIO(data[:-1] if part and self.bad_range else data)}
        if part: res["ContentRange"]=f"bytes 16-47/{len(c.IMAGE)}"
        return res
    def generate_presigned_url(self,*args,**kwargs):
        return self.sign.generate_presigned_url(*args,**kwargs)
    def delete_object(self,**kw):
        self.deletes+=1
        self.delete_args=kw
        assert kw=={"Bucket":BUCKET,"Key":c.KEY,"IfMatch":ETAG}
        if self.delete_denied: raise response_error(501)
        if not self.retain_on_delete: self.exists=False
        return {"ResponseMetadata":{"HTTPStatusCode":204}}
    def http(self,method,url,headers,payload=None):
        endpoint=urlsplit(url)
        assert endpoint.netloc=="u3.altare.global" and endpoint.path=="/"+BUCKET+"/"+c.KEY
        if method=="GET":
            assert not endpoint.query
            return (206 if self.public else 403),{}
        assert parse_qs(endpoint.query)["X-Amz-SignedHeaders"]==["content-length;content-type;host;if-none-match"]
        if method=="OPTIONS":
            assert headers["Access-Control-Request-Headers"]=="content-type,if-none-match"
            if headers["Origin"]==c.OTHER_ORIGIN: return 403,{}
            return 204,{"access-control-allow-origin":c.SITE,"access-control-allow-methods":"PUT",
                        "access-control-allow-headers":self.headers}
        assert method=="PUT" and headers["If-None-Match"]=="*" and headers["Content-Length"]==str(len(c.IMAGE))
        assert payload==c.IMAGE and headers["Content-Type"]==c.MIME
        self.puts+=1
        existed=self.exists; self.exists=True
        return (200 if not existed or self.ignore_condition else 412),{"access-control-allow-origin":c.SITE}


class TestCanary(unittest.TestCase):
    def setUp(self):
        self.block=self.enterContext(patch("botocore.httpsession.URLLib3Session.send",side_effect=AssertionError("Network forbidden")))
        self.sdk=self.enterContext(closing(boto3.client("s3",config=Config(signature_version="s3v4",s3={"addressing_style":"path"}),
                endpoint_url=c.EDGE,region_name=c.REGION,aws_access_key_id="offline",aws_secret_access_key="offline")))
        self.s=Store(self.sdk)
    def run_smoke(self,write=True,clean=True):
        return c.canary(self.s,BUCKET,write,http=self.s.http,cleanup_after_success=clean)
    def test_read_only_and_pairing(self):
        self.assertFalse(self.run_smoke(False,False)["complete"])
        with self.assertRaises(c.Halt): self.run_smoke(False,True)
        self.assertEqual((self.s.puts,self.s.deletes),(0,0))
    def test_preflight_requires_both_explicit_names(self):
        for allowed in ("content-type","if-none-match","*","content-type,*","*,if-none-match",""):
            with self.subTest(allowed=allowed), self.assertRaises(c.Halt):
                self.s.headers=allowed
                self.run_smoke()
        self.assertEqual((self.s.puts,self.s.deletes),(0,0))
    def test_success_and_conditional_removal(self):
        result=self.run_smoke()
        self.assertTrue(result["complete"] and result["cleanupVerified"])
        self.assertEqual([result[k] for k in ("newPutStatus","repeatPutStatus","deleteHttp","cleanupHead")],[200,412,204,404])
        self.assertFalse(self.s.exists)
        self.assertEqual(self.s.deletes,1)
    def test_reconciled_never_deleted(self):
        self.s.exists=True
        result=self.run_smoke()
        self.assertFalse(result["complete"])
        self.assertTrue(result["reconciledExistingVerified"] and result["needsPriorCreateReceipt"])
        self.assertEqual(self.s.deletes,0)
    def test_failed_guard_never_deletes(self):
        for flag, expected in (("head_denied",0),("public",1),("ignore_condition",2),("bad_range",1)):
            with self.subTest(flag=flag):
                self.s=Store(self.sdk);setattr(self.s,flag,True)
                with self.assertRaises(c.Halt): self.run_smoke()
                self.assertEqual((self.s.puts,self.s.deletes),(expected,0))
    def test_unsupported_conditional_delete_retains_object(self):
        self.s.delete_denied=True
        result=self.run_smoke()
        self.assertFalse(result["cleanupVerified"])
        self.assertEqual(result["deleteHttp"],501)
        self.assertEqual(self.s.deletes,1)
        self.assertTrue(self.s.exists)
    def test_204_is_not_proof_of_removal(self):
        self.s.retain_on_delete=True
        result=self.run_smoke()
        self.assertFalse(result["cleanupVerified"])
        self.assertEqual(result["cleanupHead"],200)
        self.assertEqual(self.s.deletes,1)
    def test_sdk_serializes_and_signs_if_match_before_transport(self):
        class Captured(Exception): pass
        def capture(request,**kwargs):
            c.guard_signed_request(request,BUCKET)
            self.assertEqual(request.headers["If-Match"],ETAG.encode("ascii"))
            raise Captured
        self.sdk.meta.events.register_first("before-send.s3.DeleteObject",capture)
        with self.assertRaises(Captured):
            self.sdk.delete_object(Bucket=BUCKET,Key=c.KEY,IfMatch=ETAG)
        with self.assertRaises(c.Halt):
            self.sdk.delete_object(Bucket=BUCKET,Key=c.KEY)
        self.block.assert_not_called()


if __name__=="__main__":
    unittest.main()
