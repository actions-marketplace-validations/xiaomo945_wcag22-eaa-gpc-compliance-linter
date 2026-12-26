'use strict';

const OVERLAY_VENDORS = [
  { pattern: /acsbapp\.com|accessibe\.com/i, vendor: 'accessiBe' },
  { pattern: /cdn\.userway\.org|userway\.org/i, vendor: 'UserWay' },
  { pattern: /ws\.audioeye\.com|audioeye\.com/i, vendor: 'AudioEye' },
  { pattern: /cdn\.equalweb\.com|equalweb\.com/i, vendor: 'EqualWeb' },
  { pattern: /reciteme\.com/i, vendor: 'Recite Me' },
  { pattern: /maxaccess\.io/i, vendor: 'MaxAccess' }
];

const TRACKER_RE = /\b(gtag\s*\(|fbq\s*\(|ttq\.(?:track|page)\s*\(|_paq\.push|analytics\.track\s*\(|googletagmanager\.com\/gtm\.js|connect\.facebook\.net|static\.ads-twitter\.com)/i;
const GPC_SIGNAL_RE = /\b(globalPrivacyControl|Sec-GPC|sec-gpc|gpc\.json|__gpp|uspapi)\b/i;

function computeLineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

function offsetToLineCol(lineStarts, offset) {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= offset) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const line = Math.max(0, lo - 1);
  const col = Math.max(0, offset - lineStarts[line]);
  return { line, col };
}

function collectLabelForIds(text) {
  const ids = new Set();
  const re = /<label\b[^>]*\b(?:for|htmlFor)\s*=\s*(?:["']([^"']+)["']|\{["']([^"']+)["']\})/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const val = (m[1] || m[2] || '').trim();
    if (val) ids.add(val);
  }
  return ids;
}

function isCssLike(fileName) {
  return /\.(css|scss|sass|less|styl)$/i.test(fileName || '');
}

function isMarkupLike(fileName) {
  return /\.(html?|jsx|tsx|vue|astro|svelte|liquid|hbs|ejs|php)$/i.test(fileName || '');
}

function isScriptLike(fileName) {
  return /\.(js|mjs|cjs|ts|jsx|tsx|vue|astro|svelte|html?)$/i.test(fileName || '');
}

function auditDocument(text, options = {}) {
  const fileName = String(options.fileName || 'index.html');
  const minTargetSizePx = Number.isFinite(Number(options.minTargetSizePx))
    ? Number(options.minTargetSizePx)
    : 24;

  const source = String(text || '');
  const lineStarts = computeLineStarts(source);
  const findings = [];

  const pushFinding = (offset, length, finding) => {
    const start = offsetToLineCol(lineStarts, offset);
    const end = offsetToLineCol(lineStarts, offset + Math.max(1, length));
    findings.push({
      ...finding,
      line: start.line,
      col: start.col,
      endLine: end.line,
      endCol: end.col
    });
  };

  // 1. Markup checks (HTML / JSX / TSX / Vue / Astro / Liquid)
  if (isMarkupLike(fileName)) {
    // 1a. WCAG 1.1.1: <img> without alt attribute
    const imgRe = /<img\b([^>]*?)\/?>/gi;
    let m;
    while ((m = imgRe.exec(source)) !== null) {
      const attrs = m[1] || '';
      const hasAlt = /\balt\s*=|\{\.\.\./i.test(attrs);
      const isHidden = /\baria-hidden\s*=\s*(?:["']true["']|\{true\})|\brole\s*=\s*["']presentation["']/i.test(attrs);
      if (!hasAlt && !isHidden) {
        pushFinding(m.index, m[0].length, {
          code: 'WCAG_111_IMG_MISSING_ALT',
          severity: 'HIGH',
          standard: 'WCAG 2.2 AA SC 1.1.1 / EU EAA',
          message: '<img> element is missing an alt attribute. Add descriptive alt text or alt="" for decorative images.',
          quickFixHint: 'Add alt="" attribute'
        });
      }
    }

    // 1b. WCAG 1.3.1 / 3.3.2: Form <input> without accessible label
    const labelForIds = collectLabelForIds(source);
    const inputRe = /<input\b([^>]*?)\/?>/gi;
    while ((m = inputRe.exec(source)) !== null) {
      const attrs = m[1] || '';
      if (/\btype\s*=\s*["'](?:hidden|submit|reset|button|image)["']/i.test(attrs)) {
        continue;
      }
      if (/\{\.\.\./.test(attrs)) continue;
      const hasAriaLabel = /\b(?:aria-label|aria-labelledby|title)\s*=/i.test(attrs);
      const idMatch = attrs.match(/\bid\s*=\s*(?:["']([^"']+)["']|\{["']([^"']+)["']\})/i);
      const idVal = idMatch ? (idMatch[1] || idMatch[2] || '').trim() : '';
      const hasForLabel = idVal && labelForIds.has(idVal);
      if (!hasAriaLabel && !hasForLabel) {
        pushFinding(m.index, m[0].length, {
          code: 'WCAG_131_INPUT_NO_LABEL',
          severity: 'HIGH',
          standard: 'WCAG 2.2 AA SC 1.3.1 & 3.3.2 / EU EAA',
          message: '<input> lacks an associated <label for="...">, aria-label, or aria-labelledby. Placeholder alone fails WCAG/ADA audits.',
          quickFixHint: 'Add aria-label="" attribute'
        });
      }
    }

    // 1c. WCAG 4.1.2 / 2.1.1: Clickable <div> or <span> without keyboard role/tabIndex
    const divClickRe = /<(div|span)\b([^>]*?\b(?:onClick|onclick|@click|v-on:click)\s*=[^>]*?)>/gi;
    while ((m = divClickRe.exec(source)) !== null) {
      const tag = m[1].toLowerCase();
      const attrs = m[2] || '';
      const hasRole = /\brole\s*=\s*["'](?:button|link|menuitem|tab|option|checkbox|switch)["']/i.test(attrs);
      const hasTabIndex = /\btab[Ii]ndex\s*=/i.test(attrs);
      if (!hasRole || !hasTabIndex) {
        pushFinding(m.index, m[0].length, {
          code: 'WCAG_412_CLICKABLE_NON_INTERACTIVE',
          severity: 'HIGH',
          standard: 'WCAG 2.2 AA SC 2.1.1 & 4.1.2 / ADA',
          message: `Clickable <${tag}> is missing semantic role="button" and keyboard tabIndex. Prefer a native <button type="button">.`,
          quickFixHint: 'Add role="button" tabIndex={0} or replace with <button>'
        });
      }
    }

    // 1d. WCAG 2.2 AA SC 2.5.8: Inline small tap targets on buttons/links
    const inlineSmallRe = /<(button|a)\b([^>]*?\bstyle\s*=\s*["'][^"']*\b(?:width|height)\s*:\s*(\d+(?:\.\d+)?)px[^"']*["'][^>]*?)>/gi;
    while ((m = inlineSmallRe.exec(source)) !== null) {
      const px = parseFloat(m[3]);
      if (Number.isFinite(px) && px > 0 && px < minTargetSizePx) {
        pushFinding(m.index, m[0].length, {
          code: 'WCAG_258_SMALL_TAP_TARGET',
          severity: 'WARN',
          standard: 'WCAG 2.2 AA SC 2.5.8 (Target Size Minimum)',
          message: `Interactive <${m[1].toLowerCase()}> has a ${px}px dimension (< ${minTargetSizePx}px minimum target size in WCAG 2.2 AA).`,
          quickFixHint: `Increase tap target to at least ${minTargetSizePx}px x ${minTargetSizePx}px`
        });
      }
    }
  }

  // 2. CSS / Style focus-outline removal (WCAG 2.2 AA SC 2.4.7 & 2.4.11)
  if (isCssLike(fileName) || isMarkupLike(fileName)) {
    const outlineNoneRe = /\boutline\s*:\s*(?:none|0(?:px)?)\b([^;\n}]*)/gi;
    let m;
    while ((m = outlineNoneRe.exec(source)) !== null) {
      const windowStart = Math.max(0, m.index - 120);
      const windowEnd = Math.min(source.length, m.index + m[0].length + 220);
      const surrounding = source.slice(windowStart, windowEnd);
      const hasReplacementFocus = /:focus-visible|box-shadow\s*:\s*(?!none\b|0\b)|ring-\d|outline-offset|border-color/i.test(surrounding);
      if (!hasReplacementFocus) {
        pushFinding(m.index, m[0].length, {
          code: 'WCAG_247_OUTLINE_NONE',
          severity: 'CRITICAL',
          standard: 'WCAG 2.2 AA SC 2.4.7 & 2.4.11 (Focus Visible)',
          message: 'outline: none / 0 suppresses keyboard focus visibility without a visible :focus-visible or box-shadow replacement.',
          quickFixHint: 'Use :focus-visible with a 2px solid outline'
        });
      }
    }

    // CSS interactive selector with small width/height < 24px
    if (isCssLike(fileName)) {
      const cssRuleRe = /([^{}]*(?:\bbutton\b|\ba\b|\.btn|\.icon-btn)[^}]*)\{([^}]*)\}/gi;
      while ((m = cssRuleRe.exec(source)) !== null) {
        const body = m[2] || '';
        const dimRe = /\b(?:width|height|min-width|min-height)\s*:\s*(\d+(?:\.\d+)?)px\b/gi;
        let dm;
        while ((dm = dimRe.exec(body)) !== null) {
          const px = parseFloat(dm[1]);
          if (Number.isFinite(px) && px > 0 && px < minTargetSizePx) {
            const absIdx = m.index + m[1].length + 1 + dm.index;
            pushFinding(absIdx, dm[0].length, {
              code: 'WCAG_258_SMALL_TAP_TARGET',
              severity: 'WARN',
              standard: 'WCAG 2.2 AA SC 2.5.8 (Target Size Minimum)',
              message: `Interactive CSS rule sets ${dm[0]} (< ${minTargetSizePx}px WCAG 2.2 AA minimum target size).`,
              quickFixHint: `Use at least ${minTargetSizePx}px for touch/pointer targets`
            });
          }
        }
      }
    }
  }

  // 3. EU EAA / ADA Overlay Widget Risk (source-level third-party accessibility overlay scripts)
  if (isMarkupLike(fileName) || isScriptLike(fileName)) {
    for (const ov of OVERLAY_VENDORS) {
      const re = new RegExp(ov.pattern.source, 'gi');
      let m;
      while ((m = re.exec(source)) !== null) {
        pushFinding(m.index, m[0].length, {
          code: 'EAA_ACCESSIBILITY_OVERLAY_RISK',
          severity: 'CRITICAL',
          standard: 'EU EAA 2025/2026 & US ADA / FTC Risk',
          message: `Third-party accessibility overlay (${ov.vendor}) detected. Overlays do not remediate source-code WCAG 2.2 AA violations and carry regulatory/litigation risk.`,
          quickFixHint: 'Remediate native DOM semantics instead of relying on an overlay widget'
        });
      }
    }
  }

  // 4. US State Privacy / Sec-GPC Signal Check (CCPA/CPRA, CO, CT, NJ, DE, OR, MT, TX)
  if (isScriptLike(fileName)) {
    const trackerMatch = TRACKER_RE.exec(source);
    if (trackerMatch && !GPC_SIGNAL_RE.test(source)) {
      pushFinding(trackerMatch.index, trackerMatch[0].length, {
        code: 'US_GPC_MISSING_SIGNAL_CHECK',
        severity: 'HIGH',
        standard: 'US State Privacy Laws (CCPA/CPRA, CO, CT, NJ, DE) Sec-GPC',
        message: `Tracking/ad pixel (${trackerMatch[1].trim()}) found without navigator.globalPrivacyControl or Sec-GPC opt-out guard. Verify live headers and /.well-known/gpc.json.`,
        quickFixHint: 'Gate tracking initialization when navigator.globalPrivacyControl === true'
      });
    }
  }

  findings.sort((a, b) => (a.line - b.line) || (a.col - b.col));

  const summary = {
    file: fileName,
    total: findings.length,
    critical: findings.filter((f) => f.severity === 'CRITICAL').length,
    high: findings.filter((f) => f.severity === 'HIGH').length,
    warn: findings.filter((f) => f.severity === 'WARN').length
  };

  return { findings, summary };
}

module.exports = {
  auditDocument
};
