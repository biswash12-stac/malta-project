# Deployment Progress Report

**As of:** 6 December 2026  
**Project:** HamalBazar (Malta grocery e-commerce)  
**Scope:** Repository and deployment documentation review. This report does not verify hosting dashboards or production services.

## Summary

The project has a substantial amount of deployment preparation in place, especially in application hardening, production configuration checks, and CI. The repository does **not** show a completed or verified production deployment.

For a rough planning estimate, deployment preparation is **about 60% complete**. That estimate covers code and documented setup only; it is not a release readiness certification. **Confirmed live deployment: 0% evidenced in this review.** The target hosts, production infrastructure, DNS, production secrets, database preparation, and operational procedures still need confirmation or completion.

## Work completed

- **CI checks are configured.** GitHub Actions runs backend type checking and both test suites, plus frontend lint, unit tests, and a production build on pull requests and pushes to `main`. The workflow has no deployment step.
- **Production configuration is guarded in code.** The backend requires production settings such as `CLIENT_URL`, `TRUST_PROXY_HOPS`, email configuration, OAuth and Cloudinary credentials. Production cookies are secure; the API binds to all interfaces by default in production.
- **The frontend fails fast on missing production URL configuration.** Production builds require a public `NEXT_PUBLIC_SITE_URL`, avoiding localhost canonical URLs.
- **Database index deployment is safety-conscious.** Production disables automatic index/collection creation, checks declared indexes at startup, and refuses to start when indexes are missing or differ. A script reports index state by default and only creates missing indexes when explicitly given `--apply` and the matching database name.
- **Production application behavior has meaningful test/build evidence.** Progress notes record backend and frontend tests, type checks, lint/build runs, and browser checks for recent work. These are project notes, not a fresh run for this report.
- **Deployment architecture and launch checks are documented.** The documented plan is Vercel for the frontend, Render/Railway/VPS for the backend, MongoDB Atlas for data, and Cloudinary for images.

## Work still open or unverified

- **No deploy automation is present** in `.github/workflows/ci.yml`; no hosting-specific deployment configuration was found in the reviewed repository files.
- **Hosting choice and live service setup are not evidenced.** The architecture document lists candidate hosts but does not identify a confirmed production deployment.
- **Production database readiness is unchecked:** dedicated least-privilege database user, network access, backups and restore, monitoring/alerts, and production connection string.
- **Production environment values remain to be configured on the hosts:** public site/API URLs, shared cookie domain, proxy hop count, secrets, OAuth, Cloudinary, SMTP, and order notification email.
- **The production index report/apply step is explicitly unchecked** in the launch documentation. It must be run against the intended production database before startup, especially for new collections/indexes.
- **Production operations are documented as “planned, not started”:** restart/health behavior on the chosen host, uptime and log alerts, tested backup restore, rollback, DNS recovery, outage handling, and incident response.
- **Domain and cross-subdomain cookie setup remain a dependency.** The site and API need the planned shared parent domain for production session behavior.
- **The code state needs a release review.** At review time, the checkout was on `feature/malta-delivery-baseline`, three commits ahead of its remote tracking branch, with modified, staged, and untracked files. Some recent application work is uncommitted. Confirm which changes belong in the release and confirm CI on the intended release commit before deploying.
- **Hosting auto-deploy behavior is unknown.** Project notes say to check whether services deploy from `main`; this review found no confirmation.

## Readiness by area

| Area | Status | Evidence / next step |
|---|---|---|
| Application production safeguards | Largely implemented | Production env validation, secure cookies, host binding and frontend public URL checks are in code. |
| CI and build checks | Implemented for validation | CI checks code but does not deploy. Confirm passing checks on the release commit. |
| Deployment target and pipeline | Not confirmed | Choose/confirm hosts and decide whether to add a deploy pipeline or use host auto-deploy. |
| Production database and indexes | Pending verification | Provision Atlas access/backups, then run and review the read-only index report and deliberately apply missing indexes. |
| Production secrets, domains and integrations | Pending | Configure host-side environment values and verify the site/API domain and cookie arrangement. |
| Monitoring, backup recovery and rollback | Not started per docs | Configure and exercise these before launch. |
| Live production release | No evidence found | No deployment record or deployment workflow was present in the reviewed repo. |

## Recommended remaining sequence

1. Review and commit the intended release changes; get passing CI on the exact release revision.
2. Confirm frontend/backend hosts, production domains, DNS ownership, and whether host auto-deploy is enabled.
3. Provision production Atlas access, backups, monitoring, and the host-side secrets/environment values.
4. Run the production index report, resolve any conflicts, and deliberately create missing indexes before the new backend starts.
5. Deploy backend and frontend together, then verify health/readiness, login/session cookies, checkout, image upload, and order email delivery on production.
6. Verify rollback, restore, alerting, and outage procedures; record the deployed commit and service URLs.

## Sources reviewed

- `.github/workflows/ci.yml`
- `documentV1/architecture.md`, especially §8 Deployment
- `backend/.env.example`
- `backend/src/config/indexes.ts` and `backend/src/scripts/db-indexes.ts`
- `frontend/lib/site.ts`
- `backend/PROGRESS.md` and `CLAUDE.md`
- Current Git branch and working-tree status

