'use strict';

const vscode = require('vscode');
const { auditDocument } = require('./linter');

const WEB_TOOL_URL = 'https://tryouraitools.com/tools/wcag-overlay-risk-gpc-speed-checker/?utm_source=openvsx&utm_medium=ext&utm_campaign=wcag_eaa_gpc';
const KIT_URL = 'https://tryouraitools.com/kit/?utm_source=openvsx&utm_medium=ext&utm_campaign=wcag_eaa_gpc';
const DP14_VAULT_URL = 'https://www.creem.io/product/prod_6hElfFz23ep6kLqpktwaxE?discount_code=EARLY2027';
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
      : 'Verify Live URL Sec-GPC & gpc.json (3 Free/Day)';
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
          title: `$(shield) Verify Live Sec-GPC & gpc.json (3 Free/Day)`,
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
      if (res.summary.total > 0) {
        const pick = await vscode.window.showQuickPick(
          [
            {
              label: '$(eye) Preview WCAG 2.2 / EAA / Sec-GPC Remediation (.md)',
              description: `${res.summary.critical} Critical, ${res.summary.high} High, ${res.summary.warn} Warn in active file`,
              action: 'preview',
            },
            {
              label: '$(globe) Verify Live URL Sec-GPC & /.well-known/gpc.json (3 Free/Day)',
              description: 'Check live HTTP opt-out headers on tryouraitools.com',
              action: 'live',
            },
            {
              label: '$(pass) 30-Day Compliance API Pass - $9 (Creem PDF/VAT Receipt)',
              description: '1,000 live Sec-GPC & E-Invoice checks (no auto-renew)',
              url: STARTER_PASS_URL,
            },
            {
              label: '$(shield) 2027 ADA/WCAG & GPC Remediation Vault ($39, 40% off EARLY2027)',
              description: 'Drop-in source-code fixes + 2027 Starter Pack ($9)',
              url: DP14_VAULT_URL,
            },
            {
              label: '$(note) Copy 60s Manager Expense Note (PDF/VAT Receipt)',
              description: 'Company card reimbursement wording',
              action: 'expense',
            },
          ],
          { placeHolder: `WCAG 2.2 / EAA / GPC: ${res.summary.total} issue(s) found - Choose fix or toolkit` },
        );
        if (pick?.action === 'preview') {
          const lines = (res.findings || []).slice(0, 20).map(
            (f) => `- **[${f.severity || 'WARN'}]** \`${f.rule || 'WCAG/GPC'}\` (Line ${(f.line || 0) + 1}): ${f.message || f.detail || 'Remediation required'}`,
          );
          const content = [
            '# WCAG 2.2 AA, EU EAA & Sec-GPC Remediation Preview',
            '',
            `**File**: \`${vscode.workspace.asRelativePath(editor.document.uri)}\``,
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
        } else if (pick?.action === 'live') {
          await vscode.commands.executeCommand('wcagEaaGpc.checkLiveSecGpc');
        } else if (pick?.action === 'expense') {
          await vscode.commands.executeCommand('wcagEaaGpc.copyExpenseNote');
        } else if (pick?.url) {
          vscode.env.openExternal(vscode.Uri.parse(pick.url));
        }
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
        prompt: 'Enter a public HTTPS URL to audit live Sec-GPC: 1 headers & /.well-known/gpc.json (only the URL is sent; 3 free/day)',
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
            'Free daily live Sec-GPC limit reached (3/day). Unlock 1,000 live checks for 30 days with the $9 Starter Pass (instant PDF/VAT receipt, no auto-renew).',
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
