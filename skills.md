# Claude Code Skills and Plugins

Last checked: 2026-11-22 for `find-skills` and `unslop-ui` (`~/.claude/skills`, `~/.agents/.skill-lock.json`), 2026-11-16 for the Strix skill (`~/.claude/skills`), and 2026-11-13 for everything else, with `claude plugin list`, `claude plugin marketplace list`, `claude mcp list`, `~/.claude/plugins/installed_plugins.json` and each plugin's own files.

This file lists the Claude Code plugins and skills used on this project. Entries are never deleted: when something is removed, its status changes to **Removed**.

**Scope:**
- **Project**: installed only for this folder, and turned on in `.claude/settings.json`.
- **User**: installed for this computer's account, so it works in every project, this one included.

## At a Glance

| Name | Type | Scope | Version | Status |
| --- | --- | --- | --- | --- |
| `superpowers` | Plugin (15 skills, 1 hook) | Project | 7.0.2 | Installed, enabled |
| `code-review` | Plugin (1 command) | Project | 1.0.1 | Installed, enabled |
| `andrej-karpathy-skills` | Plugin (1 skill) | Project | 1.0.0 | Installed, enabled |
| `mattpocock-skills` | Plugin (27 skills) | User | 1.3.1 | Installed, enabled |
| `ponytail` | Plugin (6 skills, hooks) | Project | 5.3.3 | Installed, **disabled** |
| `claude-seo` | Plugin (29 skills, 20 agents) | Project | 2.7.1 | Installed, enabled; runtime and Chromium ready |
| `caveman` | Plugin (1 skill) | User, synced from claude.ai | 1.1.2 | Loaded |
| `hallmark` | Skill | User | 2.0.0 | Installed |
| `archify` | Skill | User | 3.2.0 | Installed |
| `penetration-testing-with-strix` | Skill | User | upstream `HEAD`, 2026-11-16 | Installed; Strix CLI and Docker not installed |
| `find-skills` | Skill | User | upstream commit `57217cf`, 2026-11-22 | Installed |
| `unslop-ui` | Skill | User | 1.0.1, upstream commit `bf70916` | Installed |
| `vibe-breakpoint` | Skill | User | upstream `HEAD`, 2026-12-01 | Installed; Docker not installed, and MongoDB is not supported |
| MCP servers | MCP | — | — | None configured |

## Project Plugins

### superpowers

- **Type:** Plugin with 15 skills and one `SessionStart` hook
- **Purpose:** A library of working methods for test-first development, debugging, planning, code review and finishing a branch.
- **Source:** `claude-plugins-official` marketplace. Repository: [obra/superpowers](https://github.com/obra/superpowers). Author: Jesse Vincent. MIT licence.
- **Status:** Installed and enabled on 2026-11-13
- **Note:** Its hook runs at each session start, clear and compact, and loads the `using-superpowers` skill. That skill tells Claude to look for a matching skill before every reply.

| Skill | When to use it |
| --- | --- |
| `superpowers:brainstorming` | Before building a new feature or planning anything new |
| `superpowers:writing-plans` | You have a spec for a task with several steps, and no code yet |
| `superpowers:executing-plans` | Carrying out a written plan in the current session |
| `superpowers:subagent-driven-development` | Carrying out a plan whose tasks don't depend on each other |
| `superpowers:dispatching-parallel-agents` | Two or more tasks that share no state |
| `superpowers:test-driven-development` | Before writing the code for a feature or bug fix |
| `superpowers:systematic-debugging` | A bug, a failing test or unexpected behaviour, before proposing a fix |
| `superpowers:verification-before-completion` | Before saying work is done or passing, or before committing or opening a PR |
| `superpowers:requesting-code-review` | After finishing a task or major feature, or before merging |
| `superpowers:receiving-code-review` | Before acting on review feedback |
| `superpowers:finishing-a-development-branch` | The work is done, tests pass, and you need to decide how to merge it |
| `superpowers:using-git-worktrees` | Starting feature work that should be kept separate from the current folder |
| `superpowers:using-superpowers` | Loaded by the hook at session start |
| `superpowers:writing-skills` | Creating or editing a skill |
| `superpowers:diagnosing-superpowers` | Finding out why a superpowers session went wrong |

**How to use:** Type `/superpowers:<skill>`, for example `/superpowers:writing-plans`. Claude may also pick these skills itself.

### code-review

- **Type:** Plugin with one slash command
- **Purpose:** Reviews a GitHub pull request using several agents, each scoring how confident it is. It reads the PR with `gh`, and it can post comments on the PR.
- **When to use:** Reviewing your friend's frontend PRs, or your own PRs before merging.
- **How to use:** `/code-review:code-review`, followed by the PR.
- **Source:** `claude-plugins-official` marketplace ([anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official)). Author: Anthropic.
- **Status:** Installed and enabled on 2026-11-13
- **Unknown:** whether it posts comments every time or only when asked. Check before running it on a PR.

### andrej-karpathy-skills

- **Type:** Plugin with one skill, `andrej-karpathy-skills:karpathy-guidelines`
- **Purpose:** Rules to avoid common AI coding mistakes: state assumptions, write the least code that solves the problem, change only what's needed, and set a success check that can be verified.
- **When to use:** When writing, reviewing or refactoring code.
- **How to use:** `/andrej-karpathy-skills:karpathy-guidelines`. Claude may also pick it itself.
- **Source:** `karpathy-skills` marketplace, from GitHub [multica-ai/andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills). The plugin's listed author is forrestchang. MIT licence.
- **Status:** Installed and enabled on 2026-11-13

### claude-seo

- **Type:** Plugin with 29 skills (`claude-seo:seo` and its sub-skills such as `seo-audit`, `seo-technical`, `seo-schema`, `seo-sitemap`, `seo-ecommerce`) and 20 agents
- **Purpose:** SEO analysis: site audits, technical SEO, structured data, sitemaps, images, Core Web Vitals, content quality and AI-search readiness.
- **When to use:** Before launch and after changes, to audit the shop's SEO. Run against `http://localhost:3000` locally, or the live site once deployed.
- **How to use:** `/claude-seo:seo <command> <url>`, for example `/claude-seo:seo audit http://localhost:3000`. `/claude-seo:seo doctor` checks the runtime.
- **Source:** `agricidaniel-claude-seo` marketplace, from GitHub [AgriciDaniel/claude-seo](https://github.com/AgriciDaniel/claude-seo).
- **Status:** Installed and enabled on 2026-12-01 by you. `/seo setup` created its isolated Python 3.13 runtime and installed Chromium; `doctor` reports ready with no problems. Some commands use paid APIs (DataForSEO, Moz) only if you add their keys.

### ponytail

- **Type:** Plugin with 6 skills, 6 commands and hooks
- **Purpose:** "Lazy senior dev" mode: makes Claude pick the smallest change that fully solves the task, with no extras nobody asked for. Also has repo audits and change reviews.
- **Source:** `ponytail` marketplace, from GitHub [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail). MIT licence.
- **Status:** Installed for this project on 2026-11-06, but **disabled**: it isn't turned on in `.claude/settings.json`.
- **Note:** Its user settings have the `ledger` option on. When ponytail is enabled, it writes a row about each task (cost, turns, tokens) to `~/.config/ponytail/band/<project>.csv` after every turn. No webhook is set, so nothing is sent off this computer.

| Skill | What it does |
| --- | --- |
| `ponytail` | Smallest-change coding mode, with lite, full and ultra levels |
| `ponytail-audit` | Reports on the quality of the whole repo and changes nothing |
| `ponytail-review` | Reviews the quality of one change |
| `ponytail-debt` | Lists the `shortcut:` comments in the code |
| `ponytail-gain` | Shows ponytail's benchmark savings |
| `ponytail-help` | Quick reference |

## User Plugins and Skills

These work in every project. They're listed here because they're available in this one.

### mattpocock-skills

- **Type:** Plugin with 27 skills
- **Purpose:** Engineering skills for testing, debugging, design, review, specs, tickets and planning.
- **Source:** `claude-plugins-official` marketplace. Repository: [mattpocock/skills](https://github.com/mattpocock/skills). Author: Matt Pocock. MIT licence.
- **Status:** Installed and enabled on 2026-11-13, at user scope
- **How to use:** Type `/mattpocock-skills:<skill>`. Claude can also pick the skills marked "Claude or you". Skills marked "You only" run only when you type them.

The most useful skills for the backend:

| Skill | Who can start it | When to use it |
| --- | --- | --- |
| `tdd` | Claude or you | Building or fixing something test-first |
| `diagnosing-bugs` | Claude or you | Hard bugs and slow code |
| `code-review` | Claude or you | Reviews changes since a commit or branch against the repo's standards and its spec |
| `pr` | Claude or you | Writing a PR description |
| `codebase-design` | Claude or you | Designing a module's interface |
| `domain-modeling` | Claude or you | Naming things, a `GLOSSARY.md` or architecture decision records |
| `research` | Claude or you | Researching a question from primary sources into a Markdown file |
| `prototype` | Claude or you | A throwaway prototype to answer a design question |
| `wizard` | Claude or you | A step-by-step script for manual steps such as credentials or hosting setup |
| `grilling` | Claude or you | Testing a plan with hard questions |
| `writing-for-agents` | Claude or you | Editing skills, `CLAUDE.md` or `AGENTS.md` |
| `grill-me`, `grill-with-docs` | You only | A hard-question interview about a plan, and `grill-with-docs` also writes docs |
| `to-spec`, `to-tickets`, `implement`, `implement-spec`, `wayfinder`, `triage` | You only | Specs, tickets and the issue tracker. Run `setup-matt-pocock-skills` once first |
| `improve-codebase-architecture`, `retro`, `handoff`, `teach`, `to-questionnaire`, `wait-what`, `ask-matt` | You only | Architecture report, retrospective, handoff note, teaching, questionnaire, re-explaining, choosing a skill |
| `setup-matt-pocock-skills` | You only | Run once per repo to set up the issue tracker and doc layout (not done yet) |

### caveman

- **Type:** Plugin with one skill, `caveman:caveman`
- **Purpose:** Makes replies short and simple.
- **When to use:** Only when you ask for "caveman mode".
- **Source:** Synced from your claude.ai account. Repository: [akramsystems/caveman](https://github.com/akramsystems/caveman).
- **Status:** Loaded

### hallmark

- **Type:** Skill in `~/.claude/skills/hallmark`
- **Purpose:** Designs new websites and pages.
- **Relevance:** Mainly frontend. Its `audit` checklist was used on 2026-11-13 for the read-only review in `UX_REVIEW.md`. Its build and redesign steps weren't used, because the frontend belongs to the frontend developer.
- **Source:** Unknown
- **Status:** Installed

### archify

- **Type:** Skill in `~/.claude/skills/archify` (203 files, copied in, with no npm dependencies)
- **Purpose:** Makes checked diagrams as standalone HTML pages, in dark and light themes, exportable as image, SVG or WebM. It covers architecture, workflow, sequence, data flow, lifecycle and state, ERD, class, tree, timeline and waterfall diagrams. It takes plain requirements or Mermaid, and can read the repository so a diagram matches the actual code. It also turns an answer into a one-page explainer. Its description says it's not for dashboards.
- **When to use it:** diagrams of this project, for example:
  - the order and checkout flow (sequence)
  - the order status path, `pending` → `delivered` or `cancelled` (lifecycle)
  - the MongoDB models (ERD)
  - the browser → API → Atlas and Cloudinary setup (architecture)
  - the upload and image-check flow (workflow).

  Also for one-page explainers to share with the frontend developer or the client.
- **How to use:** `/archify`, or ask for a diagram or an explainer page. Claude may also pick it itself.
- **Source:** `https://archify.si`, installed with `npx skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes`. Repository: [tt-a1i/archify](https://github.com/tt-a1i/archify). Apache-2.0 licence.
- **Status:** Installed on 2026-11-13, at user scope (all projects)
- **Notes:**
  - It runs its own Node scripts (`bin/`, `scripts/`) with the agent's full permissions.
  - `skill-release.json` points to an update manifest at `tt-a1i.github.io`, so the skill may check online for updates.
  - It requires Node 18 or later. The `skills` installer itself asks for Node 22.20 or later; it worked on 22.13.1 with a warning.

### penetration-testing-with-strix

- **Type:** Skill in `~/.claude/skills/penetration-testing-with-strix` (one `SKILL.md`, copied in, no scripts)
- **Purpose:** Instructions for running a Strix pentest. Strix's AI agents try real exploits against a web app, API, repo, URL, domain or IP, and report only findings they can prove with a proof-of-concept. It runs either self-hosted (open-source CLI in a Docker sandbox, with your own LLM key) or on the managed app.strix.ai cloud.
- **When to use it:** An authorised pentest of this project's own API or code, for example a staging deployment before launch. Only targets you own or are authorised to test.
- **How to use:** `/penetration-testing-with-strix`, or ask for a pentest. Claude may also pick it itself.
- **Source:** GitHub [usestrix/strix](https://github.com/usestrix/strix), `skills/penetration-testing-with-strix`. Apache-2.0 licence. Installed with `npx skills add usestrix/strix --skill penetration-testing-with-strix -a claude-code -g -y`, after a `--list` check and a read of its `SKILL.md`. The installed file matched upstream.
- **Status:** Installed on 2026-11-16, at user scope (all projects)
- **Notes:**
  - It can't run yet: neither the `strix` CLI nor Docker is installed on this computer (checked 2026-11-16). The skill's install command is `curl -sSL https://strix.ai/install | bash` or `pipx install strix-agent`. Review that before running it.
  - The installer's own risk ratings for this skill were Gen "High Risk", Socket "1 alert" and Snyk "Med" (details at `https://skills.sh/usestrix/strix`). The `SKILL.md` itself only contains instructions and commands.
  - The self-hosted CLI needs an LLM key (`STRIX_LLM`, `LLM_API_KEY`), and a scan costs LLM tokens. Always set `--max-budget`.
  - It mounts a local target folder **writable** into the sandbox, so point it at a clean checkout, never the working copy.
  - The cloud path uploads source (`strix cloud scans start --source .`) and can buy credits (`strix cloud billing topup`). Neither happens without your explicit approval, because the project's code would leave this computer and it costs money.
  - It mentions related Strix skills (`managed-pentesting-with-strix`, `fix-security-vulnerabilities-with-strix`, `ci-security-scanning-with-strix`). They aren't installed.

### find-skills

- **Type:** Skill in `~/.claude/skills/find-skills` (one `SKILL.md`, 141 lines, copied in, no scripts or hooks)
- **Purpose:** Helps find and install skills from the open agent-skills ecosystem. It searches with `npx skills find <query>`, checks the leaderboard at `https://skills.sh`, and judges a skill by its install count, source and GitHub stars before suggesting it.
- **When to use it:** You ask "is there a skill for X" or "find a skill for X", or want a capability this project's skills don't cover.
- **How to use:** `/find-skills`, or ask for a skill. Claude may also pick it itself.
- **Source:** GitHub [vercel-labs/skills](https://github.com/vercel-labs/skills), `skills/find-skills/SKILL.md`, commit `57217cf`. Installed with `npx skills add vercel-labs/skills --skill find-skills -g -a claude-code` (skills CLI 1.9.0). The installer also recorded it in `~/.agents/.skill-lock.json`.
- **Status:** Installed on 2026-11-22, at user scope (all projects)
- **Notes:**
  - The installer's own risk ratings were Gen "Safe", Socket "0 alerts" and Snyk "Med Risk" (details at `https://skills.sh/vercel-labs/skills`). The `SKILL.md` was read after the install: it only contains instructions and commands.
  - Its Step 6 tells the agent it may install a skill itself with `npx skills add <owner/repo@skill> -g -y`, where `-y` skips the confirmation. On this project, installing anything still needs your approval first, and every install is recorded here.
  - Searching (`npx skills find`) contacts the skills.sh registry and downloads the `skills` CLI through `npx`.

### unslop-ui

- **Type:** Skill in `~/.claude/skills/unslop-ui` (`SKILL.md` and three reference files, copied in, no scripts or hooks)
- **Purpose:** Removes AI-generated tells from a screen's visible copy and decoration:
  - eyebrow labels, decorative numbering, reflex subtitles and text that narrates the UI
  - badges and status dots with no real state, decorative icons and edge accent stripes
  - arrows on links and generic link text such as "Learn more"
  - chart clutter, and AI writing patterns such as em dashes and "seamless".

  With `--surface` it also covers gradients, off-scale spacing, heavy weights, motion and edge alignment. With `--plan` it only proposes changes and waits.
- **When to use it:** A screen that looks AI-made or generic, or as a final pass after building or restyling one. Not for layout redesigns, new features or logic.
- **How to use:** `/unslop-ui`, optionally with `--plan` or `--surface`, or ask to clean up or "unslop" a page. Claude may also pick it itself.
- **Source:** GitHub [felipebasurto/unslop-ui](https://github.com/felipebasurto/unslop-ui), `skills/unslop-ui`, commit `bf70916`. MIT licence. You installed it on 2026-11-22 with `npx skills add felipebasurto/unslop-ui --skill unslop-ui -g -a claude-code`. The installed files match that commit; only their line endings differ (CRLF).
- **Status:** Installed on 2026-11-22, at user scope (all projects)
- **Notes:**
  - The installer's own risk ratings were Gen "Safe", Socket "0 alerts" and Snyk "Low Risk" (details at `https://skills.sh/felipebasurto/unslop-ui`).
  - Its guardrails fit this project: it changes only visible text and decoration (not logic, data or links), and it lists claims it can't verify, such as testimonials and ratings, as tasks instead of deleting them.
  - It reads an optional `.unslop-ui/taste.md` in the project as the owner's list of bans and keeps. None exists here.
  - The writing rules it applies come from the prose `unslop` skill in [cursor/plugins](https://github.com/cursor/plugins). The two most-installed skills named "unslop" (`cursor/plugins` and `theclaymethod/unslop`) are for prose, not UI, and aren't installed.

### vibe-breakpoint

- **Type:** Skill (`/vibe-breakpoint`)
- **Purpose:** Load-tests a web app to find how many users it can handle before it slows down or fails, and which database queries get slower as data grows (N+1 queries, missing indexes, unbounded fetches).
- **How it works:** copies the project to a temporary folder, builds it in Docker and runs it on an offline Docker network with a throwaway database, a mock for outside services and k6 for load. It writes only to `.vibe-breakpoint/` in the project, never reads `.env` values, never connects to the real database, and asks for consent before every run.
- **Fit for this project:** limited. It needs **Docker**, which isn't installed here, and its throwaway database is **Postgres** only (it recognises Prisma, Drizzle, knex, pg and similar), while this backend uses **MongoDB/Mongoose**. Without Docker it falls back to a code-reading report with no measured numbers.
- **Source:** GitHub [globalmpc/vibe-breakpoint](https://github.com/globalmpc/vibe-breakpoint), via `npx skills add`. The repository's second skill, `phase` (its authors' own development workflow), was not installed.
- **Status:** Installed at user scope (`~/.claude/skills/vibe-breakpoint`) on 2026-12-01 by you, after a `--list` check. Its `SKILL.md` was read after the install, and its script was checked: it only contacts local addresses and the Docker containers it starts.

## Overlapping Skills

- **Code review:** four options do this. Built-in `/code-review` reviews the current changes for bugs and has effort levels. `/code-review:code-review` reviews a GitHub PR. `/mattpocock-skills:code-review` checks the repo's standards and its spec. `superpowers:requesting-code-review` is the review step in the superpowers workflow.
- **Test-first development:** `superpowers:test-driven-development` and `mattpocock-skills:tdd`.
- **Debugging:** `superpowers:systematic-debugging` and `mattpocock-skills:diagnosing-bugs`.
- **Security review:** built-in `/security-review` reviews the pending changes as code. `penetration-testing-with-strix` attacks a running app or a repo and proves what it finds. The audits in `documentV1/SECURITY_AUDIT.md` were done by reading and testing the code.

## Not Part of This Project

These are installed for another project (`Desktop\flow\Flowproject`), so they aren't documented here:
- `diagram-design@diagram-design`
- `ui-ux-pro-max@ui-ux-pro-max-skill`

The built-in skills that come with Claude Code (`/simplify`, `/security-review`, `/init`, `/run` and others), and the `anthropic-skills` file skills synced from claude.ai (docx, pdf, xlsx and others), aren't listed either, because they come with Claude Code and the claude.ai account.

## Marketplaces

| Marketplace | Source |
| --- | --- |
| `claude-plugins-official` | GitHub `anthropics/claude-plugins-official` |
| `anthropic-plugin-directory` | Built in |
| `karpathy-skills` | GitHub `multica-ai/andrej-karpathy-skills` (added 2026-11-13) |
| `agricidaniel-claude-seo` | GitHub `AgriciDaniel/claude-seo` (added 2026-12-01) |
| `ponytail` | GitHub `DietrichGebert/ponytail` |
| `diagram-design` | GitHub `cathrynlavery/diagram-design` (used by another project) |
| `ui-ux-pro-max-skill` | GitHub `nextlevelbuilder/ui-ux-pro-max-skill` (used by another project) |

## Change Log

| Date | Change |
| --- | --- |
| 2026-11-06 | `ponytail` installed for this project. It's currently disabled |
| 2026-11-13 | `mattpocock-skills` installed at user scope |
| 2026-11-13 | `karpathy-skills` marketplace added, and `andrej-karpathy-skills` installed for this project |
| 2026-11-13 | `superpowers` and `code-review` installed for this project |
| 2026-11-13 | `skills.md` created |
| 2026-11-13 | `archify` 3.2.0 installed at user scope from `https://archify.si`, after a `--list` check |
| 2026-11-16 | `penetration-testing-with-strix` installed at user scope from `usestrix/strix`, after a `--list` check and a read of its `SKILL.md`. The Strix CLI and Docker aren't installed |
| 2026-11-22 | `find-skills` installed at user scope from `vercel-labs/skills` (commit `57217cf`), at your request. Its `SKILL.md` was read after the install |
| 2026-11-22 | `unslop-ui` 1.0.1 installed at user scope from `felipebasurto/unslop-ui` (commit `bf70916`), by you. Its files were read before the install and checked against that commit after it |
| 2026-12-01 | `agricidaniel-claude-seo` marketplace added and `claude-seo` 2.7.1 installed for this project, by you. `/seo setup` created its Python runtime and installed Chromium; `doctor` reports ready |
| 2026-12-01 | `vibe-breakpoint` installed at user scope from `globalmpc/vibe-breakpoint`, by you, after a `--list` check. `SKILL.md` read and the script checked after the install. Needs Docker (not installed) and supports Postgres only |
