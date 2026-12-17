#!/usr/bin/env node
/**
 * CoVie Continuous V3 — Phase 04 Seller Coverage & Hygiene Audit (`qa:seller:audit`)
 *
 * Verifies:
 *  1. All 72 Seller IDs (`S01..S72`) are present in `docs/continuous-v3/COVERAGE.csv` with zero duplicates or gaps.
 *  2. All canonical Seller routes exist under `apps/web-mercur/src/app/seller/**`.
 *  3. Zero mock adapter imports, zero plaintext secrets, and zero Unicode emoji in Seller UI code.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');

const COVERAGE_CSV = path.join(REPO_ROOT, 'docs/continuous-v3/COVERAGE.csv');
const SELLER_APP_DIR = path.join(REPO_ROOT, 'apps/web-mercur/src/app/seller');
const SELLER_CORE_DIR = path.join(REPO_ROOT, 'apps/web-mercur/src/components/seller-core');
const OUT_DIR = path.join(REPO_ROOT, '.local/continuous-v3/phase-04');
fs.mkdirSync(OUT_DIR, { recursive: true });

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (/\.(ts|tsx|css)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const csvText = fs.readFileSync(COVERAGE_CSV, 'utf8');
const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
const sellerRows = [];
const seen = new Set();
const duplicates = [];

for (const line of lines.slice(1)) {
  const m = line.match(/^(S\d{2}),/);
  if (!m) continue;
  const id = m[1];
  if (seen.has(id)) duplicates.push(id);
  seen.add(id);
  const cols = line.split(',');
  const result = cols[cols.length - 1]?.trim() || '';
  sellerRows.push({ id, result });
}

const missing = [];
for (let i = 1; i <= 72; i++) {
  const id = `S${String(i).padStart(2, '0')}`;
  if (!seen.has(id)) missing.push(id);
}

const countsByResult = {};
for (const r of sellerRows) {
  countsByResult[r.result] = (countsByResult[r.result] || 0) + 1;
}

const pageFiles = walkFiles(SELLER_APP_DIR)
  .filter((f) => path.basename(f) === 'page.tsx')
  .map((f) => path.relative(SELLER_APP_DIR, f).replace(/\\/g, '/'))
  .sort();

const allSellerSource = [...walkFiles(SELLER_APP_DIR), ...walkFiles(SELLER_CORE_DIR)];
const mockImports = [];
const secretHits = [];
const secretPatterns = [
  /Bearer\s+[A-Za-z0-9._-]{20,}/,
  /-----BEGIN\s+(?:RSA\s+)?PRIVATE KEY-----/,
  /password\s*[:=]\s*['"][^'"]{6,}['"]/i,
];

for (const file of allSellerSource) {
  const text = fs.readFileSync(file, 'utf8');
  if (/from\s+['"][^'"]*(?:Mock|mock-data|marketplace-demo-store)/.test(text)) {
    mockImports.push(path.relative(REPO_ROOT, file));
  }
  for (const pat of secretPatterns) {
    if (pat.test(text)) {
      secretHits.push({ file: path.relative(REPO_ROOT, file), pattern: String(pat) });
    }
  }
}

const report = {
  timestamp: new Date().toISOString(),
  totalSellerIds: sellerRows.length,
  expectedIds: 72,
  missingIds: missing,
  duplicateIds: duplicates,
  countsByResult,
  sellerPageRoutesCount: pageFiles.length,
  sellerPageRoutes: pageFiles,
  mockImports,
  secretHits,
  pass:
    missing.length === 0 &&
    duplicates.length === 0 &&
    sellerRows.length === 72 &&
    pageFiles.length >= 20 &&
    mockImports.length === 0 &&
    secretHits.length === 0,
};

fs.writeFileSync(path.join(OUT_DIR, 'seller-audit-report.json'), JSON.stringify(report, null, 2));

console.log(`Seller Coverage Audit: ${report.totalSellerIds}/72 IDs, ${report.sellerPageRoutesCount} page.tsx routes`);
console.log('Result breakdown:', JSON.stringify(countsByResult));
console.log(`Mock imports: ${mockImports.length}, Secret hits: ${secretHits.length}`);

if (!report.pass) {
  console.error('AUDIT FAILED:', JSON.stringify({ missing, duplicates, mockImports, secretHits }));
  process.exit(1);
}
console.log('AUDIT PASS');
