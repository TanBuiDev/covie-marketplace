// Read-only Playwright measurement against an isolated loopback Next app backed by a fake SSR fixture.
// Browser API requests are intercepted. Only synthetic fixture mutations are fulfilled, never forwarded.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const {chromium, expect} = createRequire(new URL('../../../web/package.json', import.meta.url))('@playwright/test');
const origin = new URL(process.env.COVIE_NAV_FIXTURE_URL || 'http://127.0.0.1:34672').origin;
assert.ok(/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
const baseline = process.argv.includes('--baseline');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({headless:true, executablePath: existsSync(chromium.executablePath()) ? chromium.executablePath() : (process.env.CHROME_EXECUTABLE_PATH || (existsSync(chrome) ? chrome : undefined))});
try {
  const context = await browser.newContext({serviceWorkers:'block'});
  await context.addCookies([{name:'covie_qa',value:'synthetic',url:origin}]);
  const page=await context.newPage();
  const hits=[]; let deny=false, suspended=false, logoutCalls=0;
  await page.route('**/*', async route=>{
    const u=new URL(route.request().url()), p=u.pathname;
    if(u.origin!==origin) return route.abort();
    if(route.request().method()!=='GET') {
      if(route.request().method()==='POST' && p==='/api/v1/admin/users/nav-user/suspend') {
        suspended=true;
        return route.fulfill({status:204});
      }
      if(route.request().method()==='POST' && p==='/api/v1/auth/logout') {
        logoutCalls++;
        await context.clearCookies();
        return route.fulfill({status:204});
      }
      return route.abort();
    }
    if(!p.startsWith('/api/v1/admin/')) return route.continue();
    const key=p.slice('/api/v1/admin/'.length);
    hits.push(key + u.search);
    const status=u.searchParams.get('status')||'ALL';
    const row={orderId:'nav-order',orderCode:'ORD-'+status,merchantName:'Demo shop',locationAreaName:'Demo area',orderStatus:'COMPLETED',createdAt:'2026-12-20T00:00:00Z'};
    let data = {};
    if(key==='reports/operations') data={rangeDays:Number(u.searchParams.get('days')),ordersCount:1,items:[row]};
    if(key==='merchants') data={items:[],total:0};
    if(key==='location-areas' || key==='reputation/users') data=[];
    if(key==='users') data=suspended && status==='ACTIVE' ? {items:[],total:0} : {items:[{id:'nav-user',displayName:'Demo '+status,status:suspended?'SUSPENDED':'ACTIVE',createdAt:row.createdAt}],total:1};
    if(key==='analytics/overview') data={rangeDays:Number(u.searchParams.get('days')||30),dailySeries:[],orderStatusBreakdown:[]};
    const delay=key==='users'||key==='reports/operations'?100:450;
    await new Promise(r=>setTimeout(r,delay));
    if(deny && key==='reports/operations') return route.fulfill({status:403,json:{message:'Fixture forbidden'}}).catch(()=>{});
    return route.fulfill({status:200,json:data}).catch(()=>{});
  });
  const settle=async()=>page.waitForTimeout(550);
  const nav=async(path)=>page.locator('a[href="'+path+'"]:visible').first().click();
  // Warm compiler and JS chunks first; timing below is NOT live network latency.
  await page.goto(origin+'/admin/reports',{waitUntil:'domcontentloaded',timeout:120000});
  const table=page.getByTestId('reports-operations-table');
  await expect(table.getByText('ORD-ALL')).toBeVisible({timeout:120000});
  await nav('/admin/users');
  await expect(page.getByRole('button',{name:/Demo ALL/}).first()).toBeVisible({timeout:120000});
  await settle();
  const times={};
  let t=Date.now(); await nav('/admin/reports'); await expect(table.getByText('ORD-ALL')).toBeVisible(); times.reportsClickToRowMs=Date.now()-t;
  await settle(); hits.length=0;
  t=Date.now();
  await page.getByTestId('reports-filter-status').click();
  await page.getByRole('option').nth(1).click();
  await expect(table.getByText('ORD-PENDING_CONFIRMATION')).toBeVisible();
  times.reportFilterToRowMs=Date.now()-t;
  await settle(); const filterHits=[...hits]; hits.length=0;
  await page.getByRole('tab',{name:/^7 /}).click();
  await settle(); const rangeHits=[...hits]; hits.length=0;
  t=Date.now(); await nav('/admin/users');
  await expect(page.getByRole('button',{name:/Demo ALL/}).first()).toBeVisible();
  times.usersClickToRowMs=Date.now()-t; await settle(); hits.length=0;
  await page.getByRole('tab').nth(1).click();
  await expect(page.getByRole('button',{name:/Demo ACTIVE/}).first()).toBeVisible();
  await settle(); const userFilterHits=[...hits]; hits.length=0;
  if(!baseline) {
    assert.deepEqual(filterHits.map(x=>x.split('?')[0]),['reports/operations']);
    assert.deepEqual(rangeHits.map(x=>x.split('?')[0]).sort(),['analytics/overview','reports/operations']);
    assert.deepEqual(userFilterHits.map(x=>x.split('?')[0]),['users']);
    await page.getByRole('button',{name:'Thao tác người dùng'}).click();
    await page.getByRole('menuitem',{name:'Tạm khóa tài khoản'}).click();
    const dialog=page.getByRole('dialog');
    await dialog.getByRole('textbox').fill('synthetic fixture only');
    await dialog.getByRole('button',{name:'Xác nhận tạm khóa'}).click();
    await expect(page.getByText('Không có người dùng nào phù hợp.')).toBeVisible();
    assert.ok(suspended);
    await settle();
    assert.deepEqual(hits.map(x=>x.split('?')[0]).sort(),['reputation/users','users']);
    await nav('/admin/reports'); await expect(table.getByText('ORD-ALL')).toBeVisible();
    deny=true; await page.getByTestId('reports-filter-status').click(); await page.getByRole('option').nth(1).click();
    await expect(table.getByText('ORD-ALL')).toHaveCount(0);
    await expect(page.getByText('Fixture forbidden')).toBeVisible();
    await page.getByTestId('admin-sidebar-user-trigger').click();
    await page.getByRole('menuitem',{name:'Đăng xuất'}).click();
    await expect(page).toHaveURL(/\/login(?:[/?#]|$)/,{timeout:30000});
    assert.equal(logoutCalls,1);
    await expect(page.getByTestId('admin-reports-page')).toHaveCount(0);
    assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}).includes('ORD-ALL')),false);
  }
  console.log(JSON.stringify({mode:baseline?'baseline':'optimized',times,filterCalls:filterHits.length,rangeCalls:rangeHits.length,userFilterCalls:userFilterHits.length}));
} finally { await browser.close(); }
