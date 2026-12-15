# Mission 25 — QA Task Workflow Fix

## Findings and identity limitation

The supplied task parent project ID is `cmlc22o0z000sbpvrx4lhrnzl`, while the failed project requests used `cmnbmfojv000qx128hwah9g08`. These are different IDs. The supplied evidence does not include stable user IDs for the administrator's `scanner` selection or the `QA Tester` session, nor the notification's persisted entity/link fields. Therefore it cannot establish whether those labels refer to the same account, whether the failed request came from that task's notification, or whether the notification was stale. No production or customer database was accessed.

The source-level cause is confirmed: project discovery and detail lookup originally relied on `ScopeUtils.projectScope`, which for QA/DEV reflects project/client membership. An active assignment by itself did not add the parent project to that scope. The project endpoint consequently returned the same not-found response for an assigned task's project when the assignee lacked project membership. The code path is fixed; the exact live account/task mismatch remains unverified.

## Task-derived project access

QA and DEV can now discover and open a same-organization, nondeleted project when it contains a nondeleted task assigned to their authenticated user. Here, active means the task record is not soft-deleted; completed tasks remain available for their linked report workflow. The project list returns a minimal summary and counts only that user's nondeleted tasks for the derived entry. The detail endpoint returns a minimal task-limited shell without project-member data. `ProjectDetails` limits that shell to the task workspace and authorized report workflow and skips unrelated project requests, including legacy reports, activity, files, findings, discussions, financial and administrative context.

Project task listing still filters to the authenticated user's assignments. Task status updates use the same assigned-task project scope, and `assertCanUpdateTask` continues to permit QA/DEV to update only their own task status. Other QA identities and unrelated projects do not gain access. Existing member-based project access and manager permissions remain intact. QA assessment reports continue through the report-builder endpoints, which restrict report rows and task links to the authenticated QA user's assigned tasks in the same project. DEV report restrictions remain unchanged.

## Notification identity and navigation

Task creation and reassignment continue to write the task's returned ID into `entityId`, `entityType: task`, and the link's `taskId`, with the parent `projectId` used for the project path. On click, the frontend now asks an authenticated API endpoint to resolve the current task destination. QA/DEV resolution requires the task to remain assigned to that exact user; manager resolution uses their existing authorized project scope. In both cases, the task and project must be nondeleted and in the user's organization. The frontend builds the destination only from the server response, ignores stale task/project IDs in the notification link, marks unread notifications read using existing behavior, and shows the existing unavailable-task message if authorization or lookup fails.

## Assessment target URLs

The API trims input, prepends `https://` when the user omitted a protocol, preserves explicit HTTP/HTTPS strings, and rejects unsupported schemes, malformed URLs, or embedded credentials. The same normalization runs in task creation and editing, with DTO URL validation retained at the API boundary. Empty and null optional values keep their existing behavior. No schema change is required.

## Regression coverage

Focused tests cover task-derived project listing and detail shells, distinct QA identity denial, QA task ownership and status-only updates, same-project QA report/task linkage, server-side notification destination authorization, stale notification links, unavailable task behavior, manager navigation scope, and URL normalization/rejection at the DTO boundary and in both create and edit persistence paths.

Validation completed: frontend suite **27 files / 122 tests passed**; API suite **22 suites / 87 tests passed**; frontend and API production builds passed; pinned Prisma **5.22.0** schema validation passed using a dummy local URL without connecting to a database; `git diff --check` exited successfully. Browser acceptance against the deployed app has not been performed.

## Remaining limitations and browser acceptance

The actual `scanner` and `QA Tester` account IDs, persisted task/project relationship, notification entity fields, and active project membership cannot be confirmed without owner-provided sanitized stable IDs or a controlled QA account inspection. The supplied two project IDs must not be treated as the same project. After owner-controlled release, verify with two distinct QA accounts that QA-A can discover/open only the project tied to QA-A's current assignment, sees only QA-A's tasks and linked reports, and that QA-B cannot access those task/project routes. Also verify an unread task notification focuses the correct task and gracefully handles a deleted/reassigned task. Confirm the UI accepts a bare domain and persists it with HTTPS.

No production acceptance, deployment, database operation, migration, commit, or push was performed as part of this mission.
