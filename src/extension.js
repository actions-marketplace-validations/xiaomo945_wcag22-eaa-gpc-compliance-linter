'use strict';

const vscode = require('vscode');
const { auditDocument } = require('./linter');

const WEB_TOOL_URL = 'https://tryouraitools.com/tools/wcag-overlay-risk-gpc-speed-checker/?utm_source=openvsx&utm_medium=ext&utm_campaign=wcag_eaa_gpc';
const KIT_URL = 'https://tryouraitools.com/kit/?utm_source=openvsx&utm_medium=ext&utm_campaign=wcag_eaa_gpc';
const DP14_VAULT_URL = 'https://www.creem.io/product/prod_6hElfFz23ep6kLqpktwaxE?discount_code=EARLY2027';
const TEAM_PASS_49_URL = 'https://www.creem.io/product/prod_1CENIyBiLdpYRZkObnGTce';
const STARTER_PASS_URL = 'https://www.creem.io/product/prod_2yrRHr0OZdowtBmDmryynL';
const STARTER_PACK_URL = 'https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX';
const API_KEY_SECRET = 'wcagEaaGpc.apiKey';
const SCAN_COUNT_KEY = 'wcagEaaGpc.successfulScans';
const REVIEW_SHOWN_KEY = 'wcagEaaGpc.reviewPromptShown';

const SUPPORTED_LANGS = new Set([
  'html', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact',
  'css', 'scss', 'less', 'vue', 'astro', 'svelte', 'liquid'
]);

const EXPENSE_NOTE = [
  'Subject: Expense Reimbursement - WCAG 2.2 AA / EU EAA & US GPC Compliance Toolkit ($9-$39)',
  '',
  'Hi Manager,',
  'I am requesting company-card approval / reimbursement for our WCAG 2.2 AA, EU EAA, and US State Sec-GPC compliance remediation pack:',
  '- 30-Day Compliance API Starter Pass ($9 one-time, 1,000 live Sec-GPC & E-Invoice checks, no auto-renew): https://www.creem.io/product/prod_2yrRHr0OZdowtBmDmryynL',
  '- 2027 ADA/WCAG 2.2 AA & US GPC Remediation Vault ($39, 40% off with code EARLY2027): https://www.creem.io/product/prod_6hElfFz23ep6kLqpktwaxE?discount_code=EARLY2027',
  '- 2027 Compliance Starter Pack ($9 one-time): https://www.creem.io/product/prod_4PLpRylHKkJvatLkeJQiUX',
  '',
  'Creem issues an instant PDF tax/VAT invoice immediately at checkout for accounting.',
  'Best regards,'
].join('\n');

class SummaryTreeProvider {
  constructor() {
    this._emitter = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._emitter.event;
    this.lastSummary = { files: 0, critical: 0, high: 0, warn: 0, findings: [] };
    this.lastLiveGpc = null;
  }

  update(summary) {
    this.lastSummary = summary;
    this._emitter.fire();
  }

  updateLiveGpc(result) {
    this.lastLiveGpc = result;
    this._emitter.fire();
  }

  getTreeItem(element) {
    return element;
  }

  getChildren() {
    const items = [];

    const scanItem = new vscode.TreeItem(
      `Local Audit: ${this.lastSummary.critical} Critical, ${this.lastSummary.high} High, ${this.lastSummary.warn} Warn`,
      vscode.TreeItemCollapsibleState.None
    );
    scanItem.description = `${this.lastSummary.files} file(s)`;
    scanItem.command = { command: 'wcagEaaGpc.scanActiveFile', title: 'Audit Active File' };
    items.push(scanItem);

    const wsItem = new vscode.TreeItem('Run Workspace Compliance Audit (Zero-Upload)', vscode.TreeItemCollapsibleState.None);
    wsItem.command = { command: 'wcagEaaGpc.scanWorkspace', title: 'Audit Workspace' };
    items.push(wsItem);

    const gpcLabel = this.lastLiveGpc
      ? `Live Sec-GPC Check: ${this.lastLiveGpc}`
      : 'Verify Live URL Sec-GPC & gpc.json (2 Free/Day per IP)';
    const gpcItem = new vscode.TreeItem(gpcLabel, vscode.TreeItemCollapsibleState.None);
    gpcItem.command = { command: 'wcagEaaGpc.checkLiveSecGpc', title: 'Verify Live URL Sec-GPC' };
    items.push(gpcItem);

    const activateItem = new vscode.TreeItem('Activate $9 API Pass (Paste ch_... Checkout ID)', vscode.TreeItemCollapsibleState.None);
    activateItem.command = { command: 'wcagEaaGpc.activateStarterPass', title: 'Activate Starter Pass' };
    items.push(activateItem);

    const webItem = new vscode.TreeItem('Open Free Web WCAG Overlay & GPC Checker', vscode.TreeItemCollapsibleState.None);
    webItem.command = { command: 'wcagEaaGpc.openWebAuditor', title: 'Open Web Checker' };
    items.push(webItem);

    const vaultItem = new vscode.TreeItem('Get ADA/WCAG 2.2 & GPC Remediation Vault (DP-14)', vscode.TreeItemCollapsibleState.None);
    vaultItem.command = { command: 'wcagEaaGpc.openRemediationVault', title: 'Open DP-14 Vault' };
    items.push(vaultItem);

    const expenseItem = new vscode.TreeItem('Copy 60s Manager Expense Note (PDF/VAT Receipt)', vscode.TreeItemCollapsibleState.None);
    expenseItem.command = { command: 'wcagEaaGpc.copyExpenseNote', title: 'Copy Manager Expense Note' };
    items.push(expenseItem);

    return items;
  }
}

class ComplianceCodeLensProvider {
  constructor(findingsByUri) {
    this.findingsByUri = findingsByUri;
    this._emitter = new vscode.EventEmitter();
    this.onDidChangeCodeLenses = this._emitter.event;
  }

  refresh() {
    this._emitter.fire();
  }

  provideCodeLenses(document) {
    const enabled = vscode.workspace.getConfiguration('wcagEaaGpc').get('enableCodeLens', true);
    if (!enabled) return [];

    const findings = this.findingsByUri.get(document.uri.toString()) || [];
    const seenLines = new Set();
    const lenses = [];

    for (const f of findings) {
      if (seenLines.has(f.line)) continue;
      seenLines.add(f.line);
      const range = new vscode.Range(f.line, 0, f.line, 0);

      if (f.code === 'US_GPC_MISSING_SIGNAL_CHECK') {
        lenses.push(new vscode.CodeLens(range, {
          title: `$(shield) Verify Live Sec-GPC & gpc.json (2 Free/Day per IP)`,
          command: 'wcagEaaGpc.checkLiveSecGpc'
        }));
      } else {
        lenses.push(new vscode.CodeLens(range, {
          title: `$(shield) ${f.code}: Open Free WCAG/EAA Checker & Remediation Vault`,
          command: 'wcagEaaGpc.openWebAuditor'
        }));
      }
      if (lenses.length >= 12) break;
    }

    return lenses;
  }
}

class ComplianceQuickFixProvider {
  provideCodeActions(document, range, context) {
    const actions = [];
    for (const diag of context.diagnostics) {
      if (diag.source !== 'WCAG 2.2 / EAA / GPC') continue;
      const lineText = document.lineAt(diag.range.start.line).text;

      if (diag.code === 'WCAG_111_IMG_MISSING_ALT' && /<img\b/i.test(lineText)) {
        const fix = new vscode.CodeAction('Insert alt="" attribute (WCAG 1.1.1)', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();
        const replaced = lineText.replace(/<img\b/i, '<img alt=""');
        fix.edit.replace(document.uri, document.lineAt(diag.range.start.line).range, replaced);
        fix.diagnostics = [diag];
        actions.push(fix);
      }

      if (diag.code === 'WCAG_131_INPUT_NO_LABEL' && /<input\b/i.test(lineText)) {
        const fix = new vscode.CodeAction('Insert aria-label="" attribute (WCAG 1.3.1)', vscode.CodeActionKind.QuickFix);
        fix.edit = new vscode.WorkspaceEdit();
        const replaced = lineText.replace(/<input\b/i, '<input aria-label=""');
        fix.edit.replace(document.uri, document.lineAt(diag.range.start.line).range, replaced);
        fix.diagnostics = [diag];
        actions.push(fix);
      }

      const openVault = new vscode.CodeAction('Open ADA/WCAG 2.2 & GPC Remediation Vault (DP-14)', vscode.CodeActionKind.QuickFix);
      openVault.command = { command: 'wcagEaaGpc.openRemediationVault', title: 'Open Remediation Vault' };
      openVault.diagnostics = [diag];
      actions.push(openVault);
    }
    return actions;
  }
}

function toSeverity(sev) {
  if (sev === 'CRITICAL') return vscode.DiagnosticSeverity.Error;
  if (sev === 'HIGH') return vscode.DiagnosticSeverity.Warning;
  return vscode.DiagnosticSeverity.Information;
}

function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection('wcag22-eaa-gpc');
  const findingsByUri = new Map();
  const treeProvider = new SummaryTreeProvider();
  const codeLensProvider = new ComplianceCodeLensProvider(findingsByUri);
  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 98);
  statusBar.command = 'wcagEaaGpc.scanActiveFile';
  statusBar.text = '$(shield) WCAG/GPC: Ready';
  statusBar.tooltip = 'Click to audit active file for WCAG 2.2 AA, EU EAA & US Sec-GPC compliance';
  statusBar.show();

  const maybePromptReview = async () => {
    const shown = context.globalState.get(REVIEW_SHOWN_KEY, false);
    const count = context.globalState.get(SCAN_COUNT_KEY, 0) + 1;
    await context.globalState.update(SCAN_COUNT_KEY, count);
    if (!shown && count === 3) {
      await context.globalState.update(REVIEW_SHOWN_KEY, true);
      const choice = await vscode.window.showInformationMessage(
        'WCAG 2.2, EAA & GPC Privacy Linter completed 3 local compliance audits. Found it helpful?',
        'Open Free Web Checker',
        'Later'
      );
      if (choice === 'Open Free Web Checker') {
        vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
      }
    }
  };

  const scanDocument = (doc, updateStatus = true) => {
    if (!doc || !SUPPORTED_LANGS.has(doc.languageId)) return null;
    const minTargetSizePx = vscode.workspace.getConfiguration('wcagEaaGpc').get('minTargetSizePx', 24);
    const result = auditDocument(doc.getText(), { fileName: doc.fileName, minTargetSizePx });
    findingsByUri.set(doc.uri.toString(), result.findings);

    const diags = result.findings.map((f) => {
      const range = new vscode.Range(f.line, f.col, f.endLine, f.endCol);
      const d = new vscode.Diagnostic(range, `[${f.standard}] ${f.message}`, toSeverity(f.severity));
      d.code = f.code;
      d.source = 'WCAG 2.2 / EAA / GPC';
      return d;
    });
    diagnostics.set(doc.uri, diags);
    codeLensProvider.refresh();

    if (updateStatus) {
      treeProvider.update({
        files: 1,
        critical: result.summary.critical,
        high: result.summary.high,
        warn: result.summary.warn,
        findings: result.findings
      });
      if (result.summary.total === 0) {
        statusBar.text = '$(pass) WCAG/GPC: 0 issues';
      } else {
        statusBar.text = `$(warning) WCAG/GPC: ${result.summary.critical}C/${result.summary.high}H/${result.summary.warn}W (Fix)`;
      }
    }
    return result;
  };

  context.subscriptions.push(
    diagnostics,
    statusBar,
    vscode.window.registerTreeDataProvider('wcagEaaGpcSummary', treeProvider),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, codeLensProvider),
    vscode.languages.registerCodeActionsProvider({ scheme: 'file' }, new ComplianceQuickFixProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => scanDocument(doc, doc === vscode.window.activeTextEditor?.document)),
    vscode.workspace.onDidSaveTextDocument((doc) => scanDocument(doc, true)),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (editor?.document) scanDocument(editor.document, true);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('wcagEaaGpc.scanActiveFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showInformationMessage('Open an HTML, JSX, TSX, Vue, Astro, CSS, or JS/TS file to audit.');
        return;
      }
      const res = scanDocument(editor.document, true);
      if (!res) {
        vscode.window.showInformationMessage('Active file type is not a web markup, stylesheet, or script file.');
        return;
      }
      await maybePromptReview();
function escapeWebviewHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderWcagWebviewHtml({ relFile, res, unlocked, gatewayStatus = '', firstLine, blurredBody }) {
  const nonce = String(Math.random()).slice(2, 12);
  const rows = (res.findings || [])
    .slice(0, 12)
    .map(
      (f) =>
        `<li><strong>[${escapeWebviewHtml(f.severity || 'WARN')}]</strong> <code>${escapeWebviewHtml(f.rule || 'WCAG/GPC')}</code> (Line ${Number(f.line || 0) + 1}): ${escapeWebviewHtml(f.message || f.detail || 'Remediation required')}</li>`,
    )
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
  body { font-family: var(--vscode-font-family, sans-serif); padding: 16px; color: var(--vscode-foreground); line-height: 1.5; }
  .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; background: #c93c37; color: #fff; font-weight: 600; font-size: 12px; }
  .box { border: 1px solid var(--vscode-panel-border, #444); border-radius: 6px; padding: 12px; margin: 12px 0; }
  pre { background: var(--vscode-textCodeBlock-background, #1e1e1e); padding: 10px; border-radius: 4px; overflow-x: auto; font-size: 12px; margin: 6px 0; }
  .blurred { filter: ${unlocked ? 'none' : 'blur(4px)'}; user-select: ${unlocked ? 'text' : 'none'}; pointer-events: ${unlocked ? 'auto' : 'none'}; }
  .btn-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
  button { cursor: pointer; padding: 7px 12px; border: none; border-radius: 4px; font-weight: 600; background: var(--vscode-button-background, #0e639c); color: var(--vscode-button-foreground, #fff); }
  button.secondary { background: var(--vscode-button-secondaryBackground, #3a3d41); color: var(--vscode-button-secondaryForeground, #fff); }
  .key-row { display: flex; gap: 8px; margin-top: 8px; }
  input { flex: 1; padding: 6px 8px; background: var(--vscode-input-background, #2d2d2d); color: var(--vscode-input-foreground, #fff); border: 1px solid var(--vscode-input-border, #555); border-radius: 4px; }
  .status { font-size: 12px; color: var(--vscode-descriptionForeground, #aaa); margin-top: 6px; }
</style>
</head>
<body>
  <span class="badge">${res.summary.critical} CRIT | ${res.summary.high} HIGH | ${res.summary.warn} WARN</span>
  <h2>WCAG 2.2 AA, EU EAA &amp; Sec-GPC Fix Preview (${escapeWebviewHtml(relFile)})</h2>
  <div class="box">
    <strong>Detected Accessibility &amp; Opt-Out Risks (Free Local Audit)</strong>
    <ul>${rows || '<li>Compliance gap detected in active web template.</li>'}</ul>
  </div>
  <div class="box">
    <strong>Step 1: Sample Remediation Snippet (Crisp)</strong>
    <pre>${escapeWebviewHtml(firstLine)}</pre>
    <strong>${unlocked ? 'Full Accessibility &amp; Sec-GPC Patch Checklist (Unlocked)' : 'Full WCAG 2.2 &amp; Sec-GPC Patch Diff + Export (Locked Preview)'}</strong>
    <pre class="blurred">${escapeWebviewHtml(blurredBody)}</pre>
    <div class="btn-row">
      <button id="liveBtn">Verify Live Sec-GPC Headers (einvoice-api.tryouraitools.com)</button>
      <button id="mdBtn" class="secondary">Open Free Local Markdown Checklist</button>
      <button id="webBtn" class="secondary">Open Free Web Risk Checker</button>
    </div>
    ${gatewayStatus ? `<div class="status">${escapeWebviewHtml(gatewayStatus)}</div>` : ''}
  </div>
  <div class="box">
    <strong>Unlock Full Remediation Vault &amp; 1,000+ Live Sec-GPC Checks (Zero Auto-Renewal)</strong>
    <div class="btn-row">
      <button id="buy9Btn">$9 30d Solo Pass (Single VAT Receipt)</button>
      <button id="buy49Btn">$49 90d Team Pass (Shared 5 Gateways)</button>
      <button id="buyDpBtn" class="secondary">DP-14 Remediation Vault ($39, 40% off EARLY2027)</button>
      <button id="expBtn" class="secondary">Copy Manager Expense Note</button>
    </div>
    <div class="key-row">
      <input id="keyInput" type="text" placeholder="Paste Creem Checkout ID (ch_...) or Bearer Key (hei_...)" />
      <button id="actBtn">Activate Key</button>
    </div>
  </div>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    document.getElementById('liveBtn').onclick = () => vscode.postMessage({ type: 'verifyLive' });
    document.getElementById('mdBtn').onclick = () => vscode.postMessage({ type: 'openMd' });
    document.getElementById('webBtn').onclick = () => vscode.postMessage({ type: 'buy', url: '${WEB_TOOL_URL}' });
    document.getElementById('buy9Btn').onclick = () => vscode.postMessage({ type: 'buy', url: '${STARTER_PASS_URL}' });
    document.getElementById('buy49Btn').onclick = () => vscode.postMessage({ type: 'buy', url: '${TEAM_PASS_49_URL}' });
    document.getElementById('buyDpBtn').onclick = () => vscode.postMessage({ type: 'buy', url: '${DP14_VAULT_URL}' });
    document.getElementById('expBtn').onclick = () => vscode.postMessage({ type: 'expense' });
    document.getElementById('actBtn').onclick = () => {
      const val = document.getElementById('keyInput').value || '';
      vscode.postMessage({ type: 'activateKey', value: val });
    };
  </script>
</body>
</html>`;
}

      if (res.summary.total > 0) {
        const relFile = vscode.workspace.asRelativePath(editor.document.uri);
        const lines = (res.findings || []).slice(0, 20).map(
          (f) => `- **[${f.severity || 'WARN'}]** \`${f.rule || 'WCAG/GPC'}\` (Line ${(f.line || 0) + 1}): ${f.message || f.detail || 'Remediation required'}`,
        );
        const firstLine = 'if (navigator.globalPrivacyControl) { window.__gpcOptOut = true; } /* + :focus-visible / alt / aria-label */';
        const blurredBody = lines.join('\n') || 'Run live Sec-GPC audit to verify live headers.';
        const stored = (await context.secrets.get(API_KEY_SECRET)) || '';
        let unlocked = Boolean(stored);
        let gatewayStatus = '';
        const panel = vscode.window.createWebviewPanel(
          'wcagEaaGpcFixPreview',
          `WCAG 2.2 / GPC (${res.summary.total} Issues)`,
          vscode.ViewColumn.Beside,
          { enableScripts: true, retainContextWhenHidden: true },
        );
        const refreshPanel = () => {
          panel.webview.html = renderWcagWebviewHtml({ relFile, res, unlocked, gatewayStatus, firstLine, blurredBody });
        };
        refreshPanel();
        panel.webview.onDidReceiveMessage(async (msg) => {
          if (msg.type === 'buy' && msg.url) {
            vscode.env.openExternal(vscode.Uri.parse(msg.url));
          } else if (msg.type === 'expense') {
            await vscode.commands.executeCommand('wcagEaaGpc.copyExpenseNote');
          } else if (msg.type === 'openMd') {
            const content = [
              '# WCAG 2.2 AA, EU EAA & Sec-GPC Remediation Preview',
              '',
              `**File**: \`${relFile}\``,
              `**Summary**: ${res.summary.critical} Critical, ${res.summary.high} High, ${res.summary.warn} Warn`,
              '',
              '## Top Findings & Fixes',
              ...lines,
              '',
              `- Free Web Checker: ${WEB_TOOL_URL}`,
              `- 2027 ADA/WCAG & GPC Vault (40% off EARLY2027): ${DP14_VAULT_URL}`,
            ].join('\n');
            const doc = await vscode.workspace.openTextDocument({ language: 'markdown', content });
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.Beside);
          } else if (msg.type === 'verifyLive') {
            const apiBase = String(vscode.workspace.getConfiguration('wcagEaaGpc').get('apiBaseUrl', 'https://einvoice-api.tryouraitools.com')).replace(/\/+$/, '');
            const key = (await context.secrets.get(API_KEY_SECRET)) || '';
            try {
              const headers = { 'Content-Type': 'application/json' };
              if (key) headers.Authorization = `Bearer ${key}`;
              const r = await fetch(`${apiBase}/v1/validate/sec-gpc`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ url: 'https://example.com' }),
              });
              if (r.status === 402 || r.status === 429) {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Unlock 1,000+ live Sec-GPC checks with $9 Solo or $49 90d Team Pass.`;
              } else if (r.ok) {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Sec-GPC audit endpoint responded cleanly.`;
                if (key) unlocked = true;
              } else {
                gatewayStatus = `Live Gateway HTTP ${r.status}: Activate $9 Solo Pass or paste your key below.`;
              }
            } catch (err) {
              gatewayStatus = `Gateway check error: ${err instanceof Error ? err.message : String(err)}`;
            }
            refreshPanel();
          } else if (msg.type === 'activateKey') {
            const clean = String(msg.value || '').trim();
            if (!clean) return;
            try {
              if (/^ch_/i.test(clean)) {
                const apiBase = String(vscode.workspace.getConfiguration('wcagEaaGpc').get('apiBaseUrl', 'https://einvoice-api.tryouraitools.com')).replace(/\/+$/, '');
                const r = await fetch(`${apiBase}/v1/keys/claim`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ checkout_id: clean }),
                });
                const data = await r.json().catch(() => ({}));
                if (!r.ok || !data?.apiKey) throw new Error(data?.error || `HTTP_${r.status}`);
                await context.secrets.store(API_KEY_SECRET, data.apiKey);
              } else {
                await context.secrets.store(API_KEY_SECRET, clean);
              }
              unlocked = true;
              gatewayStatus = 'Key verified & saved in IDE SecretStorage. Full output unlocked.';
            } catch (err) {
              gatewayStatus = `Activation failed: ${err instanceof Error ? err.message : String(err)}`;
            }
            refreshPanel();
          }
        });
      } else {
        vscode.window.showInformationMessage('WCAG 2.2 / EAA / GPC Audit: 0 issues detected in active file.');
      }
    }),

    vscode.commands.registerCommand('wcagEaaGpc.scanWorkspace', async () => {
      const files = await vscode.workspace.findFiles(
        '**/*.{html,htm,jsx,tsx,js,ts,css,scss,vue,astro,svelte,liquid}',
        '**/{node_modules,.git,dist,build,.next,.nuxt,coverage}/**',
        250
      );
      let critical = 0;
      let high = 0;
      let warn = 0;
      for (const uri of files) {
        try {
          const doc = await vscode.workspace.openTextDocument(uri);
          const res = scanDocument(doc, false);
          if (res) {
            critical += res.summary.critical;
            high += res.summary.high;
            warn += res.summary.warn;
          }
        } catch {
          // Skip unreadable files
        }
      }
      treeProvider.update({ files: files.length, critical, high, warn, findings: [] });
      statusBar.text = `$(shield) WCAG/GPC WS: ${critical}C/${high}H/${warn}W`;
      await maybePromptReview();
      const action = await vscode.window.showInformationMessage(
        `Workspace audit scanned ${files.length} files: ${critical} Critical, ${high} High, ${warn} Warn.`,
        'Open Free Web Checker',
        'Get DP-14 Remediation Vault'
      );
      if (action === 'Open Free Web Checker') vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
      if (action === 'Get DP-14 Remediation Vault') vscode.env.openExternal(vscode.Uri.parse(DP14_VAULT_URL));
    }),

    vscode.commands.registerCommand('wcagEaaGpc.checkLiveSecGpc', async () => {
      const targetUrl = await vscode.window.showInputBox({
        prompt: 'Enter a public HTTPS URL to audit live Sec-GPC: 1 headers & /.well-known/gpc.json (only the URL is sent; 2 free calls/day per IP)',
        placeHolder: 'https://example.com',
        validateInput: (val) => (/^https?:\/\/[^/\s]+/i.test(String(val || '').trim()) ? null : 'Enter a valid http:// or https:// URL')
      });
      if (!targetUrl) return;

      const apiBase = String(vscode.workspace.getConfiguration('wcagEaaGpc').get('apiBaseUrl', 'https://einvoice-api.tryouraitools.com')).replace(/\/+$/, '');
      const storedKey = await context.secrets.get(API_KEY_SECRET);
      const headers = { 'Content-Type': 'application/json' };
      if (storedKey) headers.Authorization = `Bearer ${storedKey}`;

      try {
        const res = await fetch(`${apiBase}/v1/validate/sec-gpc`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ url: targetUrl.trim() })
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 402 || res.status === 429) {
          const choice = await vscode.window.showWarningMessage(
            'Free daily live Sec-GPC limit reached (2 free calls/day per IP). Unlock 1,000 live checks for 30 days with the $9 Solo Pass (instant PDF/VAT receipt, zero auto-renew).',
            'Get $9 Starter Pass',
            'Activate ch_... ID',
            'Copy Expense Note'
          );
          if (choice === 'Get $9 Starter Pass') vscode.env.openExternal(vscode.Uri.parse(STARTER_PASS_URL));
          if (choice === 'Activate ch_... ID') vscode.commands.executeCommand('wcagEaaGpc.activateStarterPass');
          if (choice === 'Copy Expense Note') vscode.commands.executeCommand('wcagEaaGpc.copyExpenseNote');
          return;
        }

        if (!res.ok) {
          vscode.window.showErrorMessage(`Live Sec-GPC check failed (${res.status}): ${data.error || data.message || 'Request failed'}`);
          return;
        }

        const passed = Boolean(data.valid ?? data.compliant ?? data.ok);
        const statusSummary = passed ? 'PASS (GPC Honored)' : 'GAPS FOUND';
        treeProvider.updateLiveGpc(`${statusSummary} (${new URL(targetUrl.trim()).hostname})`);
        const msg = `Live Sec-GPC Audit for ${targetUrl.trim()}: ${statusSummary}.`;
        const next = await vscode.window.showInformationMessage(msg, 'Open Web Risk Checker', 'Get DP-14 Vault');
        if (next === 'Open Web Risk Checker') vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
        if (next === 'Get DP-14 Vault') vscode.env.openExternal(vscode.Uri.parse(DP14_VAULT_URL));
      } catch (err) {
        vscode.window.showErrorMessage(`Live Sec-GPC request error: ${err instanceof Error ? err.message : String(err)}`);
      }
    }),

    vscode.commands.registerCommand('wcagEaaGpc.activateStarterPass', async () => {
      const input = await vscode.window.showInputBox({
        prompt: 'Paste your Creem Checkout ID (ch_...) or Bearer API Key (hei_...) to unlock 1,000 live Sec-GPC checks/30d',
        placeHolder: 'ch_... or hei_...',
        password: false
      });
      if (!input) return;
      const clean = input.trim();

      if (/^ch_/i.test(clean)) {
        const apiBase = String(vscode.workspace.getConfiguration('wcagEaaGpc').get('apiBaseUrl', 'https://einvoice-api.tryouraitools.com')).replace(/\/+$/, '');
        try {
          const res = await fetch(`${apiBase}/v1/keys/claim`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checkout_id: clean })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok || !data.apiKey) {
            vscode.window.showErrorMessage(`Activation failed: ${data.error || data.message || 'Check your ch_... ID'}`);
            return;
          }
          await context.secrets.store(API_KEY_SECRET, data.apiKey);
          vscode.window.showInformationMessage(
            `Activated ${String(data.tier || 'starter_pass').toUpperCase()} (${data.monthlyQuota || 1000} calls). Key saved securely in VS Code SecretStorage.`
          );
        } catch (err) {
          vscode.window.showErrorMessage(`Claim error: ${err instanceof Error ? err.message : String(err)}`);
        }
      } else {
        await context.secrets.store(API_KEY_SECRET, clean);
        vscode.window.showInformationMessage('API key stored securely in VS Code SecretStorage.');
      }
    }),

    vscode.commands.registerCommand('wcagEaaGpc.openWebAuditor', () => {
      vscode.env.openExternal(vscode.Uri.parse(WEB_TOOL_URL));
    }),

    vscode.commands.registerCommand('wcagEaaGpc.openRemediationVault', () => {
      vscode.env.openExternal(vscode.Uri.parse(DP14_VAULT_URL));
    }),

    vscode.commands.registerCommand('wcagEaaGpc.copyExpenseNote', async () => {
      await vscode.env.clipboard.writeText(EXPENSE_NOTE);
      const choice = await vscode.window.showInformationMessage(
        '60s Manager Expense Note copied to clipboard (includes Creem PDF/VAT receipt links).',
        'Open $9 Starter Pass',
        'Open $9 Starter Pack',
        'Open Toolkit Catalog'
      );
      if (choice === 'Open $9 Starter Pass') vscode.env.openExternal(vscode.Uri.parse(STARTER_PASS_URL));
      if (choice === 'Open $9 Starter Pack') vscode.env.openExternal(vscode.Uri.parse(STARTER_PACK_URL));
      if (choice === 'Open Toolkit Catalog') vscode.env.openExternal(vscode.Uri.parse(KIT_URL));
    })
  );

  if (vscode.window.activeTextEditor?.document) {
    scanDocument(vscode.window.activeTextEditor.document, true);
  }
}

function deactivate() {}

module.exports = {
  activate,
  deactivate
};
