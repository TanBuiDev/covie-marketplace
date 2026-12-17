#!/usr/bin/env node
/**
 * CoVie Admin Console V2 — Programmatic 110-ID Inventory, Route Count & Secret Leak Auditor
 *
 * Usage:
 *   node apps/web-mercur/scripts/qa/audit-admin-inventory.mjs
 *
 * Verifies:
 *   1. Exact 110 functional IDs (A01..N09) in docs/admin-console-v2/INVENTORY_110.md (0 duplicates, 0 missing).
 *   2. Deterministic Impl Status and separate Policy Gate labels on every row.
 *   3. Exact arithmetic match between row-level counts and the Summary Counts tables.
 *   4. Exact 24 admin page.tsx route inventory reconciliation against docs/admin-console-v2/PROGRESS.md.
 *   5. Zero leaked plaintext passwords, JWT tokens, or raw cookies in QA scripts and admin docs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const INVENTORY_PATH = path.join(REPO_ROOT, 'docs/admin-console-v2/INVENTORY_110.md');
const PROGRESS_PATH = path.join(REPO_ROOT, 'docs/admin-console-v2/PROGRESS.md');
const BACKLOG_PATH = path.join(REPO_ROOT, 'docs/admin-console-v2/PHASE05_BACKEND_BACKLOG.md');
const ADMIN_APP_DIR = path.join(REPO_ROOT, 'apps/web-mercur/src/app/admin');

const EXPECTED_GROUPS = [
  ['A', 7],
  ['B', 9],
  ['C', 10],
  ['D', 9],
  ['E', 8],
  ['F', 6],
  ['G', 10],
  ['H', 7],
  ['I', 8],
  ['J', 7],
  ['K', 7],
  ['L', 7],
  ['M', 6],
  ['N', 9],
];

const EXPECTED_IDS = EXPECTED_GROUPS.flatMap(([letter, count]) =>
  Array.from({ length: count }, (_, idx) => `${letter}${String(idx + 1).padStart(2, '0')}`)
);

const VALID_IMPL_STATUSES = new Set([
  'REAL_READ_VERIFIED',
  'REAL_WRITE_VERIFIED',
  'REAL_WRITE_UNVERIFIED',
  'HYBRID_READ_MOCK',
  'MOCK_DEV',
  'DEFERRED_POLICY',
]);

const VALID_POLICY_RE = /^(NONE|LOCKED_IMPLEMENT \((POL-0[1-7])(?:\/POL-0[1-7])*\)|DEFERRED \((POL-0[1-7])(?:\/POL-0[1-7])*\)|LOCKED_VERIFY \((POL-0[1-7])\)|POLICY_GATE \(POL-0[1-7]\))$/;

const errors = [];

function walkFiles(dir, predicate, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, acc);
    } else if (predicate(full)) {
      acc.push(full);
    }
  }
  return acc;
}

// 1. Parse INVENTORY_110.md
const inventoryText = fs.readFileSync(INVENTORY_PATH, 'utf8');
const lines = inventoryText.split(/\r?\n/);

const rowMap = new Map();
const duplicates = [];
const implCounts = Object.fromEntries([...VALID_IMPL_STATUSES].map((k) => [k, 0]));
const policyCounts = { NONE: 0, POLICY_GATE: 0 };
const policyByCode = {};

for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();
  if (!line.startsWith('|')) continue;
  const cells = line
    .split(/(?<!\\)\|/)
    .slice(1, -1)
    .map((c) => c.trim());
  if (cells.length < 8) continue;

  const rawId = cells[0].replace(/`/g, '').trim();
  const idMatch = rawId.match(/^([A-N]\d{2})\*?$/);
  if (!idMatch) continue;

  const id = idMatch[1];
  if (rowMap.has(id)) {
    duplicates.push(id);
    continue;
  }

  const feature = cells[1];
  const userActions = cells[2];
  const routeAction = cells[3];
  const apiEndpoint = cells[4];
  const implStatus = cells[5].replace(/`/g, '').trim();
  const policyGate = cells[6].replace(/`/g, '').trim();
  const evidence = cells[7];

  if (!VALID_IMPL_STATUSES.has(implStatus)) {
    errors.push(`Line ${i + 1} (${id}): Invalid Impl Status "${implStatus}"`);
  } else {
    implCounts[implStatus] += 1;
  }

  if (!VALID_POLICY_RE.test(policyGate)) {
    errors.push(`Line ${i + 1} (${id}): Invalid Policy Gate "${policyGate}"`);
  } else if (policyGate === 'NONE') {
    policyCounts.NONE += 1;
  } else if (policyGate.startsWith('DEFERRED')) {
    policyCounts.DEFERRED = (policyCounts.DEFERRED || 0) + 1;
    const polCode = policyGate.match(/POL-0[1-7]/)?.[0] || 'UNKNOWN';
    policyByCode[polCode] = (policyByCode[polCode] || 0) + 1;
  } else {
    policyCounts.LOCKED_ACTIVE = (policyCounts.LOCKED_ACTIVE || 0) + 1;
    const polCode = policyGate.match(/POL-0[1-7]/)?.[0] || 'UNKNOWN';
    policyByCode[polCode] = (policyByCode[polCode] || 0) + 1;
  }

  if (!userActions || userActions.length < 4) {
    errors.push(`Line ${i + 1} (${id}): Missing user actions description`);
  }
  if (!evidence || evidence.length < 4) {
    errors.push(`Line ${i + 1} (${id}): Missing verification evidence description`);
  }

  rowMap.set(id, {
    id,
    hasAsterisk: rawId.endsWith('*'),
    feature,
    userActions,
    routeAction,
    apiEndpoint,
    implStatus,
    policyGate,
    evidence,
  });
}

const missingIds = EXPECTED_IDS.filter((id) => !rowMap.has(id));
const extraIds = [...rowMap.keys()].filter((id) => !EXPECTED_IDS.includes(id));

if (duplicates.length > 0) {
  errors.push(`Duplicate IDs found: ${duplicates.join(', ')}`);
}
if (missingIds.length > 0) {
  errors.push(`Missing IDs (${missingIds.length}): ${missingIds.join(', ')}`);
}
if (extraIds.length > 0) {
  errors.push(`Unexpected extra IDs (${extraIds.length}): ${extraIds.join(', ')}`);
}
if (rowMap.size !== 110) {
  errors.push(`Expected 110 unique IDs, parsed ${rowMap.size}`);
}

// 2. Verify Summary Tables in INVENTORY_110.md match computed counts
function assertSummaryCount(label, expectedCount) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\|\\s*\\*{0,2}\`?${escaped}\`?\\*{0,2}\\s*\\|\\s*\\*{0,2}(\\d+)\\*{0,2}\\s*\\|`);
  const match = inventoryText.match(re);
  if (!match) {
    errors.push(`Summary table missing row for "${label}" (expected ${expectedCount})`);
    return;
  }
  const actual = Number(match[1]);
  if (actual !== expectedCount) {
    errors.push(
      `Summary table mismatch for "${label}": documented=${actual}, computed=${expectedCount}`
    );
  }
}

for (const status of VALID_IMPL_STATUSES) {
  assertSummaryCount(status, implCounts[status]);
}
assertSummaryCount('NONE (Existing / No Policy Blocker)', policyCounts.NONE);
assertSummaryCount('LOCKED_ACTIVE (POL-01..POL-07 Implemented/Verified)', policyCounts.LOCKED_ACTIVE || 0);
assertSummaryCount('DEFERRED (POL-01..POL-07 Deferred by Owner)', policyCounts.DEFERRED || 0);

// 3. Verify 24 admin page.tsx files (Phase 04 milestone preserved) + Phase 05 new seller routes
const adminPageFiles = walkFiles(ADMIN_APP_DIR, (f) => path.basename(f) === 'page.tsx').map((f) => {
  const rel = path
    .relative(ADMIN_APP_DIR, path.dirname(f))
    .replace(/\\/g, '/');
  return rel ? `/admin/${rel}` : '/admin';
});
adminPageFiles.sort();

if (adminPageFiles.length !== 24) {
  errors.push(`Expected 24 admin page.tsx files, found ${adminPageFiles.length}`);
}

const phase05NewSellerRoutes = ['/seller/support', '/seller/promotions'];
for (const sr of phase05NewSellerRoutes) {
  const pageFile = path.join(REPO_ROOT, 'apps/web-mercur/src/app', sr.slice(1), 'page.tsx');
  if (!fs.existsSync(pageFile)) {
    errors.push(`Expected Phase 05 seller route file missing: ${sr}`);
  }
}

const progressText = fs.readFileSync(PROGRESS_PATH, 'utf8');
for (const route of [...adminPageFiles, ...phase05NewSellerRoutes]) {
  if (!progressText.includes(`\`${route}\``)) {
    errors.push(`PROGRESS.md missing route entry for ${route}`);
  }
}

// 4. Secret leak scan across admin docs and checked-in QA scripts
const scanDirs = [
  path.join(REPO_ROOT, 'docs/admin-console-v2'),
  path.join(REPO_ROOT, 'apps/web-mercur/scripts/qa'),
];

const secretPatterns = [
  { name: 'Hardcoded fixture password pattern', re: /Cv![A-Za-z0-9@#$_-]{4,}/g },
  { name: 'JWT token literal', re: /eyJhbGciOi[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { name: 'Raw auth cookie value', re: /covie_(?:access|refresh)_token=[A-Za-z0-9._-]{10,}/g },
  { name: 'Authorization Bearer literal', re: /Authorization:\s*Bearer\s+[A-Za-z0-9._-]{16,}/gi },
];

const filesToScan = scanDirs.flatMap((d) =>
  walkFiles(d, (f) => /\.(md|mjs|js|ts|tsx|json)$/i.test(f))
);

for (const file of filesToScan) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pat of secretPatterns) {
    pat.re.lastIndex = 0;
    const found = pat.re.exec(content);
    if (found) {
      // Ignore our own regex definitions inside this auditor script
      if (path.resolve(file) === path.resolve(__filename)) continue;
      errors.push(`Secret leak (${pat.name}) detected in ${path.relative(REPO_ROOT, file)}`);
    }
  }
}

// 5. Verify backlog exists and references POL-01..POL-07
const backlogText = fs.readFileSync(BACKLOG_PATH, 'utf8');
for (let p = 1; p <= 7; p++) {
  const code = `POL-0${p}`;
  if (!backlogText.includes(code)) {
    errors.push(`PHASE05_BACKEND_BACKLOG.md missing ${code}`);
  }
}

// Output structured report
const summary = {
  inventoryCount: rowMap.size,
  duplicates: duplicates.length,
  missing: missingIds.length,
  extra: extraIds.length,
  implStatusCounts: implCounts,
  policyGateCounts: {
    ...policyCounts,
    byPolicy: policyByCode,
  },
  adminPageFilesCount: adminPageFiles.length,
  adminPageRoutes: adminPageFiles,
  secretScanFilesChecked: filesToScan.length,
  errors,
};

console.log(JSON.stringify(summary, null, 2));

if (errors.length > 0) {
  console.error(`\nAUDIT FAILED with ${errors.length} error(s).`);
  process.exit(1);
}

console.log('\nAUDIT PASSED: 110/110 IDs reconciled, 24/24 admin routes matched, 0 secret leaks.');
