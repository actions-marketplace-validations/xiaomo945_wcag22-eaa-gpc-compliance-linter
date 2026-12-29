# Changelog

## 1.0.4 - 2026-12-29

- Aligned live `Sec-GPC` quota copy and README pricing table to unified Track B terms: `2 free calls/day per IP`, `$9` 30-Day Solo Pass (`prod_2yrRHr0OZdowtBmDmryynL`, 1,000 checks, zero auto-renew), and `$49` 90-Day Team Pass (`prod_1CENIyBiLdpYRZkObnGTce`, up to 5 devs, 15,000 shared checks, zero auto-renew).

## 1.0.3 - 2026-12-26

- Upgraded StatusBar click into an interactive WCAG 2.2 / EAA / Sec-GPC Auto-Fix Webview Panel (`createWebviewPanel`) with CSS-blurred remediation diff preview, 1-click live `einvoice-api.tryouraitools.com/v1/validate/sec-gpc` check, `$9` 30d Solo / `$49` 90d Team Pass (`prod_1CENIyBiLdpYRZkObnGTce`), and inline `ch_...` license activation.

## 1.0.2 - 2026-12-26

- Upgraded StatusBar click into an interactive QuickPick with local Markdown remediation preview (`SC 1.1.1`/`2.4.7`/`Sec-GPC`) alongside Creem `$9` Starter Pass and DP-14 Vault options.
- Tightened marketplace metadata (`<=180` char description, 10 focused keywords) and added README preview screenshot banner.

## 1.0.1 - 2026-12-26

- Added lazy `workspaceContains` (`package.json`, `*.html`, `*.liquid`, `next.config.*`) and command triggers for automatic status bar audit on workspace open.
- Added above-the-fold Free vs `$9`/`$39` conversion table with Open VSX UTM attribution and direct `tryouraitools.com` Web Checker link.

## 1.0.0 - 2026-12-26

- Initial release of WCAG 2.2 AA, EU EAA & US GPC Compliance Linter for VS Code, Cursor, Windsurf, and VSCodium.
- Zero-upload local static checks for WCAG 2.2 AA (`SC 1.1.1`, `1.3.1`, `2.1.1`, `2.4.7/2.4.11`, `2.5.8`, `4.1.2`), third-party accessibility overlay risks (`accessiBe`, `UserWay`, `AudioEye`, `EqualWeb`), and US State Privacy `Sec-GPC` (`navigator.globalPrivacyControl`) gaps.
- Added inline remediation CodeLens actions, Quick Fixes, Status Bar counter, and 1-click Manager Expense Note copy.
- Added explicit opt-in Live URL `Sec-GPC` & `/.well-known/gpc.json` verification (3 free checks/day) with 1-step `ch_...` Starter Pass activation.
- Added zero-injection GitHub Action (`action.yml`) and CLI runner (`src/cli.js`).
