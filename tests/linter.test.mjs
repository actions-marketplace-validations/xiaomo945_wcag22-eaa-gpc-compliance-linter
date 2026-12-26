import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { auditDocument } = require('../src/linter.js');

test('flags missing alt, unlabeled input, clickable div, and small tap target in HTML/JSX', () => {
  const sample = `
    <main>
      <img src="/hero.png" />
      <input type="email" placeholder="Email" />
      <div onClick={submitForm}>Buy Now</div>
      <button style="width: 16px; height: 16px;">x</button>
    </main>
  `;
  const { findings, summary } = auditDocument(sample, { fileName: 'Checkout.tsx' });
  const codes = new Set(findings.map((f) => f.code));
  assert.ok(codes.has('WCAG_111_IMG_MISSING_ALT'));
  assert.ok(codes.has('WCAG_131_INPUT_NO_LABEL'));
  assert.ok(codes.has('WCAG_412_CLICKABLE_NON_INTERACTIVE'));
  assert.ok(codes.has('WCAG_258_SMALL_TAP_TARGET'));
  assert.equal(summary.high, 3);
  assert.equal(summary.warn, 1);
});

test('passes compliant markup with alt, label for, aria-label, and accessible button', () => {
  const sample = `
    <form>
      <img src="/logo.svg" alt="Store Logo" />
      <label for="cust-email">Email</label>
      <input id="cust-email" type="email" />
      <input type="hidden" name="csrf" value="abc" />
      <button type="button" style="width: 44px; height: 44px;">Submit</button>
    </form>
  `;
  const { findings } = auditDocument(sample, { fileName: 'form.html' });
  assert.equal(findings.length, 0);
});

test('flags outline: none without focus-visible replacement and small CSS tap target', () => {
  const css = `
    button:focus {
      outline: none;
    }
    .icon-btn {
      width: 18px;
      height: 18px;
    }
  `;
  const { findings, summary } = auditDocument(css, { fileName: 'styles.css' });
  const codes = new Set(findings.map((f) => f.code));
  assert.ok(codes.has('WCAG_247_OUTLINE_NONE'));
  assert.ok(codes.has('WCAG_258_SMALL_TAP_TARGET'));
  assert.equal(summary.critical, 1);
});

test('allows outline: none when paired with :focus-visible replacement', () => {
  const css = `
    button:focus {
      outline: none;
    }
    button:focus-visible {
      outline: 2px solid #2563eb;
      outline-offset: 2px;
    }
  `;
  const { findings } = auditDocument(css, { fileName: 'safe.css' });
  assert.equal(findings.filter((f) => f.code === 'WCAG_247_OUTLINE_NONE').length, 0);
});

test('flags third-party accessibility overlay scripts and trackers missing GPC check', () => {
  const html = `
    <script src="https://acsbapp.com/apps/app/dist/js/app.js"></script>
    <script>
      gtag('config', 'G-TEST123');
    </script>
  `;
  const { findings } = auditDocument(html, { fileName: 'layout.html' });
  const codes = new Set(findings.map((f) => f.code));
  assert.ok(codes.has('EAA_ACCESSIBILITY_OVERLAY_RISK'));
  assert.ok(codes.has('US_GPC_MISSING_SIGNAL_CHECK'));
});

test('passes tracker script when navigator.globalPrivacyControl is honored', () => {
  const js = `
    if (!navigator.globalPrivacyControl) {
      fbq('init', '12345');
    }
  `;
  const { findings } = auditDocument(js, { fileName: 'analytics.js' });
  assert.equal(findings.length, 0);
});
