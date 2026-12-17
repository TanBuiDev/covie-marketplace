#!/usr/bin/env node
/**
 * Verifies every row of `docs/continuous-v3/SOURCE_MAP.csv` against:
 *  1. Actual pinned upstream git repo tree (`git -C <repo> cat-file -e <sha>:<path>`)
 *  2. Actual target file in CoVie workspace
 *  3. Actual evidence file on disk
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const UPSTREAMS_ROOT = process.env.COVIE_UPSTREAMS_DIR || path.resolve(REPO_ROOT, '../CoVie-refactor-upstreams');

const repoMap = {
  orbynadmin: path.join(UPSTREAMS_ROOT, '04-orbynadmin'),
  mercur: path.join(UPSTREAMS_ROOT, '01-mercur'),
  gocart: path.join(UPSTREAMS_ROOT, '02-gocart'),
  nimara: path.join(UPSTREAMS_ROOT, '03-nimara'),
  kiranism: path.join(UPSTREAMS_ROOT, '05-kiranism'),
};

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === ',' && !inQ) {
      cols.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

const lines = fs
  .readFileSync(path.join(REPO_ROOT, 'docs/continuous-v3/SOURCE_MAP.csv'), 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1);
const badUpstream = [];
const badTarget = [];
const badEvidence = [];

for (let i = 0; i < lines.length; i++) {
  const cols = parseCsvLine(lines[i]);
  const [phase, id, repo, sha, upFile, _sym, targetFile, _level, _diff, evidence] = cols;
  const repoDir = repoMap[repo];
  if (!repoDir || !fs.existsSync(repoDir)) {
    badUpstream.push({ row: i + 2, id, repo, reason: 'missing repo dir' });
  } else {
    try {
      execFileSync('git', ['-C', repoDir, 'cat-file', '-e', `${sha}:${upFile}`], { stdio: 'pipe' });
    } catch {
      badUpstream.push({ row: i + 2, id, repo, sha: sha?.slice(0, 8), upFile });
    }
  }
  if (!targetFile || !fs.existsSync(path.join(REPO_ROOT, targetFile))) {
    badTarget.push({ row: i + 2, id, targetFile });
  }
  if (evidence && !fs.existsSync(path.join(REPO_ROOT, evidence))) {
    badEvidence.push({ row: i + 2, id, evidence });
  }
}

const report = {
  totalRows: lines.length,
  badUpstreamCount: badUpstream.length,
  badUpstream,
  badTargetCount: badTarget.length,
  badTarget,
  badEvidenceCount: badEvidence.length,
  badEvidence,
};
console.log(JSON.stringify(report, null, 2));
if (badUpstream.length || badTarget.length || badEvidence.length) process.exitCode = 1;
