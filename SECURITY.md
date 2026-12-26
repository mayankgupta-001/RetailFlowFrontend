# Security Policy

## Supported versions

Security fixes are applied to the latest `main` branch. Older branches and forks are not maintained.

## Reporting a vulnerability

**Do not open a public issue for a security problem.**

Use GitHub's private vulnerability reporting:

<https://github.com/mayankgupta-001/RetailFlowFrontend/security/advisories/new>

If that form is unavailable, contact the maintainer privately through GitHub ([@mayankgupta-001](https://github.com/mayankgupta-001)) with enough detail to reproduce the issue.

Please include:

- The affected page, route, commit, or version.
- Steps to reproduce, or a proof-of-concept input.
- The impact you believe the issue has.
- Any suggested fix.
- Relevant console errors, screenshots, or logs with tokens, passwords, and customer data removed.

## Scope

Examples of in-scope reports:

- Cross-site scripting (XSS) or HTML injection in rendered UI, printed receipts or credit notes, WhatsApp message text, barcode label sheets, or other generated HTML.
- Leakage of JWTs or sensitive data through URLs, logs, exported files, or error messages.
- CSV/formula injection or escaping flaws in report exports.
- Open redirect, session handling, or logout flaws in login and `401` handling.
- UI logic that leaks admin-only data or lets a cashier perform admin actions beyond merely hiding or showing controls.
- Exploitable dependency vulnerabilities in the built application.
- Deployment guidance that would expose secrets to the browser (for example, secrets placed in `VITE_` environment variables).

General hardening suggestions (security headers, dependency updates, lint rules) are welcome as normal issues unless they enable a concrete attack.

Backend authorization, stock, checkout, GST validation, and token-signing issues belong to the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) security policy.

> Frontend route guards are not a security boundary. A report that only shows a hidden page or button can be reached by editing a URL, while the backend correctly returns `403`, is not a frontend vulnerability.

## What to expect

Reports are handled on a best-effort basis by the maintainer. Please keep the details private until a fix is released. If you would like credit, say so in the report; otherwise the disclosure stays anonymous.

## Secrets

Never include real JWTs, passwords, API keys, backend secrets, or customer information in a report.

If a token was exposed, sign out or clear the site's browser storage. Changing the backend `JWT_SECRET` invalidates all sessions. If a `.env` file or secret was committed by mistake, rotate the exposed values and remove them from git history.
