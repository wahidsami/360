# Mission 23 — Task Assignment, My Tasks, and Role-Based Visibility

**Repository:** `https://github.com/wahidsami/360`
**Branch / starting HEAD:** `main` / `891337683f28b5ab0a90923a355a7746708f4267`
**Scope:** Frontend and API authorization remediation. No deployment, database connection, migration, schema change, or dependency change was made.

## Requirement closure matrix

| Customer requirement | Implementation | Main files | API/database change | Tests and result | Remaining limits |
|---|---|---|---|---|---|
| Managers can read/manage/assign tasks in authorized projects; QA/DEV can read only own assigned tasks and update status only; other roles have no task access | Central task-role policy is enforced in task services, related APIs, project summaries, search, activity, time entries, sprints, recurring tasks, custom fields, dashboards, and QA report paths. Frontend hides manager controls from QA/DEV and removes task reads for prohibited roles. | `arena360-api/src/common/utils/task-access.utils.ts`, task/projects/report/search/dashboard/activity/time-entry services; `src/services/permissions.service.ts`, `src/types.ts`, `src/pages/ProjectDetails.tsx`, `src/components/project/TasksTab.tsx` | No schema/database changes. API authorization and scoped query changes only. | API and frontend suites pass; focused role-policy tests cover task visibility, update restrictions, report-task ownership, search visibility, and member roster. | No live endpoint was exercised. Deployed-browser acceptance remains outstanding. |
| Prevent custom permission grants or direct API calls from bypassing task policy | Service-level role checks guard reads and writes, independent of frontend permissions. QA/DEV default task-management grants were removed; DEV report defaults were removed, and service checks reject DEV report access. | `tasks.service.ts`, `task-access.utils.ts`, `permissions.guard.ts`, `src/types.ts`, `src/services/permissions.service.ts`, `report-builder.service.ts` | None. | API role tests passed, including direct service calls that bypass frontend rendering. | Role policy is verified in local unit tests only. |
| Prevent false “Unassigned”; show member-loading/failure/retry; distinguish write success from refresh failure | UI resolves assignee from task relation/name before member roster; null IDs alone display Unassigned. Member errors propagate from API client and assignment controls show loading/error/retry. Save success is reported even if task list refresh fails, with retry available. | `src/services/api.ts`, `src/components/project/TasksTab.tsx`, `src/pages/ProjectDetails.tsx`, `src/services/i18n.ts` | None. | Frontend tests cover unresolved assignment, unassigned state, Arabic labels, permission-filtered task rows, status updates, and successful-save/failed-refresh messaging. | No visual browser inspection was available. |
| Protect project-member endpoints and avoid fetching roster for QA/DEV My Tasks | Member reads/mutations require SUPER_ADMIN/OPS/PM and validate project scope. Response includes only membership identifiers, role, active state and user name/role; QA/DEV and other non-managers do not fetch the roster in ProjectDetails. | `arena360-api/src/projects/projects.controller.ts`, `projects.service.ts`, `src/pages/ProjectDetails.tsx` | None. | API roster tests verify QA denial, manager project scope, and absence of email in selected fields. | None known in source; deployed authorization should be verified after release. |
| Apply task policy to related data | Task-derived readiness, metrics, search, analytics, activity, time entries and task custom-field reads are filtered to the assigned task or omitted/denied. QA/DEV can only read their own time entries for assigned tasks and cannot create/edit/delete time entries under the status-only rule. Sprints/dependencies/recurring-task management is manager-only. | `projects.service.ts`, `search.service.ts`, `dashboard.service.ts`, `activity.service.ts`, `time-entries.service.ts`, `custom-fields.service.ts`, `sprints.service.ts`, `recurring-tasks.service.ts` | None. | Search, summary, and time-entry role behavior are type-checked/tested. | Some non-task project summaries remain governed by their existing project/financial access rules; this change only narrows task-derived content. |
| Preserve localization, RTL/LTR and accessibility | New loading, error, retry, assigned-user and status-control labels are in existing English/Arabic resources. Native table order remains semantic and table alignment uses logical start/end classes. Controls use accessible labels and native keyboard-operable inputs; status announcements/errors use live status/alert roles. | `src/services/i18n.ts`, `TasksTab.tsx`, `TasksTab.localization-flow.test.tsx` | None. | Arabic/English focused frontend tests and the full accessibility/frontend suite pass. | RTL/LTR visual layout and spoken guidance must be verified in a browser on the owner-controlled release. |

## Validation

- Frontend: `npm test -- --run` — **27 test files passed, 120 tests passed**.
- API: `npm test -- --runInBand` — **18 suites passed, 57 tests passed**.
- Frontend production build: `npm run build` — passed (Vite 6.4.1; 2,840 modules transformed). Build emitted only the existing outdated Browserslist database advisory.
- API production build: `npm run build` — passed.
- Prisma CLI 5.22.0 schema validation with a dummy localhost URL: passed. No database connection was made.
- `git diff --check` — passed. Git emitted only line-ending normalization warnings for two touched test files.
- No end-to-end or deployed-browser tests were run.

## Changed files

- API authorization/service logic: `activity.service.ts`, `auth/permissions.guard.ts`, `custom-fields.service.ts`, `dashboard.service.ts`, `projects.controller.ts`, `projects.service.ts`, `recurring-tasks.service.ts`, `report-builder.service.ts`, `search.controller.ts`, `search.service.ts`, `sprints.service.ts`, `tasks.service.ts`, `time-entries.controller.ts`, `time-entries.service.ts`.
- Shared policy and tests: `task-access.utils.ts`, `task-access.utils.spec.ts`, `projects-task-members-access.spec.ts`, `search-task-visibility.spec.ts`, `tasks-role-access.spec.ts`, `time-entries-role-access.spec.ts`, and the adjusted `project-report-task-association.spec.ts`.
- Frontend: `Calendar.tsx`, `MyWork.tsx`, `ProjectDetails.tsx`, `TasksTab.tsx`, `TasksTab.localization-flow.test.tsx`, `api.ts`, `i18n.ts`, `permissions.service.ts`, and `types.ts`.
- Reports: this implementation report and the Mission 22 diagnosis disposition section.

The Mission 16 helper `scripts/Export-DgaStagingSchemaSnapshot.ps1` remains unmodified. No commit or push was created; all work remains in the existing working tree for owner review.
