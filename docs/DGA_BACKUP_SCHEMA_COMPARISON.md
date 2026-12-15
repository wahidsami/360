# ARENA 360 — Backup Schema Comparison

**Investigation date:** 2026-12-15
**Repository HEAD:** `main` / `ffb53b89399e25b7f0877a31457962da60c3b954`
**Scope:** Local forensic restore of the owner-supplied PostgreSQL backup. No production, staging, Coolify, or remote database was used. No repository schema/migration, database, or backup was modified.

## Executive result

The backup contains all of the objects that Mission 15 found missing from an empty database replay: all 12 enum types, both enum values, all 24 tables, all 66 indexes (including 8 unique indexes), all 37 foreign keys, the 32 listed columns, and the `User.passwordHash` nullability change. Catalog checks found all 37 foreign keys validated. Thus the Mission 15 discrepancy describes the checked-in migration history from empty, but those 149 generated DDL operations are already reflected in this backup's schema.

Against current `schema.prisma`, the restored database differs only by the three latest checked-in migrations:

- `20261214120000_add_project_report_user_notes`: nullable `ProjectReport.userNotes TEXT`.
- `20261214130000_add_digital_inclusion_lab_profile`: nullable `Org.digitalInclusionLab JSONB`.
- `20261214140000_task_assessment_targets_and_report_links`: nullable `Task.assessmentTargetUrl TEXT`; nullable `ProjectReport.taskId TEXT`; non-unique index `ProjectReport_taskId_idx`; FK `ProjectReport_taskId_fkey` to `Task`, `ON DELETE SET NULL`, `ON UPDATE CASCADE`.

These are also the three migrations absent from the backup ledger. The checked-in forward migrations appear data-safe on this backup: every new column is nullable; the 24 existing reports would have a null `taskId`; the added relation has no existing values that could be orphaned; and no unique index is missing. This conclusion is limited to this dated backup, whose source environment is not identified. No migration was run.

## Backup identity and format

| Property | Finding |
|---|---|
| Supplied file | `C:\Users\wahid\Downloads\pg-dump-arena360-1797269951-cioj4sbovmgt4xuyvlxepfmq.dmp` |
| Size | 340,679 bytes |
| SHA-256 | `5E2098B9310DA0EA20BD3155B15B34C4ABE5B7316C18BF0E1CA5CAFFE0675053` |
| Format | PostgreSQL custom archive; archive format 1.16-0; gzip compression |
| Archive timestamp | 2026-12-14 17:39:12 (timezone not recorded in header) |
| Source database name in header | `arena360` |
| Source server / dump client versions | PostgreSQL 17.10 / `pg_dump` 17.10 |
| Archive TOC entries | 457; 52 `TABLE DATA` entries |
| Schema and data | Both are present. Only a verified copy was restored; no record contents were printed. |
| Source environment | **Unknown.** The archive header has no source host or staging/production designation; the database name does not establish environment. |

PostgreSQL 17 utilities were available at `C:\Program Files\PostgreSQL\17\bin`. The installed `initdb`, server, `pg_restore`, `pg_dump`, and `psql` were **17.4**. The 17.10 custom archive was successfully listed and restored by 17.4 into a 17.4 server (same major release). The original backup hash was verified before copying; the temporary copy had the same SHA-256.

## Isolated restore procedure and verification

Before creation, the chosen run directory did not exist, port `55441` had no listener, and the D: volume had 41,276,194,816 free bytes. A uniquely named temporary run directory was created at `D:\flutter_temp\arena360-m16b-20261215-ffb53b8-c4b722`; `initdb` created a separate cluster beneath it. The server was started with `-h 127.0.0.1 -p 55441`; its `data_directory` was queried and matched that new cluster. No existing database or service was modified.

The backup was copied to the temporary run directory and hash-verified before restore. An empty database, `arena360_m16b`, was created in that cluster. Restore used:

```powershell
pg_restore --no-password --no-owner --no-privileges --exit-on-error `
  --dbname arena360_m16b <temporary-backup-copy.dmp>
```

The connection was explicitly pinned to `127.0.0.1:55441` as the local `postgres` role. Restore exited successfully. The restored server identity was verified as database `arena360_m16b`, server address `127.0.0.1`, port `55441`, data directory inside the unique run folder, PostgreSQL `17.4`. `pg_restore` emitted no customer records. The temporary cluster and copy were stopped and removed after inspection; the supplied backup remains intact.

## Restored schema versus current Prisma schema

Both read-only directions were run with Prisma CLI 5.22.0:

```text
migrate diff --from-url <local restored database> --to-schema-datamodel prisma/schema.prisma --script
migrate diff --from-schema-datamodel prisma/schema.prisma --to-url <local restored database> --script
```

The database → Prisma direction needs five DDL statements in three `ALTER TABLE` groups, one `CREATE INDEX`, and one `ADD FOREIGN KEY`:

```sql
ALTER TABLE "Org" ADD COLUMN "digitalInclusionLab" JSONB;
ALTER TABLE "ProjectReport" ADD COLUMN "taskId" TEXT, ADD COLUMN "userNotes" TEXT;
ALTER TABLE "Task" ADD COLUMN "assessmentTargetUrl" TEXT;
CREATE INDEX "ProjectReport_taskId_idx" ON "ProjectReport"("taskId");
ALTER TABLE "ProjectReport" ADD CONSTRAINT "ProjectReport_taskId_fkey"
  FOREIGN KEY ("taskId") REFERENCES "Task"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
```

The reverse comparison contains only the corresponding drops. There are no other Prisma-visible schema differences in this backup: all tables, enum types and values, columns, defaults, nullability, indexes, uniqueness constraints, and relations otherwise compare equal. In particular, `ProjectReport.userNotes` is absent from the backup, despite being introduced by a checked-in migration; the ledger also has no row for that migration.

### Mission 15 object reconciliation

| Mission 15 expected difference from an empty migration replay | Present in backup | Aggregate evidence |
|---|---:|---|
| 12 enum types | Yes | 12 / 12; `FileCategory.EVIDENCE` and `FileScopeType.FINDING` also present |
| 24 tables | Yes | 24 / 24 |
| 66 indexes | Yes | 66 / 66; 8 unique, all valid and ready |
| 37 foreign keys | Yes | 37 / 37; all validated |
| 32 columns and `User.passwordHash` nullable | Yes | No corresponding alteration appears in the backup → Prisma diff |

This reconciles the Mission 15 149-statement diff: its objects already exist in this backup. The only current-schema additions are the five statements above (the user-notes column accounts for the first pending migration; the profile column for the second; the task target/report link, index, and FK for the third).

The restored public schema has 52 tables and 199 indexes. Aggregate application table counts used for the new optional relation were 24 `ProjectReport` rows and 130 `Task` rows; no row contents were selected or displayed.

## Migration ledger

The ledger was read from the local restored copy only, selecting migration name, checksum, start/finish/rollback timestamps, and applied-step count. No `logs` contents or business data were read.

- 25 ledger rows across 23 distinct migration names.
- 23 rows are finished; 2 historical rows are rolled back; 0 rows are unfinished and not rolled back.
- No database-only migration names.
- The current checked-in 26 migrations include three not applied in this backup:
  - `20261214120000_add_project_report_user_notes`
  - `20261214130000_add_digital_inclusion_lab_profile`
  - `20261214140000_task_assessment_targets_and_report_links`
- `prisma migrate status` reported those three as pending (its nonzero result reflects pending migrations; no migration was applied).
- All 23 finished ledger checksums match the corresponding checked-in Git blob contents. Two rolled-back rows have older checksums: `20260310194958_add_blocked_status` matches its pre-correction version in `7d1770c`, and `20260329130000_add_project_report_output_locale` matches the pre-BOM-removal version in `39d6185`. Their subsequent finished rows match the corrected checked-in versions. The worktree has `core.autocrlf=true`, so checksums were compared against Git blob content rather than CRLF-transformed Windows files.

## Data-integrity assessment for the absent objects

- **Missing unique indexes:** zero. All eight expected unique indexes are already present, valid, and ready. Therefore there are no duplicate-key groups that would block introducing a missing unique index from the Mission 15 set.
- **Missing foreign keys from the Mission 15 set:** zero; all 37 are already present and validated.
- **New task/report FK:** the only missing FK is `ProjectReport_taskId_fkey`, whose column is also absent. Adding the nullable `taskId` column gives all 24 existing reports `NULL`; therefore non-null orphan references = 0 and null values conflicting with requiredness = 0. The field is optional, and its FK action sets it to null on task deletion.
- **Other missing columns:** `userNotes`, `digitalInclusionLab`, and `assessmentTargetUrl` are nullable. No required-field null conflict is introduced; duplicate-key and other constraint conflicts = 0 for these additions.
- **Existing data constraints:** the expected indexes and foreign keys from Mission 15 are already enforced in the restored snapshot. This is aggregate evidence only; no customer data was emitted.

## Forward-change safety and remaining uncertainty

For this backup, no new corrective migration appears necessary. The three already checked-in migrations correspond exactly to the absent schema. Their additions are nullable, with a non-unique index and an FK on a newly null-valued optional field. The restored data shows no constraint conflict for those changes. This is not approval to apply them to any live database: the archive's environment and whether it is the intended deployment target are unknown, and its timestamp precedes the current release work.

During the investigation, one preliminary identity `SELECT` was accidentally invoked without explicit `psql` connection flags and inherited a local default of `localhost:5432`; authentication failed (`role "wahid" does not exist`) before the SQL ran. No data was read or changed. All subsequent database commands explicitly targeted `127.0.0.1:55441` and `arena360_m16b`.

## Recommended smallest next step

Have the owner confirm which environment and date this backup represents. If it is the intended source, review the three pending checked-in migrations for release and apply them only through the owner-controlled release process after an independently verified target identity. No additional schema-reconciliation migration is indicated by this backup.

The Mission 14 and Mission 15 working-tree changes were preserved. No staging environment was created, no remote connection was made, and no migration, schema edit, commit, push, or deployment occurred.
