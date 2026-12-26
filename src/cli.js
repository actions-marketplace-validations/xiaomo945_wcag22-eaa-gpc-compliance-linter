#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { auditDocument } = require('./linter');

const ALLOWED_EXTS = new Set([
  '.html', '.htm', '.jsx', '.tsx', '.js', '.mjs', '.cjs', '.ts',
  '.css', '.scss', '.sass', '.less', '.vue', '.astro', '.svelte', '.liquid'
]);

const IGNORED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.astro', 'coverage', '.venv', 'vendor'
]);

function walk(targetPath, out = []) {
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    const ext = path.extname(targetPath).toLowerCase();
    if (ALLOWED_EXTS.has(ext)) out.push(targetPath);
    return out;
  }
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        walk(path.join(targetPath, entry.name), out);
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ALLOWED_EXTS.has(ext)) out.push(path.join(targetPath, entry.name));
    }
  }
  return out;
}

function parseArgs(argv) {
  const opts = {
    path: '.',
    failOn: 'critical',
    json: false,
    minTargetSizePx: 24
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--path' && argv[i + 1]) {
      opts.path = argv[++i];
    } else if (arg === '--fail-on' && argv[i + 1]) {
      opts.failOn = String(argv[++i]).toLowerCase();
    } else if (arg === '--min-target-px' && argv[i + 1]) {
      opts.minTargetSizePx = Number(argv[++i]) || 24;
    } else if (arg === '--json') {
      opts.json = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv);
  const absRoot = path.resolve(process.cwd(), opts.path);
  if (!fs.existsSync(absRoot)) {
    console.error(`[wcag22-eaa-gpc-linter] Path not found: ${absRoot}`);
    process.exit(2);
  }

  const files = walk(absRoot);
  const allFindings = [];
  let critical = 0;
  let high = 0;
  let warn = 0;

  for (const file of files) {
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
    const res = auditDocument(text, { fileName: rel, minTargetSizePx: opts.minTargetSizePx });
    critical += res.summary.critical;
    high += res.summary.high;
    warn += res.summary.warn;
    for (const f of res.findings) {
      allFindings.push({ file: rel, ...f });
    }
  }

  const report = {
    tool: 'flyinghippo.wcag22-eaa-gpc-compliance-linter',
    scannedFiles: files.length,
    totals: {
      total: allFindings.length,
      critical,
      high,
      warn
    },
    findings: allFindings
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`WCAG 2.2 AA / EU EAA / US GPC Audit: ${files.length} files scanned | ${critical} CRITICAL, ${high} HIGH, ${warn} WARN`);
    for (const f of allFindings) {
      console.log(`  [${f.severity}] ${f.file}:${f.line + 1}:${f.col + 1} ${f.code} - ${f.message}`);
    }
    if (allFindings.length > 0) {
      console.log('\nFree Web Risk Checker: https://tryouraitools.com/tools/wcag-overlay-risk-gpc-speed-checker/?utm_source=github_action&utm_medium=ci&utm_campaign=wcag_eaa_gpc');
      console.log('ADA/WCAG 2.2 AA & GPC Remediation Vault (DP-14): https://www.creem.io/product/prod_6hElfFz23ep6kLqpktwaxE?discount_code=EARLY2027');
    }
  }

  const shouldFail =
    (opts.failOn === 'critical' && critical > 0) ||
    (opts.failOn === 'high' && (critical > 0 || high > 0)) ||
    (opts.failOn === 'warn' && allFindings.length > 0);

  process.exit(shouldFail ? 1 : 0);
}

main();
