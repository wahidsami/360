# Mission 27 — QA Authentication, Assignment, and Notification Delivery

**Investigation date:** 2026-12-15
**Repository:** `https://github.com/wahidsami/360`
**Branch / starting HEAD:** `main` / `868760e2945cb665f73ee3580aad91d21a7f94df`
**Scope:** Source inspection and regression tests using synthetic identities only. No production session, customer data, database, remote API, or deployment was accessed.

## Finding and limits

The repository contains a complete source path that uses one stable identity: login signs the database `User.id` as JWT `sub`; `JwtStrategy` loads that user by `sub`; manager assignment options submit `ProjectMember.userId`; task creation validates and persists that ID as `Task.assigneeId`; the assignment notification uses the persisted assignee and task IDs; notification listing is filtered by the authenticated `req.user.id`; and notification resolution checks the current assignee, organization, task, and project before returning a destination. Mission 25's task-derived project scope then allows an assigned QA/DEV user to discover the nondeleted parent project and see only their tasks.

The reported live symptom cannot be assigned one exact cause from repository evidence. A `401` means the deployed API rejected authentication, but it does not distinguish an expired/invalid token, inactive or deleted account, JWT secret mismatch, wrong API host, or another deployment/configuration fault. The token lifetime configured by the API is one day and there is no refresh-token flow. After a protected request receives `401`, the updated frontend now clears the rejected token and in-memory user and routes protected content back to login with a localized session-expired message. This corrects stale client session behavior; it does not establish why a particular deployed request returned `401`.

A task destination `404` is intentionally shared for missing, deleted, reassigned, cross-organization, and unauthorized tasks. Mission 25 established that task-derived project access is implemented, but the prior supplied evidence used different project IDs and lacked stable user IDs and the persisted notification fields. Therefore this investigation cannot establish whether the reported `404` was for the assignment's actual parent project, whether `scanner` and `QA Tester` identify the same account, or whether the notification was stale. No production data was inspected.

## Source path and identity checks

| Stage | Source behavior | Regression evidence |
|---|---|---|
| Login and token | `AuthService.login()` signs `sub: user.id` and returns that same user's ID. | `arena360-api/src/auth/auth-identity.spec.ts` asserts subject and returned user ID equality. |
| Token validation | `JwtStrategy` looks up by `payload.sub` and uses the current DB role, organization, and active status; inactive accounts are rejected. | `auth-identity.spec.ts` tests subject lookup and ignores stale/forged role claims; existing `auth-active-user.spec.ts` tests inactive login and JWT rejection. |
| Frontend session | The app restores a profile via `/auth/me`; a protected API `401` clears the rejected token only if it is still the token used by that request, clears the in-memory profile, and shows a localized expired-session alert. Cross-tab token changes clear the old identity before revalidating the new token. | `src/services/api.authentication.test.ts`, `src/contexts/AuthContext.authentication.test.tsx`, and `src/pages/Login.sessionExpired.test.tsx`. |
| Assignment choice | Manager-only project roster options carry `ProjectMember.userId` as their value. The manager roster response supplies email solely to disambiguate duplicate display names; the option's submitted value remains the stable user ID. | `projects-task-members-access.spec.ts` proves QA cannot fetch that roster and checks the manager-only roster selection; `TasksTab.localization-flow.test.tsx` checks duplicate labels retain distinct user-ID values. |
| Persistence and delivery | Assignee validation requires an active member of the same project organization. Task write completes before notification creation; notification uses the persisted assignee/task IDs and parent project path. Notification delivery errors produce a generic server warning and do not falsely reject a completed task write. Reassignment notifies only when the assignee changes. | `tasks-assessment-target-workflow.spec.ts` asserts identity preservation, persisted-write-before-notification ordering, no duplicate on unchanged assignment, and generic delivery failure handling. |
| My Tasks and notification ownership | `/tasks/my` filters by the authenticated user's ID and same-organization, nondeleted projects. Notification listing and unread count use the authenticated recipient ID. | `tasks-role-access.spec.ts` asserts the exact My Tasks query and recipient-scoped task destination resolver; `notifications.service.spec.ts` checks per-user notification list/count filters. |
| Click destination and project access | Notification resolution validates current assignment for QA/DEV or authorized project scope for managers, and requires nondeleted task/project in the same organization. Mission 25's minimal project shell remains task-derived; task list and updates remain own-assignment scoped. | Existing Mission 25/26 tests plus the new stable-identity resolver case in `tasks-role-access.spec.ts`. |

## Changes made in this mission

- Protected API `401` responses now invalidate the matching browser token and session, without allowing a late response from an older token to clear a newer account's token.
- Auth context clears stale identity during cross-tab account changes and revalidates before showing the replacement identity.
- My Work task/project results and notification counts/drawer state are reset and guarded when the authenticated identity changes.
- The manager-only project roster includes email for disambiguating duplicate names; assignment values continue to be User IDs. The roster remains inaccessible to QA/DEV.
- Task assignment notification delivery is awaited after the task write and generic delivery failure is logged without exposing user/business content or converting a successful task write to a save error.
- Added sanitized frontend/API tests for the auth-to-assignment-to-notification identity edges, My Tasks scope, role denial, and localized session expiration.

No database schema, migration, dependency, or route permission policy changed. Existing role policy and Mission 25/26 project and report restrictions remain in force.

## What remains unknown

The exact live `401` cause remains unknown because the following deployment-specific evidence is unavailable: the sanitized request URL and response body/headers (excluding cookies and tokens), the deployed frontend's `VITE_API_URL`, the deployed API's JWT secret configuration alignment, the token's non-secret `iat`/`exp` timestamps or expiry status, and confirmation that the test account remains active. Do not provide the token itself.

The exact live `404` cause remains unknown because a sanitized notification row's `entityType`, `entityId`, and `linkUrl`, stable pseudonymous IDs for the selected assignee and signed-in QA account, and the task's current assignment/project relationship are unavailable. Provide only consistently pseudonymized IDs and an authorized QA capture; do not export customer records.

## Validation and acceptance

Validation completed:

- Frontend: **30 test files, 132 tests passed**.
- API: **24 suites, 99 tests passed**.
- Frontend production build: passed.
- API production build: passed.
- Prisma schema validation: passed with Prisma CLI and client **5.22.0**, using a dummy loopback URL without connecting to a database.
- `git diff --check`: passed; Git emitted only line-ending normalization warnings for modified files.

Source tests use synthetic identities such as `qa-a-user-id`; they demonstrate code behavior, not live account identity or deployment configuration. No browser acceptance against the deployed system is claimed.

Owner-controlled browser acceptance should verify: (1) an active QA account can sign in and `/auth/me` returns its expected identity; (2) the same stable pseudonymous user ID appears in the authorized manager roster and assignment request/result; (3) that account sees the task in My Tasks; (4) the notification recipient and task entity IDs match; (5) clicking it opens the same task in its parent project's task workspace; and (6) a second QA account cannot discover, read, update, or resolve that assignment. Capture status codes and sanitized IDs only. If a request returns `401`, capture non-secret API host, route, response message, account-active confirmation, and token expiry timestamps so the deployment-specific cause can be isolated.

No live acceptance, production operation, database operation, migration, commit, push, or deployment was performed.
