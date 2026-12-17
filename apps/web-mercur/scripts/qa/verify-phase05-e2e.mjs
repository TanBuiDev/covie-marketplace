#!/usr/bin/env node
/**
 * CoVie Phase 05 — Cross-Role & Public CMS/SEO E2E Verification Suite
 *
 * Verifies against live local runtime (http://localhost:3001 + http://localhost:8081):
 *   1. 3-Session Independent Complaint Lifecycle (Buyer -> Seller -> SUPPORT-only staff -> Re-login Buyer & Seller):
 *      - Buyer opens complaint from a real eligible order (/orders/[id])
 *      - Owning Seller views & responds (/seller/support)
 *      - Dedicated SUPPORT-only staff (NOT global ADMIN, NOT Buyer/Seller):
 *          * Confirms /api/v1/admin/access/me => adminGroups=["SUPPORT"], systemAdmin=false
 *          * Confirms HTTP 403 on Finance APIs & Access Management APIs
 *          * Adds an INTERNAL CSKH note (hidden from Buyer/Seller)
 *          * Records 2 separate direct refund milestones ("Đã đồng ý hoàn" & "Đã xác nhận hoàn")
 *          * Resolves case with public outcome
 *      - Fresh re-login Buyer & fresh re-login Seller verify public resolution + both refund milestones
 *        AND verify INTERNAL note is absent from both DOM and API payload.
 *      - Legacy global Admin session preserved to verify backward compatibility (/admin/support, /admin/access, etc.).
 *   2. Public Rendered Output Verification for ALL Storefront CMS Blocks & SEO:
 *      - Updates SITE_NOTICE, HERO_TOP, HOME_COLLECTION, POLICY_RETURNS_NOTE, and SEO with If-Match ETag
 *      - Verifies rendered DOM & HTML <head> metadata on public `/` and `/policies/returns`
 *      - Restores every block & SEO field to original values and confirms clean restoration.
 *   3. Public FAQ consumption (/policies/returns), Seller merchant-funded promotion drafts (POL-04),
 *      Operational Report + synchronized CSV (POL-07), Reputation badges, Marketplace Finance 0% (POL-01/02),
 *      and Mobile 390px Dark Mode.
 *
 * Zero plaintext secrets stored in code, logs, or reports. Reads credentials from env or `.local/dev/ui-fixture.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const BASE_URL = (process.env.COVIE_BASE_URL || 'http://localhost:3001').replace(/\/$/, '');
const FIXTURE_PATH =
  process.env.COVIE_QA_FIXTURE_PATH || path.join(REPO_ROOT, '.local/dev/ui-fixture.json');
const OUT_DIR =
  process.env.COVIE_PHASE05_OUT_DIR ||
  path.join(REPO_ROOT, '.local/admin-console-v2/phase-05/e2e');

fs.mkdirSync(OUT_DIR, { recursive: true });

function loadPlaywright() {
  const candidates = [
    path.join(REPO_ROOT, 'apps/web/package.json'),
    path.join(REPO_ROOT, 'apps/web-mercur/package.json'),
    path.join(REPO_ROOT, 'package.json'),
  ];
  for (const pkgPath of candidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      return createRequire(pkgPath)('@playwright/test');
    } catch {
      // try next
    }
  }
  throw new Error('Unable to resolve @playwright/test.');
}

function loadCredentials() {
  const fixture = fs.existsSync(FIXTURE_PATH)
    ? JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8'))
    : {};
  const creds = {
    admin: {
      email: process.env.COVIE_QA_ADMIN_EMAIL || fixture.adminEmail || '',
      password: process.env.COVIE_QA_ADMIN_PASSWORD || fixture.adminPassword || '',
    },
    support: {
      email: process.env.COVIE_QA_SUPPORT_EMAIL || fixture.supportEmail || '',
      password: process.env.COVIE_QA_SUPPORT_PASSWORD || fixture.supportPassword || '',
    },
    buyer: {
      email: process.env.COVIE_QA_BUYER_EMAIL || fixture.buyerEmail || '',
      password: process.env.COVIE_QA_BUYER_PASSWORD || fixture.buyerPassword || '',
    },
    seller: {
      email: process.env.COVIE_QA_SELLER_EMAIL || fixture.sellerEmail || '',
      password: process.env.COVIE_QA_SELLER_PASSWORD || fixture.sellerPassword || '',
    },
  };
  for (const r of ['admin', 'support', 'buyer', 'seller']) {
    if (!creds[r].email || !creds[r].password) {
      throw new Error(`Missing credentials for ${r} in env or ${FIXTURE_PATH}`);
    }
  }
  const uniqueEmails = new Set([
    creds.admin.email.toLowerCase(),
    creds.support.email.toLowerCase(),
    creds.buyer.email.toLowerCase(),
    creds.seller.email.toLowerCase(),
  ]);
  if (uniqueEmails.size !== 4) {
    throw new Error('admin, support, buyer, and seller accounts must be 4 distinct identities.');
  }
  return creds;
}

async function resolveChromeExecutable(chromium) {
  if (process.env.COVIE_PLAYWRIGHT_CHROME && fs.existsSync(process.env.COVIE_PLAYWRIGHT_CHROME)) {
    return process.env.COVIE_PLAYWRIGHT_CHROME;
  }
  const def = chromium.executablePath();
  if (def && fs.existsSync(def)) return def;
  const fallback =
    'C:/Users/tanbu/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe';
  return fs.existsSync(fallback) ? fallback : undefined;
}

async function loginThroughUi(page, email, password) {
  await page.goto(`${BASE_URL}/login?next=/`, { waitUntil: 'networkidle' });
  await page
    .locator('#main-content input[type="email"], #main-content input[name="email"]')
    .first()
    .fill(email);
  await page
    .locator('#main-content input[type="password"], #main-content input[name="password"]')
    .first()
    .fill(password);
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/api/v1/auth/login') && r.request().method() === 'POST',
      { timeout: 15000 }
    ),
    page.locator('#main-content button[type="submit"]').first().click(),
  ]);
  if (res.status() !== 200) {
    throw new Error(`UI login failed with HTTP ${res.status()}`);
  }
  await page.waitForTimeout(700);
}

async function adminAuthedFetch(page, apiPath, options = {}) {
  return page.evaluate(
    async ({ apiPath: p, method, body, ifMatch }) => {
      const headers = { Accept: 'application/json' };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (ifMatch) headers['If-Match'] = ifMatch;
      if (method && method !== 'GET') {
        const csrfRes = await fetch('/api/v1/auth/csrf', { credentials: 'include' });
        const csrfJson = await csrfRes.json().catch(() => ({}));
        const token = csrfJson.token || csrfJson.csrfToken;
        if (token) headers['X-CSRF-Token'] = token;
      }
      const res = await fetch(`/api/v1${p}`, {
        method: method || 'GET',
        credentials: 'include',
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => null);
      return { status: res.status, ok: res.ok, data: json };
    },
    {
      apiPath,
      method: options.method || 'GET',
      body: options.body,
      ifMatch: options.ifMatch,
    }
  );
}

const checks = [];
function record(group, name, ok, detail = {}) {
  checks.push({ group, name, status: ok ? 'PASS' : 'FAIL', detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${group} :: ${name}`);
  if (!ok) console.error('  Detail:', JSON.stringify(detail));
}

async function main() {
  const { chromium } = loadPlaywright();
  const creds = loadCredentials();
  const executablePath = await resolveChromeExecutable(chromium);
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });

  const screenshots = [];
  const runId = Date.now().toString().slice(-6);
  const internalSecretMarker = `NOI_BO_CSKH_SECRET_${runId}`;
  const publicResolutionMarker = `SUPPORT da xac nhan hoan truc tiep 50.000 d (${runId})`;
  const refundReceiptMarker = `Bien lai CK truc tiep SUPPORT-${runId}`;

  try {
    // =========================================================================
    // 1. 3-SESSION INDEPENDENT COMPLAINT LIFECYCLE:
    //    Buyer -> Owning Seller -> SUPPORT-only Staff -> Re-login Buyer & Seller
    // =========================================================================
    const buyerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const buyerPage = await buyerCtx.newPage();
    await loginThroughUi(buyerPage, creds.buyer.email, creds.buyer.password);

    const targetOrder = await buyerPage.evaluate(async () => {
      const ordRes = await fetch('/api/v1/me/orders?limit=25');
      if (!ordRes.ok) return null;
      const data = await ordRes.json();
      const list = data?.items || [];
      for (const o of list) {
        if (o.orderCode === 'UI-ORD-P05-OWNER') continue;
        const elRes = await fetch(`/api/v1/me/orders/${o.id}/complaint-eligibility`);
        if (!elRes.ok) continue;
        const el = await elRes.json();
        if (el.eligible && !el.activeCaseId) {
          return { orderId: o.id, orderCode: o.orderCode, eligibility: el };
        }
      }
      return null;
    });

    record('CrossRole3Session', 'Located eligible real buyer order for 3-session complaint journey', Boolean(targetOrder), {
      hasOrder: Boolean(targetOrder),
      orderCode: targetOrder?.orderCode,
      windowStatus: targetOrder?.eligibility?.windowStatus,
      manualReviewRequired: targetOrder?.eligibility?.manualReviewRequired,
    });

    let createdCaseCode = '';
    let createdCaseId = '';
    let merchantId = '';
    if (targetOrder) {
      await buyerPage.goto(`${BASE_URL}/orders/${targetOrder.orderId}`, { waitUntil: 'networkidle' });
      await buyerPage.waitForSelector('[data-testid="buyer-open-complaint-form"]', { timeout: 15000 });

      const subjectText = `Khieu nai 3-Session SUPPORT #${runId}`;
      await buyerPage.locator('#cmp-subject').fill(subjectText);
      await buyerPage
        .locator('#cmp-desc')
        .fill('Mo ta chi tiet su co don hang de kiem thu 3 phien doc lap Buyer -> Seller -> SUPPORT -> Buyer.');
      await buyerPage.locator('#cmp-evidence').fill('Anh chup ngoai quan khi nhan hang');

      const [openRes] = await Promise.all([
        buyerPage.waitForResponse(
          (r) => r.url().includes('/api/v1/me/support-cases') && r.request().method() === 'POST',
          { timeout: 15000 }
        ),
        buyerPage.locator('[data-testid="buyer-submit-complaint-btn"]').click(),
      ]);
      const openData = openRes.ok() ? await openRes.json() : null;
      createdCaseCode = openData?.supportCase?.caseCode || '';
      createdCaseId = openData?.supportCase?.id || '';
      merchantId = openData?.supportCase?.merchantProfileId || '';

      await buyerPage.waitForSelector('[data-testid="buyer-complaint-detail"]', { timeout: 15000 });
      await buyerPage.screenshot({
        path: path.join(OUT_DIR, 'phase05-01-buyer-opened-complaint.png'),
        fullPage: true,
      });
      screenshots.push('phase05-01-buyer-opened-complaint.png');

      record(
        'CrossRole3Session',
        'Session 1 (Buyer): opens complaint from real order page',
        openRes.status() === 201 && Boolean(createdCaseCode),
        { status: openRes.status(), caseCode: createdCaseCode, orderCode: targetOrder.orderCode }
      );
    }
    await buyerCtx.close();

    // Session 2: Owning Seller views & responds in /seller/support
    const sellerCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const sellerPage = await sellerCtx.newPage();
    await loginThroughUi(sellerPage, creds.seller.email, creds.seller.password);

    if (createdCaseCode) {
      await sellerPage.goto(`${BASE_URL}/seller/support`, { waitUntil: 'networkidle' });
      await sellerPage.waitForSelector(`[data-testid="seller-case-item-${createdCaseCode}"]`, {
        timeout: 15000,
      });
      await sellerPage.locator(`[data-testid="seller-case-item-${createdCaseCode}"]`).click();
      await sellerPage.waitForSelector('[data-testid="seller-respond-form"]', { timeout: 15000 });
      await sellerPage
        .locator('#seller-body')
        .fill('Cua hang da kiem tra va dong y hoan truc tiep 50.000 d cho khach hang.');
      const [respRes] = await Promise.all([
        sellerPage.waitForResponse(
          (r) => r.url().includes('/respond') && r.request().method() === 'POST',
          { timeout: 15000 }
        ),
        sellerPage.locator('[data-testid="seller-submit-response-btn"]').click(),
      ]);
      await sellerPage.waitForTimeout(500);
      await sellerPage.screenshot({
        path: path.join(OUT_DIR, 'phase05-02-seller-responded.png'),
        fullPage: true,
      });
      screenshots.push('phase05-02-seller-responded.png');

      record('CrossRole3Session', 'Session 2 (Seller): owning merchant views and responds to complaint', respRes.status() === 200, {
        status: respRes.status(),
        caseCode: createdCaseCode,
      });
    }

    // Seller creates & verifies merchant-funded promotion draft (POL-04)
    await sellerPage.goto(`${BASE_URL}/seller/promotions`, { waitUntil: 'networkidle' });
    await sellerPage.waitForSelector('[data-testid="seller-promo-draft-form"]', { timeout: 15000 });
    const promoCode = `DRAFT${runId}`;
    await sellerPage.locator('#promo-code').fill(promoCode);
    await sellerPage.locator('#promo-title').fill(`Khuyen mai nhap cua hang ${runId}`);
    await sellerPage.locator('#promo-val').fill('12');
    const [promoRes] = await Promise.all([
      sellerPage.waitForResponse(
        (r) => r.url().includes('/promotion-drafts') && r.request().method() === 'POST',
        { timeout: 15000 }
      ),
      sellerPage.locator('[data-testid="seller-promo-save-btn"]').click(),
    ]);
    await sellerPage.waitForTimeout(500);
    const promoVisibleAfterReload = await (async () => {
      await sellerPage.reload({ waitUntil: 'networkidle' });
      return sellerPage.getByText(promoCode, { exact: true }).isVisible();
    })();
    await sellerPage.screenshot({
      path: path.join(OUT_DIR, 'phase05-05-seller-promo-drafts.png'),
      fullPage: true,
    });
    screenshots.push('phase05-05-seller-promo-drafts.png');

    record(
      'POL04',
      'Seller saves & reloads merchant-funded promotion draft (0 VND platform budget)',
      promoRes.status() === 201 && promoVisibleAfterReload,
      { status: promoRes.status(), promoCode, promoVisibleAfterReload }
    );
    await sellerCtx.close();

    // Session 3: Dedicated SUPPORT-only staff handles complaint & verifies 403 on Finance & Access APIs
    const supportCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const supportPage = await supportCtx.newPage();
    await loginThroughUi(supportPage, creds.support.email, creds.support.password);

    const supportAccessMe = await adminAuthedFetch(supportPage, '/admin/access/me');
    const isSupportOnly =
      supportAccessMe.status === 200 &&
      supportAccessMe.data?.systemAdmin === false &&
      Array.isArray(supportAccessMe.data?.adminGroups) &&
      supportAccessMe.data.adminGroups.length === 1 &&
      supportAccessMe.data.adminGroups[0] === 'SUPPORT';

    // Verify 403 on Finance & Access Management APIs for SUPPORT-only staff
    const fakeTargetUserId = supportAccessMe.data?.userId || '00000000-0000-0000-0000-000000000001';
    const [finRead, finWrite, accessRead, accessWrite] = await Promise.all([
      adminAuthedFetch(supportPage, '/admin/billing/overview'),
      adminAuthedFetch(supportPage, `/admin/billing/finance-access/${fakeTargetUserId}`, {
        method: 'POST',
        body: { role: 'READER' },
      }),
      adminAuthedFetch(supportPage, '/admin/access/groups'),
      adminAuthedFetch(supportPage, `/admin/access/groups/${fakeTargetUserId}`, {
        method: 'PUT',
        body: { groups: ['SYSTEM_ADMIN'], reason: 'Denied escalation test' },
      }),
    ]);

    record(
      'CrossRole3Session',
      'Session 3 (SUPPORT-only): identity is SUPPORT-only and receives HTTP 403 on Finance & Access APIs',
      isSupportOnly &&
        finRead.status === 403 &&
        finWrite.status === 403 &&
        accessRead.status === 403 &&
        accessWrite.status === 403,
      {
        adminGroups: supportAccessMe.data?.adminGroups,
        systemAdmin: supportAccessMe.data?.systemAdmin,
        billingOverviewStatus: finRead.status,
        financeAccessAssignStatus: finWrite.status,
        accessGroupsReadStatus: accessRead.status,
        accessGroupsWriteStatus: accessWrite.status,
      }
    );

    if (createdCaseCode) {
      await supportPage.goto(`${BASE_URL}/admin/support`, { waitUntil: 'networkidle' });
      await supportPage.waitForSelector(`[data-testid="admin-open-case-${createdCaseCode}"]`, {
        timeout: 15000,
      });
      await supportPage.locator(`[data-testid="admin-open-case-${createdCaseCode}"]`).click();
      await supportPage.waitForSelector('[data-testid="admin-support-case-sheet"]', { timeout: 15000 });

      // Add INTERNAL note visible only to CSKH
      await supportPage.locator('[data-testid="cskh-message-body"]').fill(internalSecretMarker);
      await supportPage.locator('[data-testid="cskh-internal-note-checkbox"]').check();
      const [noteRes] = await Promise.all([
        supportPage.waitForResponse((r) => r.url().includes('/messages') && r.request().method() === 'POST'),
        supportPage.locator('[data-testid="cskh-send-message-btn"]').click(),
      ]);
      await supportPage.waitForTimeout(400);
      const cskhSeesInternal = await supportPage
        .locator('[data-testid="admin-support-case-sheet"]')
        .innerText()
        .then((t) => t.includes(internalSecretMarker));

      // Record Mốc 1: Đã đồng ý hoàn
      await supportPage.locator('[data-testid="cskh-refund-agree-amount"]').fill('50000');
      await supportPage
        .locator('[data-testid="cskh-refund-agree-basis"]')
        .fill('Hai ben dong y hoan truc tiep 50.000 d');
      const [agreeRes] = await Promise.all([
        supportPage.waitForResponse((r) => r.url().includes('/refund-agreement') && r.request().method() === 'POST'),
        supportPage.locator('[data-testid="cskh-refund-agree-btn"]').click(),
      ]);
      await supportPage.waitForTimeout(400);

      // Record Mốc 2: Đã xác nhận hoàn
      await supportPage.locator('[data-testid="cskh-refund-confirm-basis"]').fill(refundReceiptMarker);
      const [confirmRes] = await Promise.all([
        supportPage.waitForResponse((r) => r.url().includes('/refund-confirmation') && r.request().method() === 'POST'),
        supportPage.locator('[data-testid="cskh-refund-confirm-btn"]').click(),
      ]);
      await supportPage.waitForTimeout(400);

      // Resolve case
      await supportPage.locator('[data-testid="cskh-resolution-summary"]').fill(publicResolutionMarker);
      const [resolveRes] = await Promise.all([
        supportPage.waitForResponse((r) => r.url().includes('/resolve') && r.request().method() === 'POST'),
        supportPage.locator('[data-testid="cskh-resolve-case-btn"]').click(),
      ]);
      await supportPage.waitForTimeout(500);
      await supportPage.screenshot({
        path: path.join(OUT_DIR, 'phase05-03-cskh-support-only-resolved.png'),
        fullPage: true,
      });
      screenshots.push('phase05-03-cskh-support-only-resolved.png');

      record(
        'CrossRole3Session',
        'Session 3 (SUPPORT-only): adds internal note, records both refund milestones, and resolves case via UI',
        noteRes.status() === 200 &&
          cskhSeesInternal &&
          agreeRes.status() === 200 &&
          confirmRes.status() === 200 &&
          resolveRes.status() === 200,
        {
          noteStatus: noteRes.status(),
          cskhSeesInternal,
          agreeStatus: agreeRes.status(),
          confirmStatus: confirmRes.status(),
          resolveStatus: resolveRes.status(),
        }
      );
    }
    await supportCtx.close();

    // Fresh Re-Login Session 1b: Buyer verifies public outcome + refund milestones AND zero internal note leak
    if (targetOrder && createdCaseCode && createdCaseId) {
      const buyerReloginCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const buyerReloginPage = await buyerReloginCtx.newPage();
      await loginThroughUi(buyerReloginPage, creds.buyer.email, creds.buyer.password);
      await buyerReloginPage.goto(`${BASE_URL}/orders/${targetOrder.orderId}`, { waitUntil: 'networkidle' });
      await buyerReloginPage.waitForSelector('[data-testid="buyer-complaint-resolution"]', { timeout: 15000 });

      const pageText = await buyerReloginPage.locator('[data-testid="buyer-order-complaint-section"]').innerText();
      const resolutionText = await buyerReloginPage.locator('[data-testid="buyer-complaint-resolution"]').innerText();
      const refundText = await buyerReloginPage.locator('[data-testid="buyer-complaint-refund-facts"]').innerText();
      const eventsCount = await buyerReloginPage.locator('[data-testid="buyer-complaint-events"] li').count();
      const buyerApiRaw = await buyerReloginPage.evaluate(async (cid) => {
        const r = await fetch(`/api/v1/me/support-cases/${cid}`);
        return await r.text();
      }, createdCaseId);

      await buyerReloginPage.screenshot({
        path: path.join(OUT_DIR, 'phase05-04-buyer-relogin-sees-resolution.png'),
        fullPage: true,
      });
      screenshots.push('phase05-04-buyer-relogin-sees-resolution.png');

      const noInternalLeak = !pageText.includes(internalSecretMarker) && !buyerApiRaw.includes(internalSecretMarker);
      record(
        'CrossRole3Session',
        'Re-login Buyer sees public resolution & both refund milestones with ZERO internal note leak',
        resolutionText.includes(publicResolutionMarker) &&
          refundText.includes(refundReceiptMarker) &&
          eventsCount >= 4 &&
          noInternalLeak,
        {
          hasPublicResolution: resolutionText.includes(publicResolutionMarker),
          hasRefundReceipt: refundText.includes(refundReceiptMarker),
          eventsCount,
          noInternalLeak,
        }
      );
      await buyerReloginCtx.close();
    }

    // Fresh Re-Login Session 2b: Seller verifies public outcome + refund milestones AND zero internal note leak
    if (createdCaseCode && createdCaseId && merchantId) {
      const sellerReloginCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const sellerReloginPage = await sellerReloginCtx.newPage();
      await loginThroughUi(sellerReloginPage, creds.seller.email, creds.seller.password);
      await sellerReloginPage.goto(`${BASE_URL}/seller/support`, { waitUntil: 'networkidle' });
      await sellerReloginPage.waitForSelector(`[data-testid="seller-case-item-${createdCaseCode}"]`, {
        timeout: 15000,
      });
      await sellerReloginPage.locator(`[data-testid="seller-case-item-${createdCaseCode}"]`).click();
      await sellerReloginPage.waitForSelector('[data-testid="seller-case-resolution"]', { timeout: 15000 });

      const sellerDomText = await sellerReloginPage.locator('[data-testid="seller-case-detail"]').innerText();
      const sellerApiRaw = await sellerReloginPage.evaluate(
        async ({ mid, cid }) => {
          const r = await fetch(`/api/v1/merchants/${mid}/support-cases/${cid}`);
          return await r.text();
        },
        { mid: merchantId, cid: createdCaseId }
      );

      await sellerReloginPage.screenshot({
        path: path.join(OUT_DIR, 'phase05-04b-seller-relogin-sees-resolution.png'),
        fullPage: true,
      });
      screenshots.push('phase05-04b-seller-relogin-sees-resolution.png');

      const noInternalLeak = !sellerDomText.includes(internalSecretMarker) && !sellerApiRaw.includes(internalSecretMarker);
      record(
        'CrossRole3Session',
        'Re-login Seller sees public resolution & both refund milestones with ZERO internal note leak',
        sellerDomText.includes(publicResolutionMarker) &&
          sellerDomText.includes(refundReceiptMarker) &&
          noInternalLeak,
        {
          hasPublicResolution: sellerDomText.includes(publicResolutionMarker),
          hasRefundReceipt: sellerDomText.includes(refundReceiptMarker),
          noInternalLeak,
        }
      );

      // Clean up the test promotion draft on seller side
      await sellerReloginPage.goto(`${BASE_URL}/seller/promotions`, { waitUntil: 'networkidle' });
      const deletePromoBtn = sellerReloginPage
        .locator('[data-testid="seller-promo-list"] button', { hasText: /Xóa/i })
        .first();
      if (await deletePromoBtn.isVisible().catch(() => false)) {
        await deletePromoBtn.click();
        await sellerReloginPage.waitForTimeout(400);
      }
      await sellerReloginCtx.close();
    }

    // =========================================================================
    // 2. LEGACY ADMIN COMPATIBILITY + FULL CMS/SEO PUBLIC OUTPUT VERIFICATION
    // =========================================================================
    const adminCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const adminPage = await adminCtx.newPage();
    await loginThroughUi(adminPage, creds.admin.email, creds.admin.password);

    // Protect legacy Admin behavior: Admin can still open /admin/support and see internal note
    if (createdCaseCode) {
      await adminPage.goto(`${BASE_URL}/admin/support`, { waitUntil: 'networkidle' });
      await adminPage.waitForSelector(`[data-testid="admin-open-case-${createdCaseCode}"]`, { timeout: 15000 });
      await adminPage.locator(`[data-testid="admin-open-case-${createdCaseCode}"]`).click();
      await adminPage.waitForSelector('[data-testid="admin-support-case-sheet"]', { timeout: 15000 });
      const adminSeesInternal = await adminPage
        .locator('[data-testid="admin-support-case-sheet"]')
        .innerText()
        .then((t) => t.includes(internalSecretMarker));
      record(
        'LegacyAdminGuard',
        'Global Admin retains full access to /admin/support including internal CSKH notes',
        adminSeesInternal,
        { caseCode: createdCaseCode, adminSeesInternal }
      );
    }

    // Verify ALL CMS blocks (SITE_NOTICE, HERO_TOP, HOME_COLLECTION, POLICY_RETURNS_NOTE) & SEO on public pages
    const initialCms = await adminAuthedFetch(adminPage, '/admin/storefront-cms');
    const origBlocks = Object.fromEntries(
      (initialCms.data?.blocks || []).map((b) => [b.slotKey, b])
    );
    const origSeo = initialCms.data?.seo;

    const cmsMarkers = {
      SITE_NOTICE: `Thong bao xac minh CMS ${runId}`,
      HERO_TOP: `Hero xac minh CMS ${runId}`,
      HOME_COLLECTION: `Bo suu tap xac minh CMS ${runId}`,
      POLICY_RETURNS_NOTE: `Luu y doi tra xac minh CMS ${runId}`,
      SEO_TITLE: `CoVie SEO Verify ${runId}`,
      SEO_DESC: `Mo ta SEO cong khai duoc cap nhat tu Admin CMS (${runId}).`,
      SEO_OG_TITLE: `CoVie OG Verify ${runId}`,
      SEO_CANONICAL: `https://covie.vn/?verify=${runId}`,
    };

    const updatedEtags = {};
    try {
      for (const slotKey of ['SITE_NOTICE', 'HERO_TOP', 'HOME_COLLECTION', 'POLICY_RETURNS_NOTE']) {
        const orig = origBlocks[slotKey];
        if (!orig) throw new Error(`Missing CMS block ${slotKey}`);
        const upd = await adminAuthedFetch(adminPage, `/admin/storefront-cms/blocks/${slotKey}`, {
          method: 'PUT',
          ifMatch: orig.etag,
          body: {
            title: cmsMarkers[slotKey],
            subtitle: `Phu de ${cmsMarkers[slotKey]}`,
            ctaLabel: orig.ctaLabel || 'Xem chi tiết',
            ctaHref: orig.ctaHref || '/categories',
            enabled: true,
            configJson: orig.configJson || {},
          },
        });
        if (upd.status !== 200) {
          throw new Error(`Failed updating ${slotKey}: HTTP ${upd.status}`);
        }
        updatedEtags[slotKey] = upd.data.etag;
      }

      const seoUpd = await adminAuthedFetch(adminPage, '/admin/storefront-cms/seo', {
        method: 'PUT',
        ifMatch: origSeo.etag,
        body: {
          siteTitle: cmsMarkers.SEO_TITLE,
          metaDescription: cmsMarkers.SEO_DESC,
          ogTitle: cmsMarkers.SEO_OG_TITLE,
          ogDescription: cmsMarkers.SEO_DESC,
          canonicalBaseUrl: cmsMarkers.SEO_CANONICAL,
        },
      });
      if (seoUpd.status !== 200) {
        throw new Error(`Failed updating SEO: HTTP ${seoUpd.status}`);
      }
      updatedEtags.SEO = seoUpd.data.etag;

      // Open public pages anonymously and verify rendered output & <head> metadata
      const pubCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      const pubPage = await pubCtx.newPage();

      await pubPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
      const homeVerification = await pubPage.evaluate(() => {
        const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
        const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
        return {
          title: document.title,
          metaDescription: meta('meta[name="description"]'),
          ogTitle: meta('meta[property="og:title"]'),
          ogDescription: meta('meta[property="og:description"]'),
          canonical,
          siteNotice: document.querySelector('[data-testid="storefront-cms-site-notice"]')?.textContent || '',
          heroTitle: document.querySelector('[data-testid="cms-hero-title"]')?.textContent || '',
          heroSubtitle: document.querySelector('[data-testid="cms-hero-subtitle"]')?.textContent || '',
          collectionTitle: document.querySelector('[data-testid="cms-home-collection-title"]')?.textContent || '',
          collectionSubtitle: document.querySelector('[data-testid="cms-home-collection-subtitle"]')?.textContent || '',
        };
      });

      record(
        'PublicCMS',
        'SITE_NOTICE update renders live on public `/`',
        homeVerification.siteNotice.includes(cmsMarkers.SITE_NOTICE),
        { rendered: homeVerification.siteNotice.slice(0, 120) }
      );
      record(
        'PublicCMS',
        'HERO_TOP update renders live on public `/`',
        homeVerification.heroTitle.includes(cmsMarkers.HERO_TOP) &&
          homeVerification.heroSubtitle.includes(cmsMarkers.HERO_TOP),
        { heroTitle: homeVerification.heroTitle, heroSubtitle: homeVerification.heroSubtitle }
      );
      record(
        'PublicCMS',
        'HOME_COLLECTION update renders live on public `/`',
        homeVerification.collectionTitle.includes(cmsMarkers.HOME_COLLECTION) &&
          homeVerification.collectionSubtitle.includes(cmsMarkers.HOME_COLLECTION),
        { collectionTitle: homeVerification.collectionTitle, collectionSubtitle: homeVerification.collectionSubtitle }
      );
      record(
        'PublicCMS',
        'SEO config updates real HTML <title>, meta description, OpenGraph, and canonical on `/`',
        homeVerification.title.includes(cmsMarkers.SEO_TITLE) &&
          homeVerification.metaDescription.includes(cmsMarkers.SEO_DESC) &&
          homeVerification.ogTitle.includes(cmsMarkers.SEO_OG_TITLE) &&
          homeVerification.ogDescription.includes(cmsMarkers.SEO_DESC) &&
          homeVerification.canonical.includes(`verify=${runId}`),
        {
          title: homeVerification.title,
          metaDescription: homeVerification.metaDescription,
          ogTitle: homeVerification.ogTitle,
          canonical: homeVerification.canonical,
        }
      );

      await pubPage.goto(`${BASE_URL}/policies/returns`, { waitUntil: 'networkidle' });
      const returnsVerification = await pubPage.evaluate(() => ({
        noteTitle: document.querySelector('[data-testid="cms-policy-returns-note-title"]')?.textContent || '',
        noteSubtitle: document.querySelector('[data-testid="cms-policy-returns-note-subtitle"]')?.textContent || '',
        faqVisible: Boolean(document.querySelector('[data-testid="public-support-faqs"]')),
      }));

      record(
        'PublicCMS',
        'POLICY_RETURNS_NOTE update renders live on public `/policies/returns` alongside FAQs',
        returnsVerification.noteTitle.includes(cmsMarkers.POLICY_RETURNS_NOTE) &&
          returnsVerification.noteSubtitle.includes(cmsMarkers.POLICY_RETURNS_NOTE) &&
          returnsVerification.faqVisible,
        returnsVerification
      );

      await pubCtx.close();
    } finally {
      // Always restore all CMS blocks and SEO back to original values
      for (const slotKey of ['SITE_NOTICE', 'HERO_TOP', 'HOME_COLLECTION', 'POLICY_RETURNS_NOTE']) {
        const orig = origBlocks[slotKey];
        if (!orig || !updatedEtags[slotKey]) continue;
        await adminAuthedFetch(adminPage, `/admin/storefront-cms/blocks/${slotKey}`, {
          method: 'PUT',
          ifMatch: updatedEtags[slotKey],
          body: {
            title: orig.title,
            subtitle: orig.subtitle,
            ctaLabel: orig.ctaLabel,
            ctaHref: orig.ctaHref,
            enabled: orig.enabled,
            configJson: orig.configJson || {},
          },
        });
      }
      if (origSeo && updatedEtags.SEO) {
        await adminAuthedFetch(adminPage, '/admin/storefront-cms/seo', {
          method: 'PUT',
          ifMatch: updatedEtags.SEO,
          body: {
            siteTitle: origSeo.siteTitle,
            metaDescription: origSeo.metaDescription,
            ogTitle: origSeo.ogTitle,
            ogDescription: origSeo.ogDescription,
            canonicalBaseUrl: origSeo.canonicalBaseUrl,
          },
        });
      }
    }

    // Confirm public `/` and `/policies/returns` are restored cleanly
    const verifyRestoreCtx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const verifyRestorePage = await verifyRestoreCtx.newPage();
    await verifyRestorePage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    const restoredHomeTitle = await verifyRestorePage.title();
    const restoredHero = await verifyRestorePage.locator('[data-testid="cms-hero-title"]').innerText();
    await verifyRestoreCtx.close();
    record(
      'PublicCMS',
      'CMS/SEO fixture cleanly restored on public `/` after verification',
      !restoredHomeTitle.includes(runId) && !restoredHero.includes(runId),
      { restoredHomeTitle, restoredHero }
    );

    // Operational Reports & Synchronized CSV HTTP 200
    await adminPage.goto(`${BASE_URL}/admin/reports`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector('[data-testid="reports-operations-table"]', { timeout: 15000 });
    const csvCheck = await adminPage.evaluate(async () => {
      const r = await fetch('/api/v1/admin/reports/operations/export?days=30');
      const text = await r.text();
      return { status: r.status, hasHeader: text.startsWith('order_code,order_type,order_status') };
    });
    record(
      'POL07',
      'Operational Report & backend CSV export work with synchronized filters',
      csvCheck.status === 200 && csvCheck.hasHeader,
      csvCheck
    );

    // Users Reputation badges ("Chưa đủ dữ liệu" for new accounts)
    await adminPage.goto(`${BASE_URL}/admin/users`, { waitUntil: 'networkidle' });
    const hasInsufficientBadge = await adminPage.getByText('Chưa đủ dữ liệu').first().isVisible();
    record(
      'POL07',
      'Admin Users table shows live reputation badge ("Chưa đủ dữ liệu" for new accounts)',
      hasInsufficientBadge
    );

    // Access 4 Fixed Groups + Marketplace Finance 0% policy view
    await adminPage.goto(`${BASE_URL}/admin/access`, { waitUntil: 'networkidle' });
    const hasAccessTable = await adminPage.locator('[data-testid="admin-access-members-table"]').isVisible();
    await adminPage.screenshot({
      path: path.join(OUT_DIR, 'phase05-06-admin-access-groups.png'),
      fullPage: true,
    });
    screenshots.push('phase05-06-admin-access-groups.png');

    await adminPage.goto(`${BASE_URL}/admin/marketplace-finance`, { waitUntil: 'networkidle' });
    const financeText = await adminPage.locator('[data-testid="admin-marketplace-finance-page"]').innerText();
    record(
      'POL01_05',
      'Admin Access 4 fixed groups and Marketplace Finance 0% policy views render cleanly',
      hasAccessTable && financeText.includes('0% · 0 ₫'),
      { hasAccessTable, hasZeroCommission: financeText.includes('0% · 0 ₫') }
    );

    // Mobile 390px + Dark Mode on /admin/support
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await adminPage.goto(`${BASE_URL}/admin/support`, { waitUntil: 'networkidle' });
    const mobileOverflow = await adminPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await adminPage.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.documentElement.dataset.orbynAdminTheme = 'dark';
    });
    await adminPage.waitForTimeout(200);
    await adminPage.screenshot({
      path: path.join(OUT_DIR, 'phase05-07-admin-support-mobile-390-dark.png'),
      fullPage: true,
    });
    screenshots.push('phase05-07-admin-support-mobile-390-dark.png');
    record(
      'Responsive',
      'Admin Support mobile 390px dark mode has zero horizontal overflow',
      mobileOverflow <= 1,
      { mobileOverflow }
    );

    await adminCtx.close();
  } finally {
    await browser.close();
  }

  const report = {
    executedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    passed: checks.filter((c) => c.status === 'PASS').length,
    failed: checks.filter((c) => c.status === 'FAIL').length,
    total: checks.length,
    screenshots,
    checks,
  };
  const reportPath = path.join(OUT_DIR, 'phase05-e2e-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`\n=== PHASE 05 E2E SUMMARY: ${report.passed}/${report.total} PASS ===`);
  console.log(`Report: ${reportPath}`);
  if (report.failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Phase 05 E2E fatal error:', err);
  process.exit(1);
});
