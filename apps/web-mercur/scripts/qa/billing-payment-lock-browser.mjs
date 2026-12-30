#!/usr/bin/env node
/**
 * Synthetic, loopback-only browser regression. Build first:
 * COVIE_API_INTERNAL_URL=http://127.0.0.1:18981 pnpm build
 * Run: node scripts/qa/billing-payment-lock-browser.mjs
 * The test starts its own API 18981 + production Next 13901. No real credentials,
 * database, provider calls, payment links opened, or shared server mutations.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const api = 'http://127.0.0.1:18981';
const origin = 'http://127.0.0.1:13901';
const fixtureMarker = 'billing-payment-lock-fixture-v1';
const key = 'billing.payment_locked';
const setting = '/api/v1/admin/settings/' + key;
const merchant = {id:'qa-merchant',name:'Cửa hàng kiểm thử',slug:'qa-merchant',status:'ACTIVE',currentUserRole:'OWNER'};
const billing = '/api/v1/merchants/' + merchant.id + '/billing';
const plan = {code:'QA_PLAN',name:'Gói kiểm thử',cycleMonths:1,priceVnd:90000};
const invoice = {invoiceId:'qa-issued-invoice',invoiceNumber:'QA-001',status:'PENDING_PAYMENT',amountVnd:90000,createdAt:'2026-12-30T12:00:00Z'};
const existingLink = 'https://pay.payos.vn/web/00000000000000000000000000000000';
const state = {locked:true,version:null,provider:false,failOverview:false,history:[],patches:[],quotes:0,attempts:0};
const expiry = () => new Date(Date.now() + 300_000).toISOString();
const availability = () => ({paymentLocked:state.locked,paymentProviderReady:state.provider,paymentEnabled:state.provider&&!state.locked});
const change = (locked, reason, actor) => {
  const previous = state.locked;
  state.locked = locked;
  state.version = state.version === null ? 0 : state.version + 1;
  state.history.unshift({id:'history-'+state.version,oldValue:previous,newValue:locked,reason,
    changedByUserId:actor,changedAt:new Date().toISOString()});
};
const json = (res,status,payload) => {
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(payload));
};
const fail = (res,status,code) => json(res,status,{error:{code,message:code}});
const server = createServer(async (req,res) => {
  try {
    const path = new URL(req.url,api).pathname;
    const role = req.headers.cookie?.match(/(?:^|;\s*)qa_billing_role=(system|reader|seller)(?:;|$)/)?.[1];
    const isAdmin = role === 'system';
    const actor = 'qa-'+role;
    const me = {id:actor,email:actor+'@invalid.test',displayName:actor,globalRoles:role==='seller'?['BUYER']:['ADMIN']};
    if (path === '/api/v1/qa-billing-fixture') return json(res,200,{marker:fixtureMarker});
    if (!role) return fail(res,401,'UNAUTHENTICATED');
    if (path === '/api/v1/me') return json(res,200,me);
    if (path === '/api/v1/me/merchants') return json(res,200,role==='seller'?[merchant]:[]);
    if (path === '/api/v1/admin/access/me') return json(res,200,{userId:actor,globalRoles:me.globalRoles,adminGroups:isAdmin?['SYSTEM_ADMIN']:['FINANCE'],systemAdmin:isAdmin});
    if (path === '/api/v1/auth/csrf') return json(res,200,{token:'qa-csrf'});
    if (req.method !== 'GET' && req.headers['x-csrf-token'] !== 'qa-csrf') return fail(res,403,'CSRF_INVALID');
    if (path === '/api/v1/admin/billing/overview') {
      if (state.failOverview) return fail(res,503,'QA_TEMPORARY');
      return json(res,200,{collectedVnd:0,paidInvoices:0,pendingInvoices:1,entitledShops:1,reconciliationAlerts:0,
        ...availability(),canManagePaymentLock:isAdmin});
    }
    if (path === '/api/v1/admin/settings' && isAdmin)
      return json(res,200,[{key,valueType:'BOOLEAN',defaultValue:true,allowedScopes:['GLOBAL']}]);
    if (path === setting && req.method === 'GET') {
      if (!isAdmin) return fail(res,403,'FORBIDDEN');
      const source = state.version === null ? undefined : {scopeType:'GLOBAL',value:state.locked,version:state.version};
      return json(res,200,{key,effectiveValue:state.locked,effectiveSource:source,persistedOverrides:source?[source]:[]});
    }
    if (path === setting + '/history') {
      if (!isAdmin) return fail(res,403,'FORBIDDEN');
      if (state.version === null) return fail(res,404,'NOT_FOUND');
      return json(res,200,{content:state.history,totalPages:1});
    }
    if (path === setting && req.method === 'PATCH') {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw), ifMatch = req.headers['if-match'];
      state.patches.push({ifMatch, body, role});
      if (!isAdmin) return fail(res,403,'FORBIDDEN');
      if (body.scopeType!=='GLOBAL'||typeof body.value!=='boolean'||typeof body.reason!=='string'||body.reason.trim().length<3)
        return fail(res,422,'INVALID_SETTING');
      const first = state.version===null;
      if (first ? ifMatch !== undefined : ifMatch !== '"v'+state.version+'"')
        return fail(res,409,'RESOURCE_VERSION_CONFLICT');
      change(body.value,body.reason,actor);
      return json(res,first?201:200,{version:state.version,value:state.locked});
    }
    if (path === '/api/v1/billing/plans') return json(res,200,[plan]);
    if (path.startsWith(billing + '/')) {
      if (role !== 'seller') return fail(res,403,'FORBIDDEN');
      if (path === billing + '/subscription') return json(res,200,{status:'ACTIVE',cancelAtPeriodEnd:false,...availability()});
      if (path === billing + '/summary') return json(res,200,{canSell:true});
      if (path === billing + '/invoices') return json(res,200,[invoice]);
      if (path === billing + '/invoices/' + invoice.invoiceId)
        return json(res,200,{invoiceId:invoice.invoiceId,invoiceStatus:'PENDING_PAYMENT',paymentStatus:'PENDING',amountVnd:invoice.amountVnd,checkoutUrl:existingLink,expiresAt:expiry()});
      if (path === billing + '/quote' && req.method==='POST') {
        state.quotes++;
        return json(res,200,{quoteId:'qa-quote-'+state.quotes,planRevision:1,discountVnd:0,amountDueVnd:90000,quoteExpiresAt:expiry()});
      }
      if (path === billing + '/checkout') {
        // The mock has NO payment creation implementation; stale clients must recover on 503.
        state.attempts++;
        return fail(res,503,'BILLING_PAYMENT_UNAVAILABLE');
      }
    }
    return req.method==='GET'?json(res,200,[]):fail(res,405,'UNEXPECTED_MUTATION');
  } catch (error) { console.error(error.message); if (!res.headersSent) fail(res,500,'FIXTURE_ERROR'); }
});

const webDir = fileURLToPath(new URL('../../',import.meta.url));
const next = fileURLToPath(new URL('../../node_modules/next/dist/bin/next',import.meta.url));
const req = createRequire(new URL('../../../web/package.json',import.meta.url));
const { chromium, expect } = req('@playwright/test');
const executablePath = [process.env.COVIE_PLAYWRIGHT_CHROME,chromium.executablePath(),'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p=>p&&existsSync(p));
let browser, frontend, logs='';
const delay = ms => new Promise(r=>setTimeout(r,ms));
try {
  assert.ok(existsSync(new URL('../../.next/BUILD_ID',import.meta.url)), 'Build for the exact fixture upstream first.');
  // A pre-existing FE could use any upstream. Never use it.
  let occupied = false;
  try { await fetch(origin+'/api/v1/qa-billing-fixture',{signal:AbortSignal.timeout(1500)}); occupied=true; } catch { /* absent */ }
  assert.equal(occupied,false,'Stop any process on dedicated test port 13901 first.');
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18981,'127.0.0.1',resolve)});
  frontend = spawn(process.execPath,[next,'start','--hostname','127.0.0.1','--port','13901'],{
    cwd:webDir,env:{...process.env,COVIE_API_INTERNAL_URL:api,NEXT_TELEMETRY_DISABLED:'1'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  frontend.stdout.on('data',d=>logs+=d); frontend.stderr.on('data',d=>logs+=d);
  let started = false;
  for(let i=0;i<60;i++) {
    if(frontend.exitCode!==null) throw Error('Frontend exited: '+logs);
    try {
      const response=await fetch(origin+'/api/v1/qa-billing-fixture',{signal:AbortSignal.timeout(1000)});
      assert.equal(response.status,200);
      assert.deepEqual(await response.json(),{marker:fixtureMarker});
      started=true;break;
    } catch { await delay(500); }
  }
  assert.ok(started,'Frontend must proxy only to the synthetic fixture: '+logs);
  browser = await chromium.launch({headless:true,executablePath});
  async function test(role,width,description,body) {
    const context = await browser.newContext({serviceWorkers:'block',viewport:{width,height:900}});
    try {
      await context.addCookies([{name:'qa_billing_role',value:role,url:origin}]);
      await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const page=await context.newPage();
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await body(page);
      assert.deepEqual(errors,[],'Browser errors');
      console.log('PASS '+description+' width='+width);
    } finally { await context.close(); }
  }
  const section = p => p.locator('#payment-lock');
  const button = (p,name) => p.getByRole('button',{name,exact:true});
  const open = async (p, route) => { await p.goto(origin+route,{waitUntil:'domcontentloaded'}); };
  const unlock = p => button(p,'Gỡ khóa tạo liên kết');
  const lock = p => button(p,'Khóa tạo liên kết');
  const confirm = (p,name) => p.getByRole('dialog').getByRole('button',{name,exact:true});
  const reason = p => p.getByRole('dialog').getByLabel('Lý do thực hiện (ghi nhận vào nhật ký kiểm toán)');
  const history = p => button(p,'Xem lịch sử thay đổi');
  const refresh = p => button(p,'Làm mới');
  await test('system',1440,'admin first write, reason, independent provider gate and settings navigation',async p=>{
    await open(p,'/admin/settings');
    await p.getByRole('link',{name:'Quản lý khóa thanh toán'}).click();
    await expect(section(p)).toContainText('Đang khóa');
    await unlock(p).click(); await expect(confirm(p,'Gỡ khóa')).toBeDisabled();
    await reason(p).fill('  Bảo trì các gói  '); await confirm(p,'Gỡ khóa').click();
    await expect(section(p)).toContainText('cổng thanh toán chưa sẵn sàng');
    assert.deepEqual(state.patches.at(-1),{ifMatch:undefined,body:{scopeType:'GLOBAL',value:false,reason:'Bảo trì các gói'},role:'system'});
    await history(p).click();
    await expect(section(p)).toContainText('Đang khóa → Đã gỡ khóa');
    await expect(section(p)).toContainText('Bảo trì các gói');
    await expect(section(p)).toContainText('qa-system');
    await p.reload();
    await expect(lock(p)).toBeVisible();
    state.provider=true;await refresh(p).click();
    await expect(section(p)).toContainText('Có thể tạo liên kết mới');
  });
  await test('reader',390,'finance reader lacks mutation and privileged history controls',async p=>{
    await open(p,'/admin/billing');
    await expect(section(p)).toContainText('Có thể tạo liên kết mới');
    await expect(lock(p)).toHaveCount(0); await expect(unlock(p)).toHaveCount(0);
    await expect(history(p)).toHaveCount(0);
  });
  await test('system',390,'versioned lock, stale dialog rejected, fresh state, fail-closed read',async p=>{
    await open(p,'/admin/billing');
    await lock(p).click();await reason(p).fill('Khóa nhận thanh toán');await confirm(p,'Khóa liên kết mới').click();
    await expect(unlock(p)).toBeVisible();
    assert.equal(state.patches.at(-1).ifMatch,'"v0"');
    await unlock(p).click();await reason(p).fill('Cập nhật lỗi thời');
    change(false,'Phiên khác đã gỡ khóa','qa-another-admin');
    await confirm(p,'Gỡ khóa').click();
    await expect(section(p)).toContainText('Cài đặt đã thay đổi ở phiên khác');
    await expect(lock(p)).toBeVisible();assert.equal(state.locked,false);
    assert.equal(state.patches.at(-1).ifMatch,'"v1"');
    await lock(p).click();await reason(p).fill('Khóa lại sau kiểm tra');await confirm(p,'Khóa liên kết mới').click();
    await expect(unlock(p)).toBeVisible();assert.equal(state.patches.at(-1).ifMatch,'"v2"');
    await history(p).click();await expect(section(p)).toContainText('Phiên khác đã gỡ khóa');await expect(section(p)).toContainText('qa-another-admin');
    const bounds=await section(p).boundingBox();assert.ok(bounds.width<=390&&bounds.x>=0&&bounds.x+bounds.width<=391,'Responsive card exceeds viewport');
    state.failOverview=true;await refresh(p).click();
    await expect(section(p)).toContainText('Chưa rõ trạng thái khóa');await expect(lock(p)).toHaveCount(0);await expect(unlock(p)).toHaveCount(0);
    state.failOverview=false;
  });
  await test('seller',390,'locked quote, disabled new checkout, preissued status/link and independent provider gate',async p=>{
    await open(p,'/seller/billing');
    await expect(p.getByText('Đang khóa tạo liên kết mới.')).toBeVisible();
    await button(p,'Chọn gói').click();await button(p,'Xem báo giá').click();
    const checkout = button(p,'Tạo hóa đơn PayOS');
    await expect(checkout).toBeDisabled();
    await p.getByRole('button',{name:/QA-001/}).click();
    await expect(p.getByText('Chi tiết thanh toán')).toBeVisible();
    await expect(p.getByRole('link',{name:'Thanh toán trên PayOS'})).toHaveAttribute('href',existingLink);
    assert.equal(state.attempts,0);
    state.provider=false;await refresh(p).click();
    await expect(p.getByText('Đang khóa tạo liên kết mới.')).toBeVisible();
    await expect(p.getByRole('link',{name:'Thanh toán trên PayOS'})).toHaveCount(0);
    change(false,'Fixture unlock','qa-system');await refresh(p).click();
    await expect(p.getByText('Chưa thể tạo liên kết: cổng thanh toán chưa sẵn sàng.')).toBeVisible();
    await button(p,'Xem báo giá').click();await expect(checkout).toBeDisabled();
    state.provider=true;await refresh(p).click();
    await expect(p.getByText('Có thể tạo liên kết mới.')).toBeVisible();
    await button(p,'Xem báo giá').click();await expect(checkout).toBeEnabled();
    // Admin locks after seller fetched the quote. Only rejected request, never any payment creation.
    change(true,'Fixture relock','qa-system');await checkout.click();
    await expect(p.getByText('Đang khóa tạo liên kết mới.')).toBeVisible();
    await expect(p.getByText('Chưa thể tạo liên kết mới.',{exact:false})).toBeVisible();
    assert.equal(state.attempts,1);
  });
  console.log('PASS 4 browser scenarios; all mutations isolated, no provider requests.');
} finally {
  await browser?.close();
  frontend?.kill();
  if (server.listening) await new Promise(resolve=>server.close(resolve));
}
