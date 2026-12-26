# Issue Guidelines

Anyone is welcome to open an issue - whether you found a bug, want to improve an existing workflow, or have an idea for something new. You do not need to know the codebase or have a fix ready. Clear issues help maintainers reproduce problems and decide what to work on next.

## Where to open an issue

- **Frontend bug, visual glitch, or accessibility problem** - open an issue in this repository using the **Bug report** template.
- **Improvement, idea, or new feature** - open an issue in this repository using the **Feature request** template. Improvements to existing screens and rough ideas are welcome, not just large features.
- **Backend-only problem** (API response, database, server-side auth, GST calculation stored by the server) - open an issue in the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend/issues) repository.
- **Documentation is unclear, outdated, or missing** - open an issue or, if you can, a pull request following [CONTRIBUTING.md](../CONTRIBUTING.md).
- **Security vulnerability** - do **not** open a public issue. Report it privately as described in [SECURITY.md](../SECURITY.md).
- **Not sure which repository it belongs to?** Open the issue here and mention what you observed; the maintainer can redirect it.

## Before you open an issue

1. Search existing issues and pull requests (open and closed) to avoid duplicates. If an existing issue matches, add your details as a comment instead of opening a new one.
2. Check the guides in `docs/`: [Setup](SETUP.md), [Features](FEATURES.md), [Architecture](ARCHITECTURE.md), and [Deployment](DEPLOYMENT.md).
3. Confirm the problem still happens on the latest hosted app or the latest `main` branch.
4. Pick the matching template. Blank issues are disabled so each report includes the details maintainers need.

## Reporting a bug

A good bug report lets someone else reproduce the problem without asking follow-up questions. Include:

- **Title**: a short summary, for example `Receipt preview is blank after applying a scheduled discount`.
- **What happened** and **what you expected to happen**.
- **Steps to reproduce**: the exact route or screen, your role (`ADMIN` or `CASHIER`), and the actions or inputs involved. A minimal reproduction is best.
- **Environment**: browser and version, operating system, device, and whether you used the hosted app at <https://retailflow-frontend-drab.vercel.app> or local development. For local development, include the Node version.
- **Frequency**: always, intermittently, or only on a specific device or browser.
- **Evidence**: console errors, network errors, or screenshots/recordings when useful. Redact sensitive data first.
- **Scope**: one bug per issue.

### Keep secrets and personal data out

Before submitting, remove:

- JWTs, passwords, API keys, and `.env` values.
- Customer names, phone numbers, order details, or other personal data.
- Screenshots or logs that show any of the above.

If you accidentally expose a token or password, sign out or clear the site's browser storage and mention it in the issue. If a backend `JWT_SECRET` was exposed, rotate it.

## Suggesting an improvement or idea

Ideas do not need a full specification. A useful suggestion usually covers:

- **The problem or friction**: what is hard, missing, confusing, or slow today, and who is affected (cashiers, admins, customers, or developers).
- **Your proposed change**: how it should behave, which screens or roles it affects, and any mockups or examples.
- **Alternatives considered**: workarounds or other approaches you thought about.
- **Dependencies**: whether it would need new backend data, endpoints, or permissions. Mention that in the issue so it can be coordinated with the backend.
- **Contribution**: whether you would like to implement it yourself.

Maintainers may refine, split, postpone, or decline ideas depending on scope and priorities. Opening an issue first avoids spending time on a large pull request that conflicts with the project direction.

## After you open an issue

- Respond to clarifying questions and share extra details when you can.
- You are welcome to open a pull request for any issue; read [CONTRIBUTING.md](../CONTRIBUTING.md) first.
- Issues are handled on a best-effort basis. There is no guaranteed response or fix time, so repeated bumps are not necessary.
- Maintainers may label, reassign, close as duplicate, or ask for a smaller reproduction.

## Quick checklist

- [ ] I searched existing issues and pull requests.
- [ ] I picked the bug report or feature request template.
- [ ] I described steps to reproduce and my environment (for bugs).
- [ ] I removed tokens, passwords, and personal data.
- [ ] I checked whether this is a backend or security issue.
