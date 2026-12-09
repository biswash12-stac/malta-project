# Malta project: Claude Code guide

Nepali grocery e-commerce site for a client in Malta. Customers order and pay cash on delivery (COD); the admin manages products and orders.

- `frontend/`: Next.js (App Router, TypeScript). Owned by the frontend developer. Its `AGENTS.md` is rewritten by `next dev`, so a diff there is usually generated, not someone's work. The backend developer has worked in `frontend/` only on the user's explicit requests (the API integration and a UX round, recorded in `FRONTEND_PROGRESS.md`); that is not a standing permission.
- `backend/`: Express 5 + TypeScript, MongoDB/Mongoose (Atlas), Zod, Pino. Images go to Cloudinary as signed direct uploads. Owned by the backend developer.
- `documentV1/`: product, architecture, security and history documents.

Work only in the area the current user owns. Touch the other area only when they explicitly ask.

## Session start

Do these before any new work, and report what you find:

1. Run `git branch --show-current`, `git log --oneline -5` and `git status --short --untracked-files=all`. Sort the changes into committed, uncommitted and untracked, and work out which belong to the current task.
2. Read `backend/PROGRESS.md` → "Where We Are" and "Still To Do". That's the current state and the next tasks. For frontend work, also read `FRONTEND_PROGRESS.md` → "Where We Are", "Test Evidence" and "Still To Do".
3. Read only the other documents the task needs (table below).
4. Where a document and the code disagree, the code and real test runs win. Then say which document is stale.
5. Name the latest unfinished task and recommend the next step. Reuse earlier findings and test evidence recorded in the documents. Re-investigate only when the code has changed since, or when the user asks.

The handoff below is a snapshot. Git and `PROGRESS.md` are the live truth.

## Where each fact lives

Each fact lives in one document. Update that one and link to it from others.

| Document | Owns |
|---|---|
| `backend/PROGRESS.md` | Current state, what's built, next tasks, pending client decisions, Known Limits |
| `FRONTEND_PROGRESS.md` (root, untracked) | Frontend state: integration Phases 1–6, the UX round, page and API status, frontend test evidence, frontend to-dos and decisions |
| `documentV1/memory.md` | Project summary, key decisions with reasons (change log), handoff for a new session |
| `backend/API.md` | API contract: endpoints, response shapes, error codes, data lifecycle. The frontend developer relies on it |
| `documentV1/SECURITY_AUDIT.md` | Security findings and their status (§10), the production-readiness audit (§11) |
| `documentV1/SECURITY_IMPLEMENTATION_PLAN.md` | Approved security plans and their order |
| `documentV1/architecture.md` | Architecture, production configuration, and the launch and operations checklist (§8) |
| `documentV1/rules.md` | Engineering rules: naming, API conventions, security rules, git, definition of done |
| `documentV1/PRD.md`, `SRS.md`, `phases.md` | Agreed scope and phases. New features are change requests |
| `skills.md` (root) | Installed Claude Code plugins and skills. Update it after any install, change or removal |

Documentation files use CRLF line endings. Keep them: after editing, the number of `\r` characters equals the number of lines.

## Engineering rules

Follow `documentV1/rules.md`. On top of it:

- Priorities, in order: security, data integrity, maintainability.
- Controllers stay thin; business logic lives in services. Validate every input with Zod.
- Make focused changes for the task at hand, and leave unrelated working-tree changes exactly as they are.
- Report only evidence you produced: commands you ran and output you read. Say plainly what you didn't verify.
- Ask for explicit approval before every commit, push or merge, and show the staged diff first.
- For a confirmed defect, work test first. Write a failing test, check it fails for the right reason, then make the smallest fix.
- Separate confirmed defects (shown by code or a test) from theoretical risks. Check every review finding against the code before accepting it.

## Testing

Run commands from `backend/`. Tests use in-memory MongoDB and never touch Atlas, Gmail or Cloudinary. Manual local development uses the persistent `malta_dev` database through the `*:local` scripts (`documentV1/architecture.md` §10). Never use plain `npm run dev`, `seed:dev` or `seed:admin` for local work: they load `backend/.env`, which targets Atlas.

- While implementing: run the affected test file (`node --import tsx --test tests/<file>.test.ts`).
- Before proposing a commit: `npm test`, `npm run test:jest`, `npx tsc --noEmit`, `npx prettier --check --end-of-line auto src tests`, `npm run build`, `npm audit --omit=dev`.
- Prettier needs `--end-of-line auto` on Windows. Some files are CRLF in this working copy, and a plain check reports them although CI (Linux) passes.
- For security and concurrency fixes, keep the regression tests, the race tests and a mutation check: temporarily disable the guard, see the test fail, then restore the source byte for byte.
- Verification is never cut to save tokens. Re-run a check only when something it covers has changed.

Frontend (from `frontend/`):
- `npm test` (Node's runner, writes nothing), `npm run lint`, and `npx tsc --noEmit --incremental false`. The flag matters: the `tsconfig` is incremental, and without it tsc writes `tsconfig.tsbuildinfo`.
- `npm run build` rewrites `frontend/.next`. In a read-only task, ask first, or back up `.next` and restore it afterwards.
- The real-backend integration tests (`tests/integration/`) skip unless `API_INTEGRATION_URL` is set. Run them only against an isolated local backend: in-memory MongoDB replica set, real `.env` never loaded, email logged, no Cloudinary or Google.
  - Use `node --test "tests/integration/<file>.test.ts"`, as the header of `auth.integration.test.ts` now says. A bare directory (`node --test tests/integration/`) fails on Node 22.
  - Give each file its own fresh backend: run together, they hit the backend's 10-orders-per-15-minutes limit. Never loosen that limit for tests.
  - The repository has no launcher for this yet (`FRONTEND_PROGRESS.md` → Still To Do).

## Working efficiently

- Start from the documents and the files the task names, and widen only when needed.
- Reuse audits and reviews already recorded in `SECURITY_AUDIT.md` and `PROGRESS.md` instead of repeating them.
- Use subagents and `/code-review` when the user asks for them or a change is ready for review. One review per round of changes is enough.

## Working with the user

Act as a senior engineer and mentor:
- explain important trade-offs in plain language
- work on one task at a time
- give short progress updates, then a clear final summary (what changed, what was verified, what's still open)
- end with a recommended next step, and wait for approval before starting it.

## Handoff (as of 2026-11-21; verify with git first)

**Git state: inspect before any Git operation.**
- `main` at `007911a` (PR #15 merged on 2026-11-18), equal to `origin/main`. **Nothing is committed beyond it, nothing is staged, nothing is deployed.**
- The working tree holds a large body of uncommitted work. It mixes:
  - the frontend API integration (Phases 1–6)
  - the layout fixes and UX round of 2026-11-21
  - frontend tests
  - the CI change (`.github/workflows/ci.yml`: a frontend `npm test` step)
  - `.gitignore` changes (`graphify-out/`, `/seed data/`)
  - documentation edits.

  On 2026-11-21 that was about 49 modified, 6 deleted (the removed demo stores) and 54 untracked files. Don't assume all changes belong to one task.
- **Preserve:**
  - **Stashes:** both stashes (`stash@{0}` "backup before main sync – Nov 18 2026", `stash@{1}` "save uncommitted project changes"): never apply, pop or drop them.
  - **Seed data:** `seed data/ASHOK.ods` (client file, ignored by Git; never commit it).
  - **Leave alone unless asked:**
    - the `frontend/AGENTS.md` change
    - `.archify/`, `.claude/`, `.vscode/`
    - the untracked root reviews (`BACKEND_FRONTEND_GAP_ANALYSIS.md`, `UX_REVIEW.md`, `skills.md`)
    - `FRONTEND_PROGRESS.md`, which is maintained, so update it, don't discard it.
- **Never** stash, reset, clean, restore, checkout over or switch branches in a way that could drop this work. To commit, first create a feature branch from the current tree (the uncommitted changes carry over), split the work into focused commits, and show each staged diff for the user's approval.

**Architecture and boundaries:**
- **Contract:** the frontend talks to the backend only through the contract in `backend/API.md`. Don't change a contract for frontend convenience, and don't weaken backend security, authorization, data integrity or business rules to make a frontend task easier. A needed contract change is proposed first and approved by the user (as with `onSale`).
- **Browser calls:** `frontend/lib/api/client.ts` (`apiFetch`) talks only to `NEXT_PUBLIC_API_URL` under `/api/v1`, with `credentials: "include"`.
  - Sessions are httpOnly cookies set by the backend; the frontend never stores tokens or passwords.
  - On a 401 it does one shared refresh, then one retry.
- **Server-side reads:** `lib/api/server-request.ts`/`server.ts` do GET only, forward only `access_token` (never the refresh cookie) and refuse redirects. Writes always go from the browser, so the backend's Origin check applies. `serverApiGet` is not used by any page yet.
- **The backend is the authority** for prices, the €20 minimum, the delivery fee (€5 below €30, free from €30), stock, roles and order status transitions.
  - Checkout sends only `{ productId, qty }` and the delivery fields, with one `Idempotency-Key` per checkout.
  - The cart and wishlist are browser snapshots; prices shown there are previews.
  - The admin layout only hides admin pages; the backend enforces the role on every admin route.
- **Local frontend/backend:** same site (`localhost`), because the cookies are `SameSite`. Frontend `http://localhost:3000`, API `http://localhost:4000` (or the port in use), `CLIENT_URL` equal to the frontend origin. Don't weaken CORS, cookies or the Origin check to make a local setup work.

**Current status:**
- **Earlier backend milestones, still valid:**
  - [PR #14](https://github.com/biswash12-stac/malta-project/pull/14) was merged on 2026-11-16 as `4f4f260`. It brought `34e2afb` (upload lifecycle, security fixes, dev seed), `e18e27a` (A-01, 2FA guess window), `deba14c` (Jest fixture fix) and docs (`97be2be`, `ba2502d`).
  - CI passed on `main` at `4f4f260` (run `43933301126`). To reproduce CI's backend Jest locally, run Jest with `DOTENV_CONFIG_PATH=/nonexistent/.env`.
  - A-01 is done except the separate test-client timeout task (`PROGRESS.md` → Still To Do → A-01 follow-up).
- **Frontend integration Phases 1–6** (auth with 2FA and password reset, catalogue, cart, checkout, wishlist, My Orders, admin, signed Cloudinary upload): done and uncommitted, awaiting the frontend developer's review. Details in `FRONTEND_PROGRESS.md`. Not every page is integrated:
  - `/admin/user` is a placeholder (Q6)
  - the profile-edit and password-change forms are unavailable (no endpoints, Q3/Q4)
  - `serverApiGet` (server-side reads) is built but unused.
- **Layout fixes and UX round (2026-11-21, user-authorized while the frontend developer was away):**
  - admin page padding
  - catalogue overflow
  - mobile menu and header
  - hero carousel
  - one-line pager (`lib/pagination.ts`)
  - focus-visible ring
  - admin drawer out of the Tab order when closed
  - Clear Cart confirmation
  - register password feedback.

  Same visual style; no API or business-rule change.
- **MVP integration completion (2026-11-21, user-authorized, uncommitted):** every MVP backend route was confirmed wired to the UI (`POST /auth/google` stays blocked by a client decision).
  - Category lists now read every page (`collectAllPages` in `lib/pagination.ts`).
  - Login and session expiry return to the right page (`loginPath` and `postLoginPath` in `lib/navigation.ts`): admins only to `/admin…` pages, customers never to them.
  - The integration-test instructions are corrected.
  - No backend or contract change. Details in `FRONTEND_PROGRESS.md` → MVP Integration Completion.
- **Frontend quality review and stabilization (2026-11-21, latest, user-authorized, uncommitted):** a whole-diff `/code-review` (10 findings) and targeted reviews; 8 fixes, among them two regressions from the MVP phase (`collectAllPages` truncating at its cap; logout keeping `?next=`). No backend or contract change. Details in `FRONTEND_PROGRESS.md` → Frontend Quality Review.
- **Test evidence** (the single source is `FRONTEND_PROGRESS.md` → Test Evidence). On the final code of the quality review:
  - 79/79 unit tests, tsc and lint (0 errors, 13 warnings)
  - the Turbopack build
  - **31/31** real-backend integration tests, each file on its own fresh isolated backend
  - a full browser regression: 47 workflow checks and 26 page and screen-size views (first recorded as "63", which wrongly added part of the views).
- **Local development run (2026-11-21):** the site was run with `next dev` on `http://localhost:3000` against the backend on `http://localhost:4100`, using a temporary in-memory MongoDB. `backend/.env` points at Atlas, so it was not used. The same 47 workflow checks, 10 session and credential checks and 26 views pass; network was only localhost. `next dev` rewrites `frontend/AGENTS.md` at start: restore it afterwards. Details in `FRONTEND_PROGRESS.md` → Local Development Run.
- **MVP repair and UI/UX (2026-11-21, latest, owner request, uncommitted):**
  - **Backend (approved):** `GET /products?onSale=true` and prefix search ("re" finds Red Bull), test-first. The contract is in `backend/API.md`.
  - **Frontend:**
    - Offers moved from the navbar to a home page section; `/offers` redirects to `/#offers`.
    - Live search: keyboard, error and screen-reader support.
    - Dark-mode invisible-text bug removed; contrast classes fixed in 34 files and the shared CSS.
  - **Password reset:** no code defect (as found on 2026-11-21). Local development email can use Mailpit or the configured Gmail SMTP environment. Gmail SMTP connectivity has been verified; see backend/PROGRESS.md for the password-reset test status and limitations.
  - **Verified:** backend 237/237, Jest 32/32, tsc, Prettier, build, audit; frontend 84/84, tsc, lint.
  - **Not run:** the browser checks, the frontend build and the integration tests. The local stack was stopped for low memory, and the owner chose not to restart it yet.
  - Details in `FRONTEND_PROGRESS.md` → MVP Repair and UI/UX.

  **Not done:** a real Cloudinary upload. The harness lives outside the repository.

**Open risks and dependencies:**
- **A-04 (backend, Low):** delivery-date and "mark paid" updates run outside a transaction, so a concurrent cancel can leave a stale history entry and a double click logs payment twice (`SECURITY_AUDIT.md` §11). Plan ready (transactions, as status changes already use); needs approval. The admin page's confirmation and one-change-at-a-time only reduce accidental double clicks; the fix belongs in the backend.
- **A-07 (backend):** `npm run seed:dev` checks only `NODE_ENV`, not which database it writes to. Plan ready: confirm the target database; needs approval. Never run seed scripts against anything but a verified local or temporary database. No frontend involvement.
- **Offers:** built (2026-11-21). The first hero slide still claims "Up to 30% offer" with no data behind it (today's offers are 11–13%): client content, flagged.
- **`backend/API.md`** doesn't yet mention the 60-second wait between 2FA codes. That belongs with the planned 2FA API feedback.

**Client decisions still open (not done):**
- the brand name ("Bazaar" or "Malta")
- the font (Geist is loaded, Arial renders)
- the 8 footer links to pages that don't exist
- the made-up testimonials and category counts, and the placeholder footer contacts
- whether to add a custom 404 page (not approved, so not an implementation task yet)
- written design approval (none recorded)
- which price offers cross out: today the regular `price`, while the EU Omnibus rule points to the 30-day lowest price (`priorLowestPrice`, already returned by the API). Legal check advised; the frontend change is small once decided
- whether to hide the profile fields that can't be saved yet (Q3)
- customer 2FA
- Q3, Q4, Q6 and Q7
- the production operations checklist (`PROGRESS.md`, `architecture.md` §8).

Before any deploy, check whether the hosting services deploy from `main` automatically (not checked yet).

**Next, in order, each needing approval:**
1. When the owner allows a restart (memory permitting): browser-verify the MVP repair and UI/UX phase, including a rendered contrast scan in light and dark mode, plus the frontend build and the integration tests.
2. The frontend developer reviews the uncommitted work. Then commit on a feature branch in focused commits, showing the user each staged diff, after agreeing on an integration-test launcher.
3. The A-07 and A-04 plans.
4. The 2FA API feedback (agree the JSON with the frontend developer first).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- `graphify-out/` has never been committed. The working tree's uncommitted `.gitignore` change ignores it, so `graph.json` is a local index. Don't stage or commit it unless the team decides to track it. If it is ever tracked, `graph.json` is rewritten whole on every build, so a large diff to it is expected; don't flag that as churn or suggest skipping the graph rebuild or its hooks.
