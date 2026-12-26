# Contributing to RetailFlow Frontend

Thanks for taking the time to contribute. This project follows a small, conventional workflow: discuss larger changes first, keep pull requests focused, and make sure the production build passes.

## Before you start

- Search existing issues and pull requests before opening a new one, and read the [issue guidelines](docs/ISSUES.md) for what to include in bug reports, improvements, and ideas.
- For significant UI or behavior changes, open an issue first so the approach can be agreed on.
- Small fixes, styling polish, documentation updates, and clearly scoped bug fixes can go straight to a pull request.
- Security problems must not be reported publicly - see [SECURITY.md](SECURITY.md).
- Feature and architecture details are in [docs/FEATURES.md](docs/FEATURES.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Development setup

See [docs/SETUP.md](docs/SETUP.md) for prerequisites, environment variables, and running the app.

In short:

```bash
npm install
cp .env.example .env      # then edit VITE_API_BASE_URL if needed
npm run dev
```

You also need the [RetailFlow Backend](https://github.com/mayankgupta-001/RetailFlowBackend) running locally or a deployed API URL. Sign in with the backend's seeded admin account or an admin-created user.

## Branches and commits

Use a short, descriptive branch name:

| Prefix | Use |
|---|---|
| `feat/` | New behavior or UI |
| `fix/` | Bug fixes |
| `perf/` | Performance work |
| `refactor/` | Internal restructuring with no behavior change |
| `docs/` | Documentation only |
| `chore/` | Tooling, dependencies, housekeeping |

Example: `feat/product-search-improvements`.

Write commits in the imperative mood, optionally with a scope:

```text
feat(checkout): support camera scanning during checkout
fix(receipts): show rate-wise GST summary on printed receipts
docs: split README into focused guides
chore(deps): update lucide-react
```

Explain **why** in the body when the change is not obvious.

## Code guidelines

- The backend is the authority for authentication, roles, pricing, stock, discounts, return approval, and numbering. Do not duplicate business rules that can drift; when the UI mirrors GST or margin math for display or exports, keep it aligned with the backend `GstCalculator` (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).
- Send all API requests through `src/api.ts` and keep shared request/response types in `src/types.ts`.
- Put reusable formatting and calculation helpers in `src/utils/` instead of duplicating logic in pages.
- Prefer existing components, Tailwind utility classes, and design tokens over one-off styles.
- Handle loading, error, and empty states using the existing patterns (`EmptyState`, toasts, confirm dialogs).
- Preserve accessibility and keyboard workflows: labeled inputs, `aria-label` on icon-only buttons, focus handling, and checkout shortcuts (`F2`, `F4`, `Escape`).
- Never commit `.env`, secrets, credentials, or generated output such as `dist/` or `node_modules/`.
- Update the relevant doc under `docs/` when behavior, setup, or deployment changes.

## Checks

Before opening a pull request, run:

```bash
npm run build
npm run lint
```

`npm run build` (TypeScript project build plus the Vite production bundle) must pass. `npm run lint` currently reports some pre-existing findings in untouched files; do not add new findings, and avoid fixing unrelated files in the same pull request.

There is no automated frontend test suite yet. In the pull request, describe the manual checks you performed, for example:

- Admin and cashier sign-in and route access.
- Checkout with barcode entry or camera scan, discount application, and receipt printing.
- Returns request and admin approval or rejection.
- Report ranges and CSV downloads.
- Responsive layout and keyboard flows for UI changes.

## Pull requests

- Keep the pull request focused on one problem.
- Fill in the pull request template: what changed, why, how it was tested, and any screenshots, environment-variable, backend, or deployment notes.
- Include screenshots or short recordings for visible UI changes.
- Make sure the production build passes before requesting review.
- Do not force-push a branch that others are reviewing unless asked to.
- The maintainer makes the final merge decision.

## License

By contributing, you agree that your contribution is distributed under the repository's [MIT License](LICENSE).
