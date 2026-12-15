# ARENA 360 — Task Assignment and My Tasks Diagnosis

**Investigation date:** 2026-12-15

**Repository:** `https://github.com/wahidsami/360`

**Branch / HEAD:** `main` / `891337683f28b5ab0a90923a355a7746708f4267`

**Scope:** Static source review and focused local tests with sanitized fixtures. No live account, production data, database, or remote service was accessed.

## Executive finding

The source path from the assignee dropdown to Prisma preserves the selected User ID. The frontend uses `ProjectMember.userId`; Prisma defines that field as a foreign key to `User.id`, and `Task.assigneeId` also references `User.id`. Create/update validation either accepts that ID or rejects the request; it does not silently replace a non-empty invalid ID with `NULL`. No source-level ID transformation or mismatch was found.

There is, however, a confirmed UI condition that can falsely display **Unassigned** while the task remains assigned: the task response includes the related assignee and the normalized `assigneeName`, but the Tasks table ignores both and renders the name only by looking it up in the separately fetched project member list. The member-list API client silently converts any request error to `[]`. A failed, incomplete, or stale member-list response therefore makes the cell show “Unassigned” even when `assigneeId` and the task’s related assignee are present. This is a demonstrated code path, but it was not tied to a specific user incident because no sanitized request/response trace was supplied.

`/tasks/my` is filtered server-side by the authenticated user ID and project scope; the browser’s `userId` argument is not sent or trusted. By contrast, project task listing returns every non-deleted task in an authorized project, and the `TasksTab` “My Tasks” filter is only a local display filter with an always-available “All Tasks” option. More seriously, the task controller has JWT authentication but no role or permission metadata. Project scope is checked in service methods, but task-level read and mutation permissions are not. Any authenticated user who passes project scope can directly list, create, update, reassign, or delete tasks through these endpoints, including roles for which the UI hides those actions.

**Conclusion: Inconclusive — exact additional evidence required.** The code path does not show the selected ID being lost, but there is no API persistence capture or user-specific `/tasks/my` response to establish what happened in the reported case. The project-wide task visibility and task mutation authorization gaps are independently confirmed by source review and conflict with the stated requirement that project membership alone must not grant All Tasks access.

## Repository state and preservation

- Branch: `main`
- HEAD: `891337683f28b5ab0a90923a355a7746708f4267`
- `origin/main` matched the local branch at investigation start.
- Worktree at start: no modified files; the only untracked file was the preserved `scripts/Export-DgaStagingSchemaSnapshot.ps1` from Mission 16. It was not read, modified, or deleted.
- This mission adds only this diagnosis report. No application source, tests, schema, migration, dependency, or previous mission deliverable was changed.

## Assignment path: selected member to persisted task

| Step | Source behavior and identity | Failure visibility |
|---|---|---|
| Project member response | `GET /api/projects/:id/members` returns `ProjectMember` records, including membership `id`, `userId`, `role`, and related user data. Frontend `api.projects.getMembers()` maps the membership `userId` to `ProjectMember.userId`; `id` remains only the membership-row key. | The API client catches any error and returns `[]` without logging or propagating it. The project loader also treats member-fetch failure as an empty list. |
| Dropdown options | `TasksTab` filters for active members whose project membership role is `SUPER_ADMIN`, `OPS`, `PM`, `DEV`, or `QA`. The `<option>` key is membership `m.id`, but its submitted value is `m.userId`. Selection stores `e.target.value` in `selectedTask.assigneeId`. | No user ID transformation occurs. If no member is selected, the controlled value is empty and task creation intentionally sends no assignee or an empty value. |
| Create/edit state | Create starts without `assigneeId`; editing spreads the existing task, retaining it. `handleSave` awaits `onUpsert(selectedTask)`. | On failure, the modal stays open and shows a localized save error. `fetchApi` also raises a toast for non-2xx responses. Rejection is not silently treated as a successful save. |
| ProjectDetails upsert | Create passes the selected task to `api.projects.createTask`. Update removes relational objects and display-only fields but retains `assigneeId`. Both paths refetch tasks and milestones, then replace task state. The member list is not refetched during task save. | The modal only closes after the handler completes. If task creation succeeded but a later refetch fails, the UI can report save failure even though the write may have occurred; the API request/response is needed to distinguish this case. |
| Frontend API | POST `/api/projects/:projectId/tasks` serializes the payload after uppercasing status and priority; `assigneeId` is spread unchanged. PATCH `/api/projects/:projectId/tasks/:taskId` removes relation/display fields and serializes the remaining `assigneeId` unchanged. | `fetchApi` throws on non-2xx and displays server error text through a toast. |
| DTO/controller | `CreateTaskDto.assigneeId` is optional string; `UpdateTaskDto` is its partial form. The global validation pipe uses whitelist and rejects non-whitelisted fields. Controller forwards the DTO and `req.user` to the service. | Invalid type/unknown payload fields are rejected with an API error; there is no silent coercion of a selected ID into another field. |
| Backend validation and write | `TasksService.validateAssignee()` accepts `null`/empty as unassigned; for a non-empty string it queries an active same-organization project membership by exact `projectId` and `userId`, and requires an internal project membership role. Missing membership raises `BadRequestException`. Create writes `assigneeId: data.assigneeId`; update distinguishes an omitted field from a supplied field and writes the validated ID. | A failed membership validation rejects create/update. It does not continue with an unassigned task. |
| Prisma identity and response | In `schema.prisma`, `ProjectMember.userId → User.id` and `Task.assigneeId → User.id`. Thus dropdown `m.userId`, task `assigneeId`, and the related assignee’s `id` are the same User primary-key domain. Create returns the task without a nested assignee; ProjectDetails immediately refetches. Task listing includes assignee `id/name/email/avatar`; update includes assignee `id/name`. | The create response alone cannot prove the name, but the subsequent project-task GET is expected to include it. No database or live API response was inspected in this mission. |
| Normalization/rendering | `normalizeTask()` preserves `assigneeId` and the nested `assignee`, and sets `assigneeName` from `assignee.name`. The Tasks list and Kanban display resolve the name through `members.find(m => m.userId === task.assigneeId)` and otherwise render `Unassigned`; they do not use `task.assigneeName` or `task.assignee?.name`. | This is the strongest source explanation for a false “Unassigned” display: `getMembers()` hides all failures by returning `[]`, and a stale/incomplete list also misses the lookup. The task may remain assigned in the API response. |

The dropdown and database fields are consistent by schema and source. The actual persistence incident remains unverified. The sanitized `tasks-assignee-validation.spec.ts` proves that valid project members are accepted and invalid IDs rejected; it does not exercise `TasksService.create/update` through Prisma or capture a subsequent GET.

## My Tasks behavior

There are two different filters:

- **Project Tasks tab:** The `My Tasks` button filters the already-loaded `tasks` array in the browser using `task.assigneeId === currentUserId`. QA and DEV default to this local filter, but can switch to `All Tasks`. Other roles default to `All Tasks`. This filter is a convenience only; the full project task response is already in client state.
- **`/app/my-work` and `/api/tasks/my`:** Frontend calls `api.tasks.getMyTasks(user.id)`, but that method ignores its argument and sends `GET /api/tasks/my` without a user ID. The controller passes `req.user`; JWT validation looks up the user using token `sub` and returns the database user row. `TasksService.getMyTasks()` filters `assigneeId: user.id`, `deletedAt: null`, and a non-deleted project constrained by `ScopeUtils.projectScope(user)`. The browser cannot change whose tasks this endpoint returns by changing its function argument.

The server-side endpoint excludes tasks assigned to other users and tasks in inaccessible or soft-deleted projects. Completed tasks are included by the API; the My Work page applies its status selector locally. An inactive requester is rejected by the JWT strategy. There is no `getMyTasks` service test in the checked-in focused test set, so this conclusion is based on source inspection, not a test that asserts the Prisma query.

After task creation/update, ProjectDetails refetches `/projects/:id/tasks` and replaces local state. A subsequent My Work mount fetches `/tasks/my` again. My Work does not poll or refetch simply on window focus while it remains mounted.

## Role and task access matrix

“Project scope” below means a project that passes `ScopeUtils.projectScope`: same organization, and either an internal role’s organization-wide project scope, a restricted internal role’s project/client memberships, or a client role’s project/client memberships. The task endpoints apply this project-level scope, but do not apply task-level role visibility.

| Role | Tasks UI / initial filter | Can see only own tasks? | Can read all tasks in an authorized project? | Create / assign / edit or reassign in UI | Direct task API | Outside authorized project/org? |
|---|---|---|---|---|---|---|
| SUPER_ADMIN | Tab visible; All | No; can choose My Tasks | Yes | Yes / yes / yes | All task endpoints available within scope | Task endpoints are scoped to own org/project scope; no cross-org access |
| OPS | Tab visible; All | No; can choose My Tasks | Yes | Yes / yes / yes | Same as above | Same scope restriction |
| PM | Tab visible; All | No; can choose My Tasks | Yes | Yes / yes / yes | Same as above | Same scope restriction |
| QA | Tab visible; defaults to My Tasks, but All toggle is available | No; local default only | Yes, if project scope passes | Yes / yes / yes under generic `MANAGE_TASKS` gate | Same as above | Same scope restriction |
| DEV | Tab visible; defaults to My Tasks, but All toggle is available | No; local default only | Yes, if project scope passes | Yes / yes / yes under generic `MANAGE_TASKS` gate | Same as above | Same scope restriction |
| FINANCE | Task tab omitted by role map; ProjectDetails nevertheless fetches tasks on load | No UI task filter; server `/tasks/my` remains self-only | Yes through direct endpoint when project scope passes; response is also fetched into page state | No by default in UI | Direct create/update/reassign/delete is permitted by current controller/service route policy when project scope passes | Task endpoints are scope-limited |
| CLIENT_OWNER | Task tab role-allowed, but default client workspace hides it unless configured; ProjectDetails still fetches tasks | No; if tab is enabled, local filter only | Yes through direct endpoint when project scope passes; can also be exposed if workspace config enables the tab | No by default in UI | Direct create/update/reassign/delete is permitted by current route policy when project scope passes | Task endpoints are scope-limited |
| CLIENT_MANAGER | Same client workspace behavior | No; local filter only if tab enabled | Same as CLIENT_OWNER | No by default in UI | Same as CLIENT_OWNER | Task endpoints are scope-limited |
| CLIENT_MEMBER | Same client workspace behavior | No; local filter only if tab enabled | Same as CLIENT_OWNER | No by default in UI | Same as CLIENT_OWNER | Task endpoints are scope-limited |
| VIEWER | Same client workspace behavior | No; local filter only if tab enabled | Same as CLIENT_OWNER | No by default in UI | Same as CLIENT_OWNER | Task endpoints are scope-limited |

For client roles, the default client workspace draft hides the Tasks tab. The role map nevertheless lists it, and an organization workspace configuration can expose it. Independently, ProjectDetails currently requests the task list for every successfully loaded project, even if that user’s role or workspace hides the tab.

### Why the API permissions do not match the UI

- `TasksController` has `JwtAuthGuard` and `RolesGuard`, but no `@Roles` or `@RequirePermissions` metadata on task routes. `RolesGuard` returns `true` when no roles are declared. `PermissionsGuard` is not attached to this controller and is not a global guard; AppModule registers only the throttler as a global guard.
- Task service methods do enforce project scope for listing, creation, update, and deletion. They do not check the caller’s task permission or whether the caller may edit only their own tasks.
- Thus QA/DEV/project-scoped client/Finance users can call direct task mutation routes even when frontend controls are hidden. For a valid `assigneeId`, the service validates the target membership but not whether the caller is allowed to assign.
- Frontend `getActionPermissions()` declares `canUpdateAnyTask` and `canAssignTask` only for SUPER_ADMIN/OPS/PM, while `ROLE_PERMISSIONS` gives QA and DEV `MANAGE_TASKS`; ProjectDetails passes that generic permission to TasksTab, which uses it for create, edit, delete, and the assignee dropdown. `getActionPermissions()` has no callers in `src`, so its narrower distinction is not enforced.
- `GET /projects/:id/members` and the project member add/update/remove controller methods pass no authenticated user to the service. The read service performs an unscoped Prisma lookup and returns member emails. Those endpoints have JWT authentication but no project-scope or `MANAGE_TEAM` check. This is relevant to who can retrieve assignment options and is a separate authorization gap.
- Project workspace state only controls what the frontend displays. It does not constrain these API routes.

The task list response includes assignee email, so the owner’s visibility decision should cover whether client users and restricted employees may see assignee contact information, not only task titles and status.

## Reproduction and test evidence

No browser with a safely isolated API fixture was available for the create-to-My-Tasks end-to-end sequence. No request was sent to production and no credentials or customer records were requested. Therefore steps A–H were not represented as live reproduction.

Existing focused tests run in this investigation:

- Frontend `TasksTab.localization-flow.test.tsx`: **1 file, 6 tests passed**. Its sanitized fixture confirms the QA My Tasks local filter excludes another assignee, confirms the filter can be changed after mount, and confirms save errors remain visible.
- API `tasks-assignee-validation.spec.ts`: **1 suite, 3 tests passed**. It confirms exact same-project, same-org, active-member acceptance, invalid member rejection, and explicit empty/unassigned handling.
- No test currently proves the full `assigneeId` POST/PATCH → Prisma write → GET response → assignee display chain.
- No service test currently proves `getMyTasks`’ Prisma filter or the authorization behavior of direct task routes.

## Smallest recommended correction

Do not alter persistence based on the current evidence. First collect a sanitized network trace to determine whether the ID is actually absent or only displayed as missing.

For the “Unassigned” display, the smallest robust UI correction is to render the related task assignee name (or normalized `assigneeName`) when the member-list lookup misses, and to stop silently treating a failed member request as a successful empty list. This preserves the authoritative `assigneeId` and avoids falsely labeling a related user as unassigned.

For visibility, an owner decision is required before changing behavior. Then enforce that policy on the server, not only by hiding the All Tasks button:

1. Define roles allowed to read all tasks in a project versus only their own assigned tasks.
2. Apply that authorization to project task list, create, update, delete, and export routes. For self-service edits, check task ownership in the service; restrict assign/reassign and delete to approved manager roles.
3. Keep `/tasks/my` bound to `req.user.id` and retain its project/organization scope.
4. Apply project scope to project member reads and the approved team-management permission to member mutations.
5. Align `ROLE_PERMISSIONS`, `PermissionsService.getActionPermissions`, `ProjectDetails`, and `TasksTab` so the UI reflects the enforced server policy.

## Evidence needed and owner decisions

To establish whether the reported assignment persisted, provide a sanitized capture from one authorized test project:

1. Project member response fields for the selected QA employee: membership `id`, `userId`, project membership role, active flag, and related user ID (with identifiers pseudonymized consistently).
2. Dropdown `change` result or saved POST/PATCH request body showing `assigneeId`.
3. HTTP status and sanitized response body from create/update, followed by `GET /projects/:id/tasks` showing `assigneeId` and related `assignee.id/name`.
4. Status and sanitized result of `GET /projects/:id/members` for the same request, to distinguish a display lookup failure from missing persistence.
5. Under the QA user’s own authenticated session, the sanitized `GET /tasks/my` response after refresh; and the same route under a different employee’s session for the task assigned to QA.

Before a visibility implementation, the owner must decide:

- Should QA and DEV see all tasks for projects they belong to, or only tasks assigned to them? Should they be able to create tasks, edit their own tasks, assign/reassign, or delete?
- Which of Finance and client roles may see task titles/status, and should any client workspace configuration expose task lists?
- Are assignee names and email addresses visible to other project employees and client users?
- Which roles can view/manage project membership, and should membership be scoped strictly to the project organization?

## Final conclusion

**Inconclusive — exact additional evidence required.** The source does not show `assigneeId` being lost and the backend rejects invalid non-empty assignments instead of silently clearing them. A false “Unassigned” rendering path is confirmed when the member lookup is absent. My Tasks is correctly filtered server-side to the authenticated ID. Project-wide task visibility and mutation permissions are not role-restricted at the API layer, so the All Tasks visibility requirement is not currently enforced. A sanitized API trace and owner-approved role policy are required before an implementation can safely close both issues.

## Mission 23 implementation disposition

The earlier investigation was a point-in-time diagnosis. Mission 23 supplied the owner-approved role policy and closed the identified code gaps without changing database schema or migrations:

- SUPER_ADMIN, OPS, and PM can read and manage tasks in projects allowed by `ScopeUtils.projectScope`.
- QA and DEV receive only their own assigned tasks from project lists, My Tasks, search, analytics, task-related activity, readiness/metrics, time-entry views, and task custom-field reads. Their API updates are restricted to the `status` field on tasks assigned to their authenticated user. They cannot create, reassign, delete, alter custom fields, or manage project membership.
- QA can create assessment reports only when linked to a task assigned to that QA user; QA report reads/edits are likewise restricted to reports linked to their own active assigned tasks. DEV no longer receives report create/edit defaults.
- FINANCE, client roles, and VIEWER cannot read task endpoints or task-derived search/time-entry results. Their project pages no longer request project task lists.
- Project member endpoints require a manager role and an authorized, non-deleted project; member responses omit email and other unnecessary personal fields.
- The Tasks UI enforces the QA/DEV own-task view, offers status-only controls, renders a missing assigned user differently from an unassigned task, exposes member loading/failure/retry to managers, and separates a successful write from a failed list refresh.

Sanitized regression tests now cover role-policy helpers, project task filtering and mutation denial, member roster denial and minimal fields, QA task ownership in report creation, task-search visibility, Arabic UI labels, task status controls, assignee-state rendering, and refresh failure messaging. Verification results for Mission 23 are recorded in `docs/DGA_TASK_ASSIGNMENT_VISIBILITY_IMPLEMENTATION.md`.

No live browser session, production service, database, or deployed environment was accessed. Arabic strings and logical start/end alignment are covered by frontend tests and the production build, but visual RTL/LTR behavior still requires owner-controlled browser verification after release. The original incident’s specific historical POST/PATCH payload and database state were not supplied; this implementation enforces the intended policy and resolves the source-level display path without claiming that the original record was changed.
