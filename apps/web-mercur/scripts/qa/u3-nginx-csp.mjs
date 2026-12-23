// Production Nginx/CSP on loopback only. Chromium requests to U3/probe hosts are intercepted before network.
import assert from 'node:assert/strict';
import { execFileSync as exec } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID, createHash, X509Certificate } from 'node:crypto';
import { existsSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
const {chromium}=createRequire(new URL('../../../web/package.json',import.meta.url))('@playwright/test');
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const p=(...parts)=>join(root,...parts);
const docker=(...args)=>exec('docker',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const image='nginx@sha256:a8b39bd9cf0f83869a2162827a0caf6137ddf759d50a171451b335cecc87d236';
const fixture=mkdtempSync(join(tmpdir(),'covie-qa-u3-csp-'));
const created=[]; const file=(n,data)=>{const path=join(fixture,n);created.push(path);if(data!==undefined)writeFileSync(path,data);return path};
const tlsCert=file('cert.pem'),tlsKey=file('key.pem');
const deny='https://other-storage.invalid', u3='https://u3.altare.global';
const before="default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'; img-src 'self' data: blob: https:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; upgrade-insecure-requests";
const mounts=(source,target)=>['--mount',`type=bind,source=${source},target=${target},readonly`];
let chrome;
try {
  // Ephemeral certificate: trust only this public key on the test browser, not arbitrary TLS.
  const gitSSL='C:/Program Files/Git/usr/bin/openssl.exe';
  exec(existsSync(gitSSL)?gitSSL:'openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',tlsKey,'-out',tlsCert],{stdio:'pipe'});
  const spki=createHash('sha256').update(new X509Certificate(readFileSync(tlsCert)).publicKey.export({format:'der',type:'spki'})).digest('base64');
  const upstream=file('upstream.conf',`pid /tmp/nginx-qa-origin.pid; events {} http { server { listen 127.0.0.1:3000; listen 127.0.0.1:8080; location / {default_type text/html; return 200 '<html><body>CoVie local origin</body></html>';} } }`);
  const altare=file('qa-altare.conf',`user nginx; events {} http { map $host $covie_u3_connect {include /etc/nginx/covie-u3-csp/*.map;} server {listen 443 ssl; ssl_certificate /etc/nginx/tls/fullchain.pem; ssl_certificate_key /etc/nginx/tls/privkey.pem; add_header X-Content-Type-Options nosniff always; add_header X-Robots-Tag "noindex, nofollow" always; add_header Referrer-Policy same-origin always; include /etc/nginx/qa-altare-header.conf; location / {default_type text/html;return 200 '<html>CoVie fixture</html>';} } }`);
  const executablePath=[process.env.CHROME_EXECUTABLE_PATH,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(x=>x&&existsSync(x));
  chrome=await chromium.launch({headless:true,executablePath,args:['--ignore-certificate-errors-spki-list='+spki]});
  for(const surface of ['prod','altare-fixture']) for(const enabled of [false,true]){
    const name='covie-qa-u3-csp-'+randomUUID();let running=false,ctx;
    try{
      const config=surface==='prod'?p('infra/docker/nginx.prod.conf'):altare;
      docker('run','--pull=never','--rm','-d','--name',name,'--add-host','api:127.0.0.1','--add-host','web:127.0.0.1','-p','127.0.0.1::443',
        ...mounts(config,'/etc/nginx/nginx.conf'),...mounts(p('infra/docker/security-headers.conf'),'/etc/nginx/security-headers.conf'),
        ...mounts(tlsCert,'/etc/nginx/tls/fullchain.pem'),...mounts(tlsKey,'/etc/nginx/tls/privkey.pem'),...mounts(upstream,'/tmp/qa-upstream.conf'),
        ...mounts(p('infra/docker/u3-csp/altare-header.conf'),'/etc/nginx/qa-altare-header.conf'),
        ...(enabled?mounts(p('infra/docker/u3-csp/global.map'),'/etc/nginx/covie-u3-csp/global.map'):[]),image);running=true;
      docker('exec',name,'nginx','-t');if(surface==='prod')docker('exec',name,'nginx','-c','/tmp/qa-upstream.conf');
      const pub=docker('port',name,'443/tcp').match(/^127\.0\.0\.1:(\d+)$/);assert.ok(pub);
      const local='https://127.0.0.1:'+pub[1],targets=[];
      ctx=await chrome.newContext({serviceWorkers:'block'});
      await ctx.route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin===local)return route.continue();
        targets.push(url.origin);if(url.origin!==u3&&url.origin!==deny)return route.abort();
        // No actual exterior network. A CSP rejection must happen before this route can run.
        return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':local},body:'offline storage canary'});
      });
      const page=await ctx.newPage();const resp=await page.goto(local+'/');assert.equal(resp.status(),200);
      const all=await resp.headersArray(),csps=all.filter(h=>h.name.toLowerCase()==='content-security-policy').map(h=>h.value);
      const directive="connect-src 'self'"+(enabled?' '+u3:'')+';';
      assert.deepEqual(csps,[surface==='prod'?before.replace("connect-src 'self';",directive):directive]); // no conflicting duplicate policies
      assert.equal(await resp.headerValue('X-Content-Type-Options'),'nosniff');
      if(surface==='prod'){assert.equal(await resp.headerValue('X-Frame-Options'),'DENY');assert.equal(await resp.headerValue('Strict-Transport-Security'),'max-age=31536000; includeSubDomains');}
      else assert.equal(await resp.headerValue('X-Robots-Tag'),'noindex, nofollow');
      const probe=target=>page.evaluate(async target=>{try{return (await fetch(target+'/qa-probe')).ok}catch{return false}},target);
      assert.equal(await probe(local),true);assert.equal(await probe(u3),enabled);assert.equal(await probe(deny),false);
      assert.deepEqual(targets,enabled?[u3]:[]);
      console.log('PASS '+surface+' opt-in='+enabled+': nginx -t/header parity + Chromium self, exact U3, and denied host');
    }finally{await ctx?.close();if(running)docker('stop','-t','1',name);}
  }
} finally {
  await chrome?.close();
  // Remove exact named ephemeral files only; never traverse user paths.
  for(const f of created)if(existsSync(f))unlinkSync(f);rmdirSync(fixture);
}
