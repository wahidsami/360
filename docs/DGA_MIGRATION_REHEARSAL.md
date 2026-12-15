# ARENA 360 — Local Migration Rehearsal

**Date:** 2026-12-15
**Repository:** `https://github.com/wahidsami/360`
**Branch / HEAD:** `main` / `ffb53b89399e25b7f0877a31457962da60c3b954`
**Scope:** Restore the owner-supplied point-in-time backup to a disposable local PostgreSQL cluster, apply only the three pending migrations, and verify the result. No production, Coolify, staging, or remote database was accessed.

## Result

**Rehearsal passed.** The exact three pending migrations applied successfully to the local restored copy. Prisma 5.22 reports the database up to date and reports no schema difference against `prisma/schema.prisma`. Existing report row count and aggregate content signature are unchanged; all existing reports have `NULL` task IDs, and the new foreign key is validated.

This is evidence for the December 14 backup only. It does not establish that the live database has not changed since that snapshot.

## Starting state and backup

- Repository state at start: expected `main` and HEAD; Mission 14, 15, 16, and 16B working-tree changes were present and preserved. Mission 17 added only this report.
- Backup: `C:\Users\wahid\Downloads\pg-dump-arena360-1797269951-cioj4sbovmgt4xuyvlxepfmq.dmp`.
- Size: 340,679 bytes. SHA-256: `5E2098B9310DA0EA20BD3155B15B34C4ABE5B7316C18BF0E1CA5CAFFE0675053` (matched expected before copy and again after cleanup).
- The custom-format archive header identifies database `arena360`, PostgreSQL/pg_dump 17.10, and archive time 2026-12-14 17:39:12. The owner confirmed it is a backup of the live Arena 360 Coolify PostgreSQL database. The archive itself has no host identity. It is a point-in-time snapshot and may not represent current live state.
- Installed PostgreSQL utilities/server: 17.4; Prisma CLI and client: 5.22.0. The backup copy restored successfully from PostgreSQL 17.10's custom archive into PostgreSQL 17.4 (same major release).

## Migration SQL reviewed

All three checked-in files were reviewed without editing:

1. `20261214120000_add_project_report_user_notes`: adds nullable `ProjectReport.userNotes TEXT`.
2. `20261214130000_add_digital_inclusion_lab_profile`: adds nullable `Org.digitalInclusionLab JSONB`.
3. `20261214140000_task_assessment_targets_and_report_links`: adds nullable `Task.assessmentTargetUrl TEXT` and `ProjectReport.taskId TEXT`, creates non-unique index `ProjectReport_taskId_idx`, and adds `ProjectReport_taskId_fkey` to `Task(id)` with `ON DELETE SET NULL` and `ON UPDATE CASCADE`.

These are exactly the four missing columns, one index, and one FK found in Mission 16B.

## Isolated restore

Before cluster creation, the unique run directory was absent, port `55442` was unused, and the D: volume had 41,232,089,088 bytes free. The backup was copied to `D:\flutter_temp\arena360-m17-20261215-ffb53b8-71c2e4\backup-copy.dmp` and its hash matched the original. A new cluster was initialized under that directory and started with `-h 127.0.0.1 -p 55442`.

Restore targeted the newly created empty database `arena360_m17` using PostgreSQL 17.4 `pg_restore --no-password --no-owner --no-privileges --exit-on-error`. The restored identity was verified as database `arena360_m17`, address `127.0.0.1`, port `55442`, server version 17.4, with `data_directory` inside the unique cluster directory. All SQL connections were explicitly pinned to this local host, port, role, and database.

## Before-migration ledger gate

Prisma 5.22 `migrate status` reported exactly these three pending migrations:

```text
20261214120000_add_project_report_user_notes
20261214130000_add_digital_inclusion_lab_profile
20261214140000_task_assessment_targets_and_report_links
```

The restored ledger had 25 rows across 23 distinct migration names: 23 finished rows, 2 historical rolled-back rows, and no unfinished/unrolled rows. There were no database-only migration names. Every finished checksum matched the corresponding checked-in Git blob; there were no unresolved failures. The three pending names exactly matched the repository migration directories. The historical rollback entries correspond to earlier versions followed by successful corrected executions, as documented in Mission 16B.

## Migration execution and post-migration checks

With `DATABASE_URL` explicitly set to the isolated local database from `arena360-api`, `npx prisma migrate deploy` applied only the three listed migrations. All reported success. No other migration ran.

Afterward:

- `npx prisma migrate status`: 26 migrations found; database schema up to date.
- Ledger: 28 rows across 26 distinct names; 26 finished, 2 historical rolled back, 0 unfinished/unrolled, 0 pending. All 26 finished checksums match the checked-in Git blob contents.
- `migrate diff --from-url <local database> --to-schema-datamodel prisma/schema.prisma --script` emitted only Prisma's standard `-- This is an empty migration.` marker (no SQL statements). `migrate diff --exit-code` reported “No difference detected” and exited 0.
- `Org.digitalInclusionLab` is `jsonb NULL`; `ProjectReport.userNotes` and `ProjectReport.taskId` are `text NULL`; `Task.assessmentTargetUrl` is `text NULL`.
- `ProjectReport_taskId_idx` exists and is valid/ready. `ProjectReport_taskId_fkey` exists and `convalidated=true`, with the expected delete/update actions.
- Report data before migration: 24 rows; 130 tasks. After migration: still 24 reports and 130 tasks. A signature over the existing report columns (excluding the two newly added columns) was unchanged. All 24 report `taskId` values are null; all 24 new `userNotes` values are null. No report rows or business records were printed.

## API validation

- API tests: 13 suites passed, 39 tests passed.
- API production build: passed (`npm run build`).
- Jest printed the existing AWS SDK for JavaScript v2 end-of-support notice; it did not fail tests or build.
- `git diff --check`: passed.

## Safety, cleanup, and remaining risk

The disposable cluster was stopped and only its uniquely created run directory, backup copy, and temporary outputs were removed. The original backup still exists and retains the expected SHA-256. No existing PostgreSQL service was modified; no schema/migration files, dependencies, or lockfiles were changed. No production migration, deployment, commit, or push occurred.

The backup is dated 2026-12-14. The owner confirmed its source as the live Coolify database, but the actual database may have changed since then. This rehearsal cannot establish current live migration state, current live schema, or whether live data has since changed in a way relevant to the FK.

## Recommendation

**Conditional recommendation in favor of owner-controlled live deployment review.** The three existing migrations applied cleanly to the owner-confirmed backup, produce exact Prisma schema equivalence, and have no data conflicts in this snapshot. Before a live release, the owner should verify the live target identity and migration ledger immediately beforehand and take a fresh backup; the December 14 rehearsal must not be treated as proof of today's live state. No additional corrective migration is indicated by this rehearsal.
