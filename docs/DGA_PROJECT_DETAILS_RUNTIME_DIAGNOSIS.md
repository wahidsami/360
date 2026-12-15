# ARENA 360 — Project Details Runtime Diagnosis

**Investigation date:** 2026-12-15

**Repository:** `https://github.com/wahidsami/360`

**Branch / starting HEAD:** `main` / `490509b57f1307a07a900e24c8b7d3a4a84b427c`

**Deployed site inspected:** `https://arena360.unifinitylab.com/`

**Scope:** Public static frontend assets only. No authentication, customer data, database, Coolify, deployment, commit, or push was used.

## Result

The reported exception is identified and corrected in source. The Project Details route includes `OverviewTab`; its task preview mapper named each task `t`, shadowing the `t` translation function. For each non-completed task, the mapper then attempted to call the task object as `t('m08_no_due_date')`, producing the deployed `TypeError: E is not a function`.

The minimal correction renames the mapper parameter to `task`. The focused regression test renders an active task with no due date and verifies the task and translated due-date text render. It passes. This source change has not been committed or deployed; production behavior still requires owner-controlled deployment and browser verification.

## Deployed asset identity

Assets were retrieved with unauthenticated GET requests on 2026-12-15. The HTML response was HTTP 200, `Content-Type: text/html`, ETag `"6b208dbd-634"`, Last-Modified `Tue, 15 Dec 2026 00:45:49 GMT`, Server `nginx/1.31.2`, and Date `Tue, 15 Dec 2026 00:52:54 GMT`. The HTML body was 1,588 bytes, SHA-256 `9D6A485F0E415A5E502FF83731831C4E5248B49E6F625A9B58FE10FE938162EE`.

| Public asset | HTTP | Content-Type | ETag | Last-Modified | Bytes | SHA-256 |
|---|---:|---|---|---|---:|---|
| `/assets/ProjectDetails-B7H9hCQY.js` | 200 | `application/javascript` | `"6b208dbd-29905"` | `Tue, 15 Dec 2026 00:45:49 GMT` | 170,245 | `DCC550C6B4E5934044390E99B9DB08F6FD5B0702D828E129B1FA273093B11BFF` |
| `/assets/vendor-D87TK4mE.js` | 200 | `application/javascript` | `"6b208dbd-714f2"` | `Tue, 15 Dec 2026 00:45:49 GMT` | 464,114 | `62614E1B9A1821394E9C8E6BEADD3A2CE1230D9780129FE1F51188075615A613` |
| `/assets/index-h1p-5Joi.js` | 200 | `application/javascript` | `"6b208dbd-4bbb7"` | `Tue, 15 Dec 2026 00:45:49 GMT` | 310,199 | `61BE47E92DF4B1B489828EF8620CE15082995DDA0AF89B368E592D3F87188D4D` |

The served HTML directly references `index-h1p-5Joi.js` and `vendor-D87TK4mE.js`. ProjectDetails is route-loaded and was fetched at its exact owner-provided asset URL. The public HTML contains no release commit or build ID; its asset timestamps alone do not prove which source commit the server used.

## Stack position and source-map verification

The exception was reported at `ProjectDetails-B7H9hCQY.js:1:26055`, with `Array.map` and `ea` at column 26029. The deployed JavaScript at those offsets contains:

```js
}).map(E=>{let W=!1,J=1/0,ne=E("m08_no_due_date");if(E.dueDate){...}
```

Here, `E` is the `.map` callback argument (a task object), yet it is invoked as a function. Its later `E.dueDate` access confirms the same binding is the task value.

The deployed `.map` URLs returned HTTP 200 but did not serve source maps: each response was `Content-Type: text/html`, ETag `"6b208dbd-634"`, 1,588 bytes, and the same SHA-256 as the site HTML. They are SPA fallback responses, not map files.

A diagnostic Vite 6.4.1 build with source maps was made from the exact starting commit using the existing installed dependencies and a temporary output directory. The local chunk has different names for some imported chunks, so the full JavaScript bodies do not match. However, the deployed and diagnostic ProjectDetails bodies match exactly over generated columns 25,500–27,000, including both reported stack positions and the complete task-preview mapper. This is the relevant generated region, not a similarly named function. The diagnostic map maps generated line 1, column 26055 to `src/components/project/OverviewTab.tsx`, line 321, column 26 (`t('m08_no_due_date')`). The map is used only for this byte-identical generated region.

## Confirmed source cause and correction

In `src/components/project/OverviewTab.tsx`, the component obtains `{ t, i18n }` from `useTranslation()`. Before the correction, its preview derivation used `.map(t => { ... t('m08_no_due_date') ... })`; the callback parameter shadows the translator. Every non-`done` task enters this mapper, so even a task without a due date immediately throws. A project with no active tasks does not exercise this expression.

The mapper and filter parameter are now named `task`, and due-date reads and object spreading use that task value. Translation calls continue to use the component's `t` function. This is an identifier-only correction; no API response change, dependency change, or DiscussionsTab behavior is involved.

`src/components/project/OverviewTab.runtime.test.tsx` supplies a sanitized active-task fixture and verifies that the Overview renders its title and “No due date” label. It passed after the fix.

## Validation

- Focused test: `npm test -- --run src/components/project/OverviewTab.runtime.test.tsx` — **1 test passed**.
- Frontend production build: `npm run build` — **passed**, Vite 6.4.1, 2,840 modules transformed. The existing Browserslist data-age notice remains.
- No full frontend or API suite was rerun for this narrow change.
- No database, migration, deployment, Coolify, commit, or push was performed.

## Recommended next action

Review this focused source/test change, then use the owner-controlled release process to deploy it. Verify Project Details with at least one project containing a non-completed task, confirm Overview renders, and check other tabs and both English and Arabic. The publicly served current assets remain unchanged by this local correction; live acceptance has not yet passed.
