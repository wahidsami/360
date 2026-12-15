# ARENA 360 — DGA Release Readiness

**Assessment date:** 2026-12-15
**Repository:** `https://github.com/wahidsami/360`
**Branch / starting HEAD:** `main` / `ffb53b89399e25b7f0877a31457962da60c3b954`
**Deployment:** None. No production database was queried or modified.

## Release decision

**Not release-ready.** The three newest migrations applied successfully to an isolated PostgreSQL 17 database using the repository's pinned Prisma 5.22 toolchain, but the resulting database does not match the complete current Prisma schema. A schema-to-database diff reports substantial drift (12 missing enum types, 24 missing tables, 66 missing indexes, and 45 `ALTER TABLE` statements). The field changes introduced by the three newest migrations are present, but this clean-history result is insufficient to authorize production migration/deployment or the full application acceptance workflow.

The full Admin → QA → report workflow was not run against the disposable migration database because the schema drift means application queries may encounter absent models/columns. No configured browser E2E suite was available to establish an independent browser run. Production migration state remains unknown.

## Repository changes in Mission 14

- Fixed the confirmed `DiscussionsTab` socket catch-up defect: the callback used `api` without importing it. Added a focused runtime regression test. This explains a reproduced `ReferenceError: api is not defined`; it does **not** establish the root cause of the separate reported `TypeError: M is not a function`.
- Added same-organization, non-deleted client validation before project creation connects a client, closing the source-confirmed cross-tenant relation gap. Added an API regression test.
- Preserved all earlier Missions 1–13 changes. No migrations, dependencies, manifests, or lockfiles were changed in Mission 14.

## Validation matrix

| Check | Result | Evidence / limitation |
|---|---|---|
| Repository identity and initial state | Pass | `origin` is the expected GitHub URL; branch `main`; initial HEAD matched `origin/main`; worktree was clean before these changes. |
| Frontend tests | Pass | 26 test files, 115 tests passed, including the new DiscussionsTab regression test. |
| API tests | Pass | 13 suites, 39 tests passed, including the project tenant-integrity test. |
| Frontend production build | Pass | `npm run build`; Vite 6.4.1. Existing Browserslist data-age notice only. |
| API production build | Pass | `npm run build` (Nest build). |
| Prisma schema validation | Pass | Prisma 5.22 `prisma validate`. |
| Full migration deploy on disposable PostgreSQL | Pass | All 26 checked-in migrations applied with `prisma migrate deploy`; `migrate status` reports up to date. Database bound to loopback on a disposable local cluster. |
| Latest three migration compatibility | Pass, scoped | `add_project_report_user_notes`, `add_digital_inclusion_lab_profile`, and `task_assessment_targets_and_report_links` all applied. Verified nullable user-notes/profile/task-target fields, task relation/index and `ON DELETE SET NULL`; test data showed report notes/profile survive task deletion. No production database was used. |
| Full schema comparison | **Fail** | Prisma diff from the post-migration disposable database to `schema.prisma` is substantial. Besides missing enums/tables/indexes, there are 45 table alterations. The migration history does not reconstruct the current schema from empty PostgreSQL. |
| Admin → QA → report acceptance / negative tenant tests | **Blocked** | Not safe to run against the migration-only database while full schema drift remains; no configured browser E2E runner. API unit tests do pass, including the new cross-organization client rejection test. |
| `ProjectDetails` reported `M is not a function` | **Unresolved** | Exact deployed asset URL/hash, line/column, and complete stack were not supplied. An exact-HEAD sourcemap build cannot map an unknown deployed bundle. The separate `api is not defined` fault was independently reproduced and fixed. |
| `git diff --check` | Pass | No whitespace errors. Git reported only the repository's LF→CRLF normalization notice for the appended audit file. |

## Migration and runtime notes

The fresh disposable database applied all 26 migrations, including:

1. `20261214120000_add_project_report_user_notes`
2. `20261214130000_add_digital_inclusion_lab_profile`
3. `20261214140000_task_assessment_targets_and_report_links`

Current API startup runs the conditional recovery step for `20260329130000_add_project_report_output_locale` only when `PRISMA_RECOVER_REPORT_OUTPUT_LOCALE_MIGRATION=true`, then runs `prisma migrate deploy`, PDF configuration check, optional seed, and starts the API. This describes source behavior only. The actual production applied migration set and any conditional recovery requirement are unknown and must be checked by the owner before release. Do not infer it from this disposable database.

The stable evidence viewer route is authenticated under the application shell. The report-builder access check resolves the report with project scope before streaming evidence; report tests cover visibility and tenant scope. PDF generation constructs the stable URL from `FRONTEND_URL`, then supported `COOLIFY_URL` / `COOLIFY_FQDN` configuration, and tests cover these code paths. The actual production environment value and generated customer PDF behavior remain owner/runtime checks.

## Remaining runtime investigation

The exact-HEAD sourcemap diagnostic build is not a match for the owner's deployed bundle. To trace `M is not a function`, collect the deployed `ProjectDetails-*.js` URL and hash, line/column, full stack caller frames, and the served `index.html`/chunk identities, then map using the matching build artifact. For the separate Recharts warnings, capture the route, component stack, and chart parent dimensions; Recharts source is in dashboard/analytics, not ProjectDetails. Browser-extension console output remains unattributed.

## Owner dependencies before release

- Reconcile why the checked-in migration history leaves the Prisma schema substantially ahead of an empty database. Produce a reviewed migration baseline/forward migration plan; do not use `db push` as a substitute for migration validation.
- Provide the deployed ProjectDetails error evidence listed above.
- Run full Admin → QA → report acceptance and negative tenant/role cases against a disposable database that matches the approved schema.
- Verify the actual production migration state and `FRONTEND_URL` / Coolify setting during owner-controlled release preparation.
- Resolve the previously documented owner policy questions (Finance visibility of internal/draft reports, user-management API role boundary, duplicate assignment records) before using those paths as acceptance criteria.

No commit or push was made: the full schema comparison failed and the required end-to-end acceptance remains blocked. No deployment or production migration was performed.
