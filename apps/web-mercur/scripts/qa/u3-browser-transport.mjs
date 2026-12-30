// Offline browser contract: real Mercur seller component + clientApi, private disposable MinIO.
// See u3-browser-transport.md. Never pass a cloud endpoint, key, or real object to this script.
import assert from 'node:assert/strict';
import {createServer, request as forward} from 'node:http';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {existsSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID} from 'node:crypto';
const app=fileURLToPath(new URL('../..',import.meta.url));
const appRequire=createRequire(join(app,'package.json'));
function dependency(name) {
  try { return appRequire(name); } catch (err) {
    if (err.code!=='MODULE_NOT_FOUND') throw err;
    const modules=join(app,'node_modules','.pnpm');
    const prefix=name.replace('/','+')+'@';
    const candidates=readdirSync(modules).filter(n=>n.startsWith(prefix)).sort().reverse();
    for(const d of candidates){const p=join(modules,d,'node_modules',name);if(existsSync(p)) return appRequire(p);}
    throw Error('Install the locked web-mercur QA dependencies: '+name);
  }
}
const {build}=dependency('esbuild');
const {S3Client,CreateBucketCommand,PutObjectCommand,HeadObjectCommand,GetObjectCommand}=dependency('@aws-sdk/client-s3');
const {getSignedUrl}=dependency('@aws-sdk/s3-request-presigner');
const {chromium,expect}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const image='cgr.dev/chainguard/minio@sha256:a05a4497e8dce3cb7a7a1bf1872ba5d30ea988f1e8c22c9e0920503761c4b5f1';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP4z8DwHwAFAP+JmT0dAAAAAElFTkSuQmCC','base64');
const testName='covie-qa-u3-browser-'+randomUUID(), bucket='fixture-images', region='auto';
const credentials={accessKeyId:'fixture-'+randomBytes(8).toString('hex'),secretAccessKey:randomBytes(32).toString('hex')};
const init=()=>({options:[],puts:[],completes:0,init:0,signScope:false,headers:false,errors:[]});
let meter=init(), mode='ok', browser, server, edge, storage, signer, didStart=false;
let appOrigin,storeOrigin,port; const assets=new Map();
const csp=o=>"default-src 'none'; script-src 'self'; img-src blob: 'self'; connect-src 'self' "+o;
const listen=async srv=>{await new Promise((ok,no)=>srv.once('error',no).listen(0,'127.0.0.1',ok));return 'http://127.0.0.1:'+srv.address().port};
const close=srv=>new Promise(ok=>{if(!srv)return ok();srv.close(ok);srv.closeAllConnections()});
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const read=async req=>{const chunks=[];for await(const b of req) chunks.push(b);return JSON.parse(Buffer.concat(chunks).toString())};
const docker=(args,env=process.env)=>execFileSync('docker',args,{encoding:'utf8',env,stdio:['ignore','pipe','pipe']}).trim();
const host='127.0.0.1';
async function bundle(){
  // Only visual dependencies are shims. Use the real input/input validation, Blob preview, CSRF,
  // upload/init/complete handling, browser fetch/File, and actual clientApi code.
  const entry="import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {CatalogMediaUploader as U} from './src/components/seller-core/catalog-media-uploader';function App(){const [i,set]=useState([]);return React.createElement(U,{items:i,onChange:set})}createRoot(document.getElementById('app')).render(React.createElement(App));";
  const result=await build({stdin:{contents:entry,resolveDir:app,loader:'js'},absWorkingDir:app,tsconfig:join(app,'tsconfig.json'),bundle:true,write:false,platform:'browser',jsx:'automatic',target:'es2022',define:{'process.env.NODE_ENV':'"production"','process.env.COVIE_API_INTERNAL_URL':'undefined'},plugins:[{name:'presentation-fixture',setup(b){
    b.onResolve({filter:/^(sonner|@\/lib\/notifications|@medusajs\/icons|@\/components\/commerce\/ImageLightbox|@\/components\/atoms\/Button\/Button)$/},args=>({path:args.path,namespace:'presentation'}));
    b.onLoad({filter:/.*/,namespace:'presentation'},()=>({contents:"export const toast={success(){},error(){}};export const Button='button';export const ArrowLeft=()=>null,ArrowRight=()=>null,Plus=()=>null,Trash=()=>null,ImageLightbox=()=>null;"}));
  }}]});
  return result.outputFiles[0].contents;
}
async function main(){
  const js=await bundle();
  docker(['run','--pull=never','-d','--rm','--name',testName,'--tmpfs','/data:rw','-p','127.0.0.1::9000','-e','MINIO_ROOT_USER','-e','MINIO_ROOT_PASSWORD','-e','MINIO_SITE_REGION=auto',image,'server','/data'],
      {...process.env,MINIO_ROOT_USER:credentials.accessKeyId,MINIO_ROOT_PASSWORD:credentials.secretAccessKey});
  didStart=true;
  const mapped=docker(['port',testName,'9000/tcp']).match(/^127\.0\.0\.1:(\d+)$/);assert.ok(mapped,'test storage must bind only loopback');
  port=Number(mapped[1]);const internal='http://'+host+':'+port;
  let ready=false;for(let i=0;i<50&&!ready;i++){ready=await fetch(internal+'/minio/health/ready').then(r=>r.ok).catch(()=>false);if(!ready)await new Promise(r=>setTimeout(r,150));}
  assert.ok(ready,'fixture MinIO not ready');
  const sdk=endpoint=>new S3Client({endpoint,region,forcePathStyle:true,credentials,requestChecksumCalculation:'WHEN_REQUIRED',maxAttempts:1});
  storage=sdk(internal);await storage.send(new CreateBucketCommand({Bucket:bucket,CreateBucketConfiguration:{LocationConstraint:region}}));
  edge=createServer((req,res)=>{
    const origin=req.headers.origin;
    // Only fixture policy changes between test cases. Browser enforces the response, not Playwright.
    if(req.method==='OPTIONS'){
      meter.options.push({origin,method:req.headers['access-control-request-method'],headers:req.headers['access-control-request-headers']});
      const allowed=mode==='origin-denied'?'http://localhost:1':appOrigin;
      res.writeHead(204,{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Methods':'PUT','Access-Control-Allow-Headers':mode==='header-denied'?'Content-Type':'Content-Type, If-None-Match','Access-Control-Max-Age':'0',Vary:'Origin'});return res.end();
    }
    if(req.method!=='PUT'||origin!==appOrigin){res.writeHead(403);return res.end()}
    // Transparent local proxy. MinIO, not this fixture, validates the SDK-issued URL and write preconditions.
    const out=forward({host,port,path:req.url,method:'PUT',headers:req.headers},up=>{
      meter.puts.push({status:up.statusCode,type:req.headers['content-type'],condition:req.headers['if-none-match'],cookie:!!req.headers.cookie,auth:!!req.headers.authorization});
      const passthrough=Object.fromEntries(Object.entries(up.headers).filter(([h])=>!h.startsWith('access-control-')&&h!=='vary'));res.writeHead(up.statusCode,{...passthrough,'Access-Control-Allow-Origin':appOrigin,Vary:'Origin'});up.pipe(res);
    });
    out.on('error',()=>{res.writeHead(502);res.end()});req.pipe(out);
  });storeOrigin=await listen(edge);signer=sdk(storeOrigin);
  const handle=async(req,res)=>{
    if(req.url==='/') {res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':mode==='csp-denied'?csp(''):csp(storeOrigin)});return res.end('<!doctype html><div id="app"></div><script defer src="/app.js"></script>')}
    if(req.url==='/app.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(js)}
    if(req.url==='/api/v1/auth/csrf')return json(res,200,{token:'fixture-csrf'});
    if(req.method!=='POST'||req.headers['x-csrf-token']!=='fixture-csrf')return json(res,404,{});
    if(req.url==='/api/v1/media/uploads'){
      const r=await read(req);assert.deepEqual(r,{purpose:'CATALOG_IMAGE',contentType:'image/png',fileSize:png.length});
      const id=randomUUID(),key='u3-catalog/fixture/'+id+'.png';
      if(mode==='already-exists')await storage.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:Buffer.from('fixture-original')}));
      const url=await getSignedUrl(signer,new PutObjectCommand({Bucket:bucket,Key:key,ContentLength:png.length,ContentType:'image/png',IfNoneMatch:'*'}),{expiresIn:90,signableHeaders:new Set(['content-type','if-none-match'])});
      const u=new URL(url);meter.signScope=u.origin===storeOrigin&&u.pathname==='/'+bucket+'/'+key&&u.searchParams.get('X-Amz-Credential')?.includes('/auto/s3/aws4_request');
      meter.headers=['content-type','if-none-match'].every(h=>u.searchParams.get('X-Amz-SignedHeaders')?.split(';').includes(h));
      assets.set(id,key);meter.init++;meter.key=key;
      return json(res,201,{mediaId:id,method:'PUT',uploadUrl:url,requiredHeaders:{'Content-Type':'image/png','If-None-Match':'*'}});
    }
    const m=req.url.match(/^\/api\/v1\/media\/([a-f0-9-]+)\/complete$/);
    if(m&&assets.has(m[1])){meter.completes++;const Key=assets.get(m[1]);const meta=await storage.send(new HeadObjectCommand({Bucket:bucket,Key}));assert.equal(meta.ContentType,'image/png');assert.equal(meta.ContentLength,png.length);
      const obj=await storage.send(new GetObjectCommand({Bucket:bucket,Key}));assert.deepEqual(Buffer.from(await obj.Body.transformToByteArray()),png);
      return json(res,200,{id:m[1],status:'READY',verifiedAt:new Date().toISOString(),fileSize:png.length,purpose:'CATALOG_IMAGE'});
    }return json(res,404,{});
  };
  server=createServer((req,res)=>{handle(req,res).catch(e=>{meter.errors.push(e.name+': '+String(e.message).replace(/https?:\/\/[^ ]+/g,'[url]').slice(0,180));json(res,500,{error:{message:'fixture failed'}})})});appOrigin=await listen(server);
  const executablePath=[process.env.CHROME_EXECUTABLE_PATH,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x=>x&&existsSync(x));
  browser=await chromium.launch({headless:true,executablePath});
  for(const test of ['ok','already-exists','origin-denied','header-denied','csp-denied']){
    mode=test;meter=init();const ctx=await browser.newContext({serviceWorkers:'block'});
    try{
      // Same IP, different port: the session cookie exists but cross-origin PUT must not send it.
      await ctx.addCookies([{name:'session-fixture',value:'no-real-account',url:appOrigin}]);
      const page=await ctx.newPage();page.on('pageerror',e=>console.error('Fixture browser error: '+String(e.message).replace(/https?:\/\/[^ ]+/g,'[url]')));page.setDefaultTimeout(7000);await page.goto(appOrigin,{waitUntil:'load'});
      await page.getByTestId('catalog-media-file-input').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:png});
      if(test==='ok') await expect(page.locator('[data-testid^="catalog-media-item-"]')).toHaveCount(1);
      else await expect(page.getByTestId('catalog-media-error')).toBeVisible();
      assert.deepEqual(meter.errors,[]);assert.equal(meter.init,1);assert.ok(meter.signScope&&meter.headers);
      assert.equal(meter.completes,test==='ok'?1:0);
      assert.equal(meter.options.length,test==='csp-denied'?0:1);
      if(meter.options.length){const o=meter.options[0];assert.equal(o.origin,appOrigin);assert.equal(o.method,'PUT');assert.deepEqual(o.headers.toLowerCase().split(',').map(h=>h.trim()).sort(),['content-type','if-none-match']);}
      if(test==='ok'||test==='already-exists'){
        assert.deepEqual(meter.puts,[{status:test==='ok'?200:412,type:'image/png',condition:'*',cookie:false,auth:false}]);
        const raw=await fetch(internal+'/'+bucket+'/'+meter.key);assert.equal(raw.status,403);await raw.body?.cancel();
        if(test==='already-exists'){const o=await storage.send(new GetObjectCommand({Bucket:bucket,Key:meter.key}));assert.equal(await o.Body.transformToString(),'fixture-original');}
      } else assert.equal(meter.puts.length,0,'browser rejected before PUT');
      console.log('PASS '+test+': preflight='+meter.options.length+' PUT='+meter.puts.length+' complete='+meter.completes);
    } finally {await ctx.close()}
  }
}
try{await main()}catch(e){console.error('U3 QA failed:',mode,JSON.stringify(meter),String(e.message).replace(/https?:\/\/[^ \n]+/g,'[redacted-url]').slice(0,1100));process.exitCode=1}
finally{await browser?.close();await close(server);await close(edge);signer?.destroy();storage?.destroy();if(didStart)docker(['stop','-t','2',testName]);}
