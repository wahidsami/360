# ARENA 360 — DGA Workflow and System Lifecycle Audit

**Audit date:** 2026-12-14

**Repository:** `https://github.com/wahidsami/360`

**Branch / HEAD:** `main` / `28ceceacd4432d85cbbfcacafd736dcea6e0adfb`

**Mode:** Read-only investigation. No implementation, database access, migration, production operation, commit, or push was performed. The only repository change is this audit report.

## A. Executive summary

The source supports the core assessment sequence: a project is linked to a client; the client can have a published Accessibility Audit version assigned; a project-scoped user can create a report; report entries store service, category, page URL, severity, description, recommendation, and evidence; authorized staff can review, publish, and export PDF; client users are limited to published client-visible reports. QA has the intended report creation, editing, entry-editing, and export defaults without administrator permissions.

The owner's “Unassigned” task evidence is consistent with the API receiving an absent or empty `assigneeId`: the task service intentionally converts either to `null` and persists the task. The current UI and API otherwise pass the selected project-member `userId` through to `Task.assigneeId` without a transformation. Therefore, the database value is explainable from source, but the precise reason the owner's selection did not reach the API is **unverified** without the task IDs and request/response evidence. The successful-looking UI can obscure failed saves because the modal closes without awaiting the save promise.

Two workflow gaps are confirmed. Task notifications carry `?tab=tasks` and a task `entityId`, but `ProjectDetails` does not read the query or select the task; the entity ID is not used by the notification navigation helper when the link URL is accepted. Also, `ProjectReport` has no task relationship and the report creation contract has no task ID. A report is currently project-associated only, so a report cannot reliably document which of several assessment tasks or target sites it belongs to.

Duplicate client tool assignments are possible. The database has no unique key for a client/template/version assignment, client creation can automatically add a default assignment, and the admin assignment endpoint always inserts another record. This is a plausible explanation for the two Beta Inc rows described by the owner, but the actual row history was not supplied. Exact duplicate rows generally resolve to the same template/version, though they appear twice and make selection/default behavior ambiguous.

The reported `TypeError: M is not a function` remains untraced. The current source imports `api`, the project-tab barrel exports the components used by `ProjectDetails`, and discussion socket acknowledgement is a valid request/response pair. The current Vite build succeeds and emits hashed assets, but this repository has no frontend sourcemap configuration and the owner did not provide a complete stack frame with line/column or the deployed asset URL/hash. The repository therefore cannot establish whether production is serving this build. The Recharts warnings originate from chart components in dashboard/analytics source, not `ProjectDetails` or `OverviewTab`; the supplied evidence is insufficient to establish whether their container sizing causes a separate visual problem. Extension warnings should remain unattributed.

**Release assessment:** Not ready to present as a reliable end-to-end DGA workflow until the task assignment handoff and Project Details runtime failure are reproduced and closed, and until the task/report association decision is implemented and verified. No production behavior was changed or independently observed during this audit.

## B. Repository, architecture, and source-controlled state

- `origin` is `https://github.com/wahidsami/360`; branch is `main`; HEAD and `origin/main` are `28ceceacd4432d85cbbfcacafd736dcea6e0adfb`; the worktree was clean before the audit.
- Recent history inspected: `57c31e7` added the Lab profile and durable evidence links; `5b19c8c` added the QA task/default-filter and client website-target follow-up; `28cecea` added the SUPER_ADMIN-only Accessibility Tool navigation item. Earlier `cd0393d` restored the Projects table View action. Existing changes were left intact.
- Frontend: React 18 + TypeScript + Vite, React Router `HashRouter`, i18next, Vitest. API: NestJS + Prisma + PostgreSQL, Jest. Frontend routes are in `src/App.tsx`; project navigation and role-based tabs are in `src/components/Layout.tsx`, `src/services/permissions.service.ts`, and `src/pages/ProjectDetails.tsx`.
- Prisma source has migrations through `20261214130000_add_digital_inclusion_lab_profile`. The last two source migrations add nullable `ProjectReport.userNotes` and nullable `Org.digitalInclusionLab` JSONB. They are present in source control and reflected in `schema.prisma`. **Applied migration state is unknown:** no database was queried.
- Production API startup (`arena360-api/scripts/start-prod.js`) runs `prisma migrate deploy` before the API starts. Consequently a future owner-controlled deployment can apply any unapplied source migrations; do not infer that production already has either latest migration.
- Current route protection is preserved in source: `/app/admin/report-templates` is wrapped in `RoleProtectedRoute` for `SUPER_ADMIN`; the matching sidebar link is now shown only to that role and uses the translated `accessibility_tool` label. Project Details is authenticated by the parent `/app` route. The stable evidence viewer is also under that authenticated route.
- A standard production frontend build of this exact HEAD succeeded. It emitted `ProjectDetails-DvLZvEhQ.js`, `index-DYDF_6Aj.js`, and an `index.html` referencing the generated assets. No source map was emitted. The build only changed ignored `dist` output; no source file was edited. No tests were run as part of this read-only audit.

## C. Workflow inventory and role/permission matrix

### User lifecycle

1. The Users Admin form accepts a role, optional custom permissions, and a client association for client roles. The UI route is SUPER_ADMIN-only.
2. `UsersService.create` stores the role and custom permission array. Without a supplied password it creates a random unusable password hash and an invite with a 72-hour expiry; accepting the invite sets a password and marks the invite used. The schema defaults `User.isActive` to true.
3. `/auth/login` validates email/password and issues a JWT whose `sub` is the user ID. `/auth/me` returns `req.user`; `JwtStrategy` reloads the user by `payload.sub`, including membership relations.
4. Frontend `AuthContext.can/hasPermission` combines the frontend role defaults and `user.customPermissions`. API `PermissionsGuard` combines its role defaults and the same database custom-permission array. `ReportBuilderService.hasPermission` uses the API role defaults plus custom permissions for report publication.
5. Page/route role checks, project-tab visibility, and API permission checks are separate layers; custom permissions do not override every role-only route or tab decision.

**Confirmed lifecycle defect:** neither `AuthService.validateUser` / `login` nor `JwtStrategy.validate` rejects `isActive === false`. The UI can mark an account inactive, but existing credentials can still establish a session and the JWT strategy continues to accept it. This is a source-confirmed access-control gap, not a claim that the owner's QA account is inactive.

**Role surface relevant to reporting**

| Role | Project visibility / workspace | Accessibility report actions from role defaults | Tool and user administration |
|---|---|---|---|
| SUPER_ADMIN | Organization-wide project scope; all project tabs | Create, edit report, edit entries, export, publish | Tool templates/assignments, users, roles; tool route is explicitly SUPER_ADMIN-only |
| OPS | Organization-wide project scope | No report create/edit/export/publish default | Workspace templates; user API also permits OPS although Users Admin page route is SUPER_ADMIN-only |
| PM | Organization-wide project scope | Create, edit report, edit entries, export, publish | User API also permits PM although Users Admin page route is SUPER_ADMIN-only |
| QA | Restricted project/client scope from membership records; Tasks is default landing | Create, edit report, edit entries, export; no publish default | No tool-admin route |
| DEV | Restricted project/client scope from membership records; Tasks is default landing | Create, edit report, edit entries; no export/publish default | User API also permits DEV although Users Admin page route is SUPER_ADMIN-only |
| FINANCE | Restricted project/client scope; read-only project Reports tab | No create/edit/export/publish defaults | No tool-admin route |
| CLIENT_OWNER | Client membership-based client/project visibility | Client-visible published report reading only | No tool or user admin |
| CLIENT_MANAGER | Client membership-based client/project visibility | Client-visible published report reading only | No tool or user admin |
| CLIENT_MEMBER | Client membership-based client/project visibility | Client-visible published report reading only | No tool or user admin |
| VIEWER | No report permissions by default | No report permissions | No tool or user admin |

Client-facing report listings and report access are further limited to `status=PUBLISHED` and `visibility=CLIENT`. QA can submit a draft to review; API logic reserves approval, publication, archive, and reopening for a role with `PUBLISH_PROJECT_REPORTS`.

**Frontend/API permission differences found:** frontend `ROLE_PERMISSIONS` omits `VIEW_FINANCIALS` for OPS and FINANCE, while API `ROLE_DEFAULT_PERMISSIONS` includes it for both. Frontend QA defaults omit `VIEW_CLIENTS`, while API QA defaults include it. These do not change QA report-create defaults, which agree across both layers, but can produce a hidden UI/API permission mismatch in those other sections. `PermissionsService` tab visibility is role-driven, not the union of custom permissions.

**Admin route/API mismatch:** the Users Admin route is SUPER_ADMIN-only, but the `UsersController` class permits SUPER_ADMIN, OPS, PM, and DEV for create/update/invite/permission routes. Direct API calls by those other roles are therefore accepted by the source guard unless another uninspected deployment policy intervenes. Treat the intended privilege boundary as an owner decision; do not assume sidebar hiding is API authorization.

### Client and project lifecycle

`ClientCreate` / `ClientEdit` write `Client.website`; the API persists it on `Client`. A `Project` has a required `clientId` relation and `ProjectCreate` selects the client. New projects are created with the current user as a `ProjectMember`. The project detail flow loads `api.clients.get(project.clientId)` and passes `client.website` to `TasksTab`, where Mission 11 displays it as the assessment-target link.

This makes the client website the current **authoritative shared website value**, but not necessarily the authoritative target of each assessment. One client can have multiple projects or tasks against different domains/subdomains; the project and task schemas have no URL field. The current link is the client website, is read-only from the Tasks tab, and can be absent or differ from a task-specific audit scope. Each report finding has a `pageUrl`, which is a finding-level observation and does not replace the task's target.

`ScopeUtils.projectScope` always scopes by the authenticated organization and then allows matching project IDs or client IDs from the user's memberships. QA/DEV/FINANCE are restricted internal roles; client roles receive client IDs through `ClientMember`. `ProjectsService.findOne` and the report service use this scope. Thus an existing project-client foreign key is necessary, but the request that creates the project is not independently checked in `ProjectsService.create` for `client.orgId === user.orgId` before connecting the client. Similarly, task creation/update does not validate that a non-null assignee belongs to the same organization or project team. Normal UI choices come from scoped client/member lists, but the API should enforce these invariants before considering the chain robust.

### End-to-end data flow

```mermaid
flowchart LR
  A[SUPER_ADMIN creates/invites user<br/>User role + customPermissions] --> B[User accepts invite / logs in<br/>JWT sub = User.id]
  A --> C[Client profile<br/>Client.website]
  C --> D[Project<br/>Project.clientId]
  A --> E[Published Accessibility Audit version]
  E --> F[Client assignment<br/>orgId + clientId + template/version + active/default]
  D --> G[Project team<br/>ProjectMember.userId]
  G --> H[Task assignment<br/>Task.assigneeId]
  H --> I[QA My Tasks / project Tasks]
  I --> J[Accessibility report<br/>ProjectReport.projectId]
  F --> J
  J --> K[Report entries<br/>pageUrl, severity, category, recommendation]
  K --> L[Evidence files<br/>FileAsset + ProjectReportEntryMedia]
  J --> M[Review / approval / publication]
  M --> N[PDF export<br/>ProjectReportExport + FileAsset]
  N --> O[Client access when published/client-visible]
  K -. "No taskId relation currently" .-> H
```

| Stage | Actor | Page / API | Data read or written |
|---|---|---|---|
| User setup | SUPER_ADMIN (UI); API currently has broader role guards | `/app/admin/users`, `/admin/users` | `User.role`, `customPermissions`, `isActive`, `UserInvite` |
| Client setup | Authorized internal user | `/app/clients/new`, `/clients` | `Client.website` and client profile |
| Project setup | Internal project manager/admin | `/app/projects/new`, `/projects` | `Project.clientId`, organization ID; initial `ProjectMember` |
| Team assignment | Project manager/admin | Project Team tab, project members API | `ProjectMember.userId` / `role` |
| Task creation | Task manager | Project Tasks tab, `/projects/:id/tasks` | `Task.assigneeId` (nullable), task fields; notification uses persisted assignee |
| QA discovery | QA | Project Tasks tab or `/app/my-work`, `/tasks/my` | `Task.assigneeId = req.user.id`, authorized project scope |
| Tool assignment | SUPER_ADMIN | `/app/admin/report-templates`, admin report-builder endpoints | `ClientReportTemplateAssignment` |
| Report creation | QA/DEV/PM/SUPER_ADMIN with report permission | Project Reports tab, `/projects/:id/project-reports` | `ProjectReport` tied to client/project/template/version/performer, **not task** |
| Findings/evidence | QA/editor while report is draft | Report workspace, project-report endpoints | `ProjectReportEntry`, `ProjectReportEntryMedia`, `FileAsset` |
| Review/publication | PM/SUPER_ADMIN or any permitted publisher | Report workspace/API | `ProjectReport.status`, `visibility`, `publishedAt` |
| Export/client access | Export-authorized internal role; client after publication | PDF endpoint; client report listing/evidence endpoint | `ProjectReportExport`, project/client-visible assets |

## D. Findings matrix

The owner supplied textual observations in the Mission 12 brief, not task IDs, screenshots, HAR/network captures, database rows, complete console frames, or production asset hashes. “Observed” below means the text supplied by the owner; it is not independently reproduced production evidence.

| ID / Priority | Owner-observed symptom and evidence | Source finding / root cause | Confidence / impact | Smallest recommended correction |
|---|---|---|---|---|
| F-01 / P0 | “scan a website” and “Database Schema” display Unassigned; QA My Tasks is empty. Evidence is the brief's text only. | `TasksTab` correctly uses `member.userId` as the select value and stores it in `selectedTask.assigneeId`. `handleSave` passes that object to `ProjectDetails.handleUpsertTask`; create/update APIs preserve `assigneeId`; `normalizeTask` spreads the backend object and retains the scalar; JWT `req.user.id` and member/task references all use the same User primary key. However, the field is optional; `TasksService.create/update` normalizes empty/missing IDs to `null` and persists successfully. The shown state therefore means persisted `assigneeId` is null. Source cannot prove why the selected value was empty/missing for the two observed rows. | Persisted null mechanism confirmed; cause of UI selection loss unverified. P0 because the main QA task workflow is blocked. | Capture the actual select value, POST/PATCH payload, response, and DB row for one new task. Then add server validation for same-tenant eligible user/project membership, and a UI save state that awaits/catches the mutation and keeps the modal open on failure. Do not retroactively assign the two records without owner confirmation. |
| F-02 / P1 | Task assignment was selected but visible record remained Unassigned. | API does not validate that a non-null assignee belongs to the project/org. Empty/missing is accepted and becomes null. Notifications are triggered from the returned persisted `task.assigneeId`, not the unsaved dropdown; null means no assignment notification. Notification write errors are swallowed in the service. The UI calls `onUpsert` without awaiting it and closes the modal immediately. | Source-confirmed validation/feedback gaps; cannot tie them to the specific two records. | Validate assignee existence, `orgId`, and project membership before persistence; reject invalid non-empty IDs rather than nulling them. Await the save and show success only after refresh/response. Make notification failure observable separately from task persistence. |
| F-03 / P1 | Clicking a task notification opens a project, but not the relevant task. | Task notification stores `linkUrl=/app/projects/:projectId?tab=tasks`, `entityType=task`, and `entityId=taskId`. `getNotificationDestination` accepts and returns the safe path/search, so it does not use the task entity fallback. `ProjectDetails` reads only `projectId` from route params and never reads `tab` or task ID; its tabs are React state. `MyWork` task cards also navigate only to the project URL. No task focus/selection is implemented. | Confirmed. Query may remain in URL, but no component consumes it. | Parse validated `tab` and `taskId` on project entry; for a task notification select Tasks and identify/focus the matching row/card without changing its assignment filter. Preserve fallback when task is deleted/inaccessible. Make My Work cards target the same task-aware route. |
| F-04 / P1 | Admin showed two active Beta Inc / Accessibility Audit v1 rows, one default. | No unique constraint exists on `ClientReportTemplateAssignment`. `ClientsService.create` can auto-create an active/default assignment for the current published active tool. `createClientAssignment` always inserts; it validates the selected version is published but does not look for an existing assignment. Admin manual assignment after auto-assignment can therefore create a duplicate. Default-reset and create are not one transaction, so concurrent default assignments can race. | Duplicate creation possible confirmed. Automatic-plus-manual as the origin of the observed pair is probable, not proven without timestamps/audit data. | Define one record per org/client/template/version. Use an idempotent upsert and serialize default changes. Enforce one active default per org/client/template (PostgreSQL partial unique index if that rule is desired). For existing rows, inspect exact IDs/versions/timestamps; retain one canonical row, deactivate duplicate exact rows, and retain distinct versions only if intentionally offered. Do not delete or modify production data in this audit. |
| F-05 / P1 | QA expects each report to document a specific assessment task; projects may have several tasks/sites. | `ProjectReport` contains `projectId`, `clientId`, template/version, performer and report fields, but no `taskId`. `CreateProjectReportDto`, `api.reportBuilderProjects.createProjectReport`, ReportsTab modal, list cards, and workspace have no task selection/context. Current relationship is Project → Report → Entries → Evidence only. | Confirmed missing relationship. Report/task association cannot currently be stored or displayed. | Add optional nullable `ProjectReport.taskId` relation to Task and validate the task belongs to the same project and authorized tenant. Recommend one task → many reports (initial/follow-up assessments), each report → one task; findings remain within that report and do not span tasks. Leave existing report `taskId=null`; do not guess historic mappings. Add task context to report creation and display it in list/workspace. When opened from a task, preselect it; when opened from Reports, require/allow a task choice for QA. |
| F-06 / P0 | `TypeError: M is not a function` in compiled ProjectDetails; tab fallback. Earlier `api is not defined`. | Current `ProjectDetails.tsx` imports `api`; `ProjectTabs.tsx` exports the named tab components it imports; the discussion ack callback matches a server handler returning `{ok, projectId}`. `ProjectDetails` has one `ErrorBoundary` around the entire tab content, so a synchronous render exception replaces all tab content with the generic fallback. The exact `M` call cannot be inferred from the minified symbol alone. Build source maps are not enabled; no line/column, complete frame URL, project data, or deployed asset hash was provided. | `api` and ack source paths are not current source defects; exact runtime root cause and stale-bundle hypothesis unverified. High impact because both roles reportedly lose the workspace. | Obtain the full browser stack including deployed `ProjectDetails-*.js:line:column`, asset response URL/hash, and a sanitized project payload. Rebuild with sourcemaps for symbol mapping and reproduce in a clean profile. Verify actual deployed hash against the build. Inspect the first failing source expression before changing code; do not suppress the exception. |
| F-07 / P1 | Account activation/deactivation in lifecycle may not match actual access. | `UsersService` sets/stores `isActive`, but `AuthService.validateUser/login` and `JwtStrategy.validate` do not reject inactive accounts. An inactive user with valid credentials can obtain a token and continue authenticated requests. | Confirmed source behavior; no claim that the tested QA account is inactive. | Enforce `isActive` in credential validation and JWT validation, revoke/expire existing sessions when policy requires it, and add API tests. |
| F-08 / P1 policy check | Finance has a read-only project Reports tab; owners ask whether report permissions apply consistently. | The `FINANCE` project workspace includes `reports` and marks it read-only. `listProjectReports` restricts visibility/status only for client roles; other roles with project scope can receive internal/draft reports. Controller list endpoints have authentication/project-scope checks but no explicit `VIEW_PROJECT_REPORTS` permission. | Confirmed behavior; whether Finance should read internal drafts is an owner policy decision. | Confirm whether Finance should see internal/draft reports. If not, add server-side view permission and filter, not only a hidden UI action. Keep published client access separate. |
| F-09 / P1 integrity | Client → Project relationship is assumed to identify the website and assignment client. | Project has required `clientId` and the UI presents authorized client choices, but `ProjectsService.create` connects the supplied client ID without explicitly checking that the Client has the same `orgId`. Foreign keys alone do not enforce tenant equality. Task services likewise do not enforce assignee tenant/team membership. | Source-confirmed validation omissions; no cross-tenant data was inspected or observed. | Add same-tenant client/assignee checks at API boundaries before writes. Ensure existing data is reviewed before adding stronger DB constraints. |
| F-10 / P2 | Recharts reports width(-1)/height(-1). | `ProjectDetails` and `OverviewTab` do not import Recharts. Recharts is used by `AdminDashboard` and `Analytics`; some AdminDashboard containers use `height="100%"`. Thus the chart warning is not the direct source of the ProjectDetails `M` exception in this checkout, but it may indicate an independent zero-size chart parent on a dashboard route. | Separate chart-sizing problem probable; exact route and visual consequence unverified. | Reproduce on the route that emits it with measured parent dimensions; then assign explicit/minimum parent height or defer chart mount until measurable. Do not treat it as the ProjectDetails root cause. |
| F-11 / P2 | Repeated “readiness and metrics marked stale” console output. | `refreshReadiness()` deliberately logs this when a mutation occurs outside Overview; it sets a stale flag so metrics reload next time Overview opens. This is informational behavior, not a repeated API error. | Confirmed source behavior. | No product correction needed unless owner wants reduced development diagnostics; do not suppress actual errors. |
| F-12 / unverified | `contentscript.js` MaxListeners and `ObjectMultiplex` orphan-stream warnings. | No matching Arena 360 source path found. The warning names are consistent with browser-extension context, but this audit did not run a clean browser profile. | Unverified / do not attribute to Arena 360. | Reproduce with extensions disabled and compare console source URLs. |

### D1. Task assignment diagnosis in detail

The ID chain itself is consistent:

```text
ProjectMember.userId (member user primary key)
  → <option value={m.userId}>
  → selectedTask.assigneeId
  → ProjectDetails.handleUpsertTask
  → api.projects.createTask / updateTask JSON assigneeId
  → TasksService data.assigneeId
  → Prisma Task.assigneeId
  → GET project tasks normalizeTask (spreads assigneeId unchanged)
  → TasksTab compares task.assigneeId === AuthContext user.id
  → GET /tasks/my filters assigneeId: req.user.id
```

`AuthContext` loads `/auth/me`; API `JwtStrategy` resolves `payload.sub` back to the same `User.id`. `api.projects.getMembers` maps backend `m.userId` without substitution. No ID casing or nested `assignee.id` comparison is used for the filter.

The currently visible `Unassigned` text is produced when `task.assigneeId` is empty/falsy or no corresponding member row exists. The backend's explicit `if (!data.assigneeId) data.assigneeId = null` means an empty/omitted selection is a valid create/update and becomes a persisted unassigned task. This is the exact source-level mechanism consistent with the observed record.

It is **not** possible to state from this repository why the QA selection was empty in the two observed save requests: source code does not include production request logs or database values. If the UI had submitted a nonempty valid QA `userId`, current source should persist it; a nonempty invalid ID should fail Prisma's relation write rather than silently clear it. The most useful owner evidence is: task ID, timestamp, selected option value at submit, sanitized request payload, response body/status, and the task row's `assigneeId`/`updatedAt`/`projectId`. Check whether QA was present in the actual project-member options at the time. Existing unassigned tasks should not be changed without owner direction.

The task select is optional and defaults to `Unassigned`. `handleSave` only checks that the title is present; it does not require an assignee. It invokes `onUpsert` without awaiting it and closes the modal immediately. This does not by itself explain a null row if a real ID was selected, but it can make a failed request look like a completed form interaction. Notification creation uses the persisted returned task assignee; a null assignee means no notification is attempted. Notification errors are caught and discarded, so successful assignment persistence and successful notification delivery are not separately surfaced.

`GET /tasks/my` intentionally ignores the frontend `userId` argument and uses authenticated `req.user`, which is the safer source of identity. It filters `deletedAt:null` plus project scope. The project Tasks tab filters its already scoped project task list by exact scalar ID. Therefore both views correctly exclude truly unassigned tasks. QA project access is limited by organization and project/client membership scope; a project that is not in the QA user's effective scope will not be opened or returned.

### D2. Notification route diagnosis

The task service stores a project URL with `?tab=tasks` and stores the task ID in `entityId`. `getNotificationDestination` validates that the path is internal and returns its pathname, search, and hash. Since that valid URL wins, the helper does not use `entityId` as a fallback. `NotificationsDrawer` then calls `navigate(destination)` and discards the notification object as route state.

`ProjectDetails` uses `useParams()` for `projectId` only; it does not parse `useSearchParams()` or a task ID. Its role landing behavior selects Tasks for QA/DEV, but other roles land on Overview. Even for QA, no code finds, selects, highlights, scrolls to, or opens the requested task. An unassigned task is absent from the QA “My Tasks” filter. `MyWork` task-card clicks likewise navigate only to `/app/projects/:id`. The observed project-level navigation is therefore expected from current source; task-level navigation is absent.

### D3. Client assignment diagnosis

`ClientReportTemplateAssignment` has a surrogate `id`, foreign keys, and non-unique indexes only. Admin assignment creation verifies that the selected version is published, resets other defaults when requested, then unconditionally calls `create`. It can create another row with the same `(orgId, clientId, templateId, templateVersionId)`.

There is also an automatic path: when `ClientsService.create` finds an active accessibility tool with a published version, it creates an active/default assignment for the new client. If an administrator then assigns the same published version through the management page, the second active row is expected under the current API. This path is a credible explanation for the Beta Inc duplicates but requires knowing when that client was created and whether it was created by this service path.

`listAvailableTemplates(projectId)` first applies authorized project scope, then filters assignments by `user.orgId`, `project.clientId`, `isActive:true`, and the canonical template code/category. It does not de-duplicate or check `templateVersion.isPublished`. QA and SUPER_ADMIN call the same query; their allowed project scope differs, but their assignment filter does not. ReportsTab displays every active row, selects the first default (otherwise first row), and sends selected template/version IDs. `createProjectReport` then uses `findFirst` by org/client/template/version/isActive. For two exact duplicate rows of the same version, the report still records the same template/version, so the duplicate mainly creates duplicate cards/options/counts and ambiguity; no assignment ID is recorded on the report. Different versions remain different choices. Older assignments to a version that was later unpublished remain eligible because active-template listing and report creation do not require `isPublished` at use time; whether that is intended version pinning or stale assignment is a product policy choice.

## E. Accessibility report lifecycle and task association

1. ReportsTab reads active client assignments and project reports through separate authorized APIs.
2. The create modal selects an assignment, title, visibility, output locale, and optional scope description. It has no task selector/context.
3. The API checks project access, confirms an active assignment for the same org/client/template/version, verifies the performer is active and in the same org, and creates `ProjectReport` with `orgId`, `clientId`, `projectId`, template/version, performer, output locale, title/description, status, and visibility.
4. Report workspace loads a report by report ID; draft entries store service/module, issue title/description, severity, category/subcategory, `pageUrl`, recommendation, status, and custom row data.
5. Evidence uploads require report/entry access and draft status; API creates a project-scoped FileAsset with uploader ID and an entry-media link.
6. QA can submit draft to `IN_REVIEW` under current logic. Roles with publish permission can approve/publish/archive/reopen. Publishing forces client visibility and promotes linked report evidence/export assets to client visibility.
7. PDF export renders current report data, stores a `ProjectReportExport` with language/version, and returns a one-hour signed download URL. Older already-generated PDFs are immutable stored artifacts; they are not silently regenerated when renderer/link logic changes.

The data model supports only `Project → ProjectReport → ProjectReportEntry → ProjectReportEntryMedia` today. Existing reports remain valid if a future optional `taskId` is added; they should remain null, with no inferred backfill. Recommended relationship: Task has many reports, each report has zero-or-one task. That allows a task to have initial and follow-up assessment reports and avoids mixing findings from unrelated task/site scopes in one report. Enforce same-project membership in service validation, preferably with an appropriate composite relation/constraint if practical. Add a display of task title/target to report cards and report workspace. The direct Reports-tab path should offer authorized assigned assessment tasks; the task-origin path should preselect the task.

## F. Evidence, report exports, and deployment dependencies

- Upload path: report and entry are checked with organization, project scope, soft-delete state, and report visibility. The file is written to object storage; `FileAsset` records `orgId`, project, `uploaderId`, `EVIDENCE` category, visibility, storage key, MIME, and size; `ProjectReportEntryMedia` links it to the entry.
- Stable evidence path: PDF HTML uses `/#/app/evidence/:mediaId`, not a temporary signed object-store URL. `EvidenceViewer` runs inside the authenticated app and requests the authenticated API endpoint. API evidence lookup checks media/entry/report not deleted and file asset organization; then `ensureProjectReportAccess` checks report tenant/project visibility. Client users are accepted only for published, client-visible reports. The response is `private, no-store` and safe inline content excludes SVG.
- PDF base URL resolution: `FRONTEND_URL`, then first `COOLIFY_URL`, then first `COOLIFY_FQDN` as HTTPS; development fallback is localhost only. Production with none of these settings throws `ServiceUnavailableException`. This audit did not inspect actual production environment values. The deployment owner should confirm the configured value is the public **frontend** origin, not an API-only hostname.
- Existing generated PDFs are stored exports. They preserve the links generated at their creation time; older PDFs with signed evidence URLs may need regeneration after owners confirm the new base URL and deployment.
- Client list Excel export is a real `.xlsx` ZIP/XML workbook built in browser code. It carries the selected client rows and associated project counts, and sets worksheet RTL for Arabic. Client PDF is a localized HTML print/save flow (`window.print`), not a server PDF generator. Both use the currently filtered client rows. There is no source evidence of a separate Excel export for accessibility assessment reports; the accessibility report export is PDF.
- Client KPI/export reads are made through authorized client/project APIs, and the helper counts distinct project IDs belonging to loaded clients. Client list requests include archived clients for KPIs but exclude deleted clients at the API. The KPI title explicitly says total includes archived; active and inactive count those statuses exactly. Default table filtering hides archived clients. Exports use the filtered rows.
- Digital Inclusion Lab profile is stored on `Org.digitalInclusionLab` as JSONB, localized English/Arabic, editable through Settings, and displayed from saved profile on Dashboard. Booking destinations are validated as HTTPS by the API and revalidated before dashboard link rendering. Source migration is `20261214130000_add_digital_inclusion_lab_profile`.
- The other latest migration is `20261214120000_add_project_report_user_notes`; `ProjectReport.userNotes` is separate from description and the report renderer includes nonempty notes. Both migrations are source-controlled and apply in timestamp order, but actual environment status was not checked.
- Accessibility Tool navigation and route are present in current `main`; the recent focused test file confirms SUPER_ADMIN visibility/navigation and the Arabic label. Global document locale sets `lang`/`dir`; shared keyboard/table navigation, Semantic Browser, spoken guidance, and Push-to-Talk remain in source and were not modified.

## G. Project Details runtime investigation

### What current source/build establishes

- `ProjectDetails.tsx` explicitly imports `{ api }` from `../services/api`; the previous `api is not defined` message does not match this source snapshot.
- The `ProjectTabs.tsx` barrel has named exports matching the `ProjectDetails` imports (Overview, Milestones, Updates, Discussions, Files, Team, Findings, Reports, Time, Timeline, Sprints, Activity, and the environment placeholder). No missing named component export was found in this import set.
- `ProjectDetails` tab content is surrounded by one `ErrorBoundary` and one `Suspense`; a synchronous render error in any active tab replaces the whole tab-content region with `m08_tab_error`. This explains the generic fallback, but not the original exception.
- Discussion `socket.emit('project-discussions:join', data, callback)` expects `{ok?:boolean}`. The API gateway's join handler returns `{ok:false}` on denied/error or `{ok:true, projectId}` on success. This is a valid Socket.IO acknowledgement pattern. The callback then marks room state and calls `silentCatchUp`; this audit did not reproduce an unhandled rejection from that async callback.
- Repeated stale readiness/metrics messages are emitted deliberately by `refreshReadiness` after mutations outside Overview; the stale flag triggers a later refresh on Overview entry.
- No Recharts imports exist in ProjectDetails or OverviewTab. Recharts lives in AdminDashboard and Analytics. This makes the observed chart warning independent in source location, not a demonstrated cause of the project rendering failure.
- The exact HEAD frontend build succeeded and emitted a hash-named ProjectDetails chunk. Vite config does not enable `build.sourcemap`; the generated build has no `.map`. Repo root Dockerfile is for the API image, and this checkout contains no definitive frontend hosting/cache configuration from which to verify the production-served hash.

### What remains unknown and required evidence

The supplied error has no script URL, source line/column, complete stack, request payload, or deployed asset hash. `M` is a minifier-local symbol and is not enough to name a source function. The local generated bundle cannot be compared with the deployed one because no production response header/body or network asset URL was supplied. Therefore stale deployment is plausible but unverified; no root cause should be assigned to source data, callback mapping, component import, browser extension, or cache yet.

For a conclusive follow-up, provide:

1. Full DevTools stack frame including exact `ProjectDetails-*.js` URL, line, column, and preceding caller frames.
2. The Network response URL and response headers for `index.html`, the ProjectDetails asset, and its referenced chunks; deployed filenames/hashes and release commit.
3. Sanitized project JSON plus the responses for members, tasks, milestones, findings, reports, and overview metrics for the failing project.
4. Browser/version, role, locale, whether Overview fails before/after switching tabs, and console capture from a clean profile with extensions disabled.
5. If mapping minified runtime: generate sourcemaps for the exact deployed commit/build or provide the matching build artifact. A newly generated unrelated source map cannot map the already deployed bundle.

The extension warnings (`contentscript.js`, `ObjectMultiplex`) should be tested separately in an extension-free profile. The i18next Locize notice is informational.

## H. Other customer workflow integrity review

| Requirement | Current source path and relationship | Audit result / limitation |
|---|---|---|
| Client KPIs | `Clients.tsx` + `summarizeClientDataset` | Tenant-scoped client/project API data; distinct project IDs; total includes archived; deleted records are filtered by API. No runtime customer dataset was inspected. |
| Client Excel/PDF | `Clients.tsx` + `clientExports.ts` | Filtered rows feed a real OOXML `.xlsx`; PDF is print/save HTML. This does not imply accessibility-report XLSX exists. |
| Notification navigation | `NotificationsDrawer` → `getNotificationDestination` | Read state is updated when possible; safe same-origin paths only. Task-specific query/entity handling is incomplete as F-03. |
| User notes | Report workspace → `UpdateProjectReportDto` → `ProjectReport.userNotes` → HTML/PDF renderer | Distinct nullable field; empty existing reports remain valid; content is included in exports when nonempty. Latest source migration adds the column. |
| Digital Inclusion Lab | Settings → org profile API/JSONB → Dashboard | Bilingual profile and services; HTTPS booking link validation; saved content displayed. Actual organization content/booking validity is not independently verified. |
| Arabic/English | `src/services/i18n.ts`, locale sync, report locale output | Source includes both languages and RTL/LTR synchronization. No new localization modifications made. |
| Accessibility | Layout skip/focus navigation, Semantic Browser, table navigation, spoken guidance, Push-to-Talk | Existing source/test suites cover these capabilities; no accessibility execution was performed during this read-only audit. |
| Stable evidence links | Report HTML renderer → authenticated evidence viewer | Current export path uses stable viewer route with tenant/report access checks; old exported PDFs retain their historic contents. Actual `FRONTEND_URL`/Coolify value unverified. |

## I. Prioritized remediation plan

### P0 — unblock core QA demonstration

1. Reproduce task creation with a new disposable QA task while recording select value, payload, response, and persisted row. Then require/validate a legitimate same-tenant/project assignee when the workflow expects assignment; await save and show failure rather than closing optimistically.
2. Reproduce the Project Details crash with the exact deployed bundle and map its precise stack frame before changing source. Verify source-map/build identity and fix the first concrete source/data fault.
3. Acceptance-test QA project access and My Tasks using an assigned, persisted task; verify the assignee notification and reopen/refresh behavior.

### P1 — correct associations, destinations, and authorization boundaries

1. Add task-aware notification navigation (tab + task ID) and task focus/identification; exercise both QA and admin roles and deleted/inaccessible tasks.
2. Approve and implement optional `ProjectReport.taskId` with same-project validation, migration, backward-compatible nulls, creation-from-task context, direct Reports-tab task selection, and report-list/workspace display.
3. Prevent duplicate client assignment records idempotently; establish the one-default rule; review and deactivate confirmed duplicates using an owner-approved data operation after inventory.
4. Enforce active-user login/session checks; bring Users API role guards and organization scoping in line with the SUPER_ADMIN-only user management route if that is the intended policy.
5. Decide whether Finance should see draft/internal project reports. Align API visibility with the confirmed policy.
6. Enforce same-tenant client-project and task-assignee membership at API boundaries.

### P2 — target clarity and independent presentation issues

1. Decide whether client website is a sufficient default or whether each assessment task needs its own URL. Given multiple sites per project are possible, prefer an optional task target URL if owners confirm this scope; do not reuse user-entered description as structured data.
2. Reproduce Recharts warnings on their actual dashboard route with parent dimensions and fix only if a visible chart defect is confirmed.
3. Confirm PDF frontend base URL and regenerate only exports that owners determine still contain unusable old evidence links.

## J. DGA end-to-end acceptance checklist

- [ ] Super Admin creates a QA account; role, optional permissions, invitation status, and activation state are correct.
- [ ] An inactive account cannot log in or reuse an existing token after deactivation policy is applied.
- [ ] QA is in the intended project scope and can open that project, but cannot open another tenant's/project's data.
- [ ] Client profile website is correct; the project points to that client; task-specific URL behavior is explicitly decided.
- [ ] Create and edit a task with QA selected; inspect request payload and persisted `assigneeId`; verify it equals the authenticated QA `User.id`.
- [ ] Invalid, cross-tenant, or non-project assignees are rejected rather than silently converted to Unassigned.
- [ ] QA sees the task in Project Tasks → My Tasks and `/app/my-work` after refresh; unrelated tasks remain absent.
- [ ] Assignment notification is persisted for the actual assignee; click opens correct project, Tasks tab, and identifies the requested task. Test a deleted/inaccessible task fallback.
- [ ] Client assignment inventory contains one expected active/default assignment for the selected published version; duplicate handling has been explicitly tested.
- [ ] QA can load the same assigned tool as Super Admin, create a report, and the report visibly records the task association and target.
- [ ] Report entry supports service/module, page URL, WCAG category/subcategory, severity, description, recommendation; evidence upload survives save/reopen.
- [ ] QA can submit draft for review but cannot approve/publish; authorized publisher can approve/publish; verify client users cannot access drafts/internal reports.
- [ ] Arabic and English preview/PDF output is readable; export contains findings, notes, and stable evidence links.
- [ ] A client account can open only published client-visible report/evidence and cannot access internal/draft/private media.
- [ ] Verify client KPI/export filters, Arabic XLSX RTL and print/PDF separately from accessibility assessment PDF export.
- [ ] Reproduce project Overview and each major tab on the exact release build for both Super Admin and QA with source-mapped console evidence; verify deployed asset hashes.

## K. Deployment considerations and owner dependencies

- No migration was run. Source contains at least these latest pending candidates: `20261214120000_add_project_report_user_notes` and `20261214130000_add_digital_inclusion_lab_profile`. Whether production has applied them is unknown.
- `start-prod.js` runs `prisma migrate deploy` automatically before `dist/main`; any owner-controlled deployment can apply all unapplied migrations. Verify migration status/backups through the owner’s normal release process before deployment; this audit performed no such query.
- Stable PDF evidence export requires a correct frontend base URL from `FRONTEND_URL`, `COOLIFY_URL`, or `COOLIFY_FQDN`. Production values and public frontend host were not visible in this read-only audit.
- To resolve the two unassigned tasks, owner must provide the task IDs and a sanitized task creation/edit network request/response (including the submitted `assigneeId`) and confirm QA's project-member record at that timestamp.
- To identify the origin of Beta Inc duplicates, owner must provide the two assignment row IDs, client/template/version IDs, `assignedAt`, `assignedById`, `isActive`, `isDefault`, and client creation timestamp. Do not delete or deactivate until the intended active/default version is confirmed.
- To map the runtime error, owner must provide the full DevTools frame with asset URL/line/column and deployed asset hashes as listed in section G.
- No RAAWI X integration is present or recommended by this audit. This document makes no claim that any production/customer data has been corrected.

## Mission 14 addendum — 2026-12-15

This addendum preserves the original read-only audit and its historical repository/HEAD statements. Mission 14 started from a clean `main` worktree at `ffb53b89399e25b7f0877a31457962da60c3b954`, matching `origin/main`. Changes below are limited to the two verified source fixes and this documentation; no production service or database was accessed.

### Findings disposition

| Original finding | Mission 14 result | Closure status |
|---|---|---|
| F-01 / F-02 task save and assignment | A focused test proves a valid same-org client can proceed through project creation and a foreign-org client is rejected before `project.create`. This does not test QA task assignment in a running application. | Open for end-to-end QA acceptance; project/client tenant guard fixed in source. |
| F-03 task notification navigation | No change. | Open. |
| F-04 duplicate tool assignments | No production data inspection or mutation. | Open; owner inventory and canonical-row decision required. |
| F-05 report/task link | The three latest migrations all apply on the disposable database; task link/index/FK and nullable note/profile fields were inspected. | Migration behavior verified locally; user workflow acceptance remains blocked by full schema drift. |
| F-06 `M is not a function` | Exact `M` error remains untraced. Separately, the discussion socket catch-up path called `api` without importing it; a focused regression test reproduced `ReferenceError: api is not defined`. Added the import and the test now passes. | Distinct source defect fixed. Do not treat it as proof that F-06 is fixed; exact deployed asset URL/hash and complete stack remain required. |
| F-07 inactive-account access | No change. | Open. |
| F-08 Finance report visibility | No change; policy remains unresolved. | Owner policy decision required. |
| F-09 cross-tenant project/client relation | `ProjectsService.create` now requires a non-deleted client in the actor's organization before creating the relation. Test rejects cross-org client and permits same-org client. | Source fix and API test pass; no live tenant acceptance performed. |
| F-10 Recharts warnings | No confirmed chart defect or source fix. Chart code remains in Dashboard/Analytics. | Open pending route/stack and parent dimensions. |
| F-11 readiness stale logging | No change. | Existing intentional behavior. |
| F-12 extension messages | No clean-profile browser run. | Unverified; not attributed to Arena 360. |

### Mission 14 validation record

- Frontend: 26 Vitest files / 115 tests passed; production build passed.
- API: 13 Jest suites / 39 tests passed; Nest production build passed.
- Prisma 5.22 schema validation passed. On isolated PostgreSQL 17, all 26 migrations deployed and `migrate status` reported up to date. The three latest migrations were applied and their new nullable fields/task relationship were confirmed.
- Full database-to-schema comparison failed: the empty-database migration chain leaves substantial pre-existing schema drift (including missing enum types, tables and indexes, and dozens of table alterations). Therefore the Admin → QA → report acceptance run was not performed against this database. No browser E2E suite was available/configured for this run.
- API tests cover stable evidence-link construction from `FRONTEND_URL` and supported Coolify configuration and enforce report/project visibility before evidence streaming. The deployed configuration value is unknown.
- `docs/DGA_RELEASE_READINESS.md` records the release decision, validation matrix, limitations and owner dependencies.

### Current disposition

Mission 14 is not release-ready. No commit/push or deployment was made because full schema comparison failed and the required application acceptance remains blocked. The separately reported `M is not a function` issue remains unresolved pending deployed-bundle evidence. See `docs/DGA_RELEASE_READINESS.md` for the owner handoff and migration startup sequence; production migration state remains unknown.
