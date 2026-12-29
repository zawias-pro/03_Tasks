# 03_Tasks

PWA for fast task capture, an explicit Inbox, relations, cadences, follow-ups, reminders and an auditable history. Proof of concept first; requirements are expected to change after real use.

## Requirements

Behaviour requirements live in [`openspec/specs/`](openspec/specs/) in OpenSpec format: each capability has a `spec.md` with `SHALL` requirements and `WHEN`/`THEN` scenarios. The project context and rules are in [`openspec/config.yaml`](openspec/config.yaml); run `npm run specs:check` to validate the tree.

## Status

Steps 1-5 are implemented in the PoC: backend/audit/soft delete, offline PWA, tags/relations/follow-up, cadences, Web Push worker, bot tokens and MCP. Automated checks cover PocketBase hook integration and Cypress E2E against real PocketBase + Vite.

### Step 1: backend

- PocketBase collections: `workspaces`, `workspace_members`, `bots`, `workspace_bots`, `tags`, `tasks`, `task_relations`, `comments`, `events`.
- Tasks have status `open` / `in_progress` / `done`, resolution at `done`, a manual Inbox flag, tags, kind `task` / `event`, `available_from`, `due_at`, `planned_week`, `today_time`, `starts_at`, `ends_at`, reminder fields, recurrence fields, `completed_at`, `normal` / `high` priority and `deleted_at`. Tasks use Od, Deadline, Today and an optional Today time with no planned day; events use `starts_at` and optional `ends_at` with optional local times and keep Due/Od empty.
- `DELETE` on tasks and tags is disabled at the API rule level; soft delete and restore are audited PATCH operations on `deleted_at`. Tag names are unique among active tags with a partial SQLite unique index, so a new active tag may reuse the name of a tombstone while restoring a conflicting tag is refused.
- Task create/update, tag create/update/soft delete/restore, relations and comments append an immutable record to `events` with actor, action and before/after snapshots; tag events use `tag.delete` and `tag.restore` with `deleted_at` in snapshots.
- Notes and comments are separate. Relations are reciprocal: users choose relates to, blocked by, blocks, follows or is followed by, stored canonically as `relates_to`, `blocks` (blocker to blocked task) or `follows` (later to earlier task), and show the matching inverse on the other task. They do not trigger automatic status changes.

### Step 2: offline capture and Inbox

- Capture accepts only a title and writes immediately to IndexedDB (Dexie), even with no network or VPN.
- Inbox, all active tasks and soft-deleted tasks are views over the local store. Editing, status, resolution, priority, Inbox flag, delete and restore all queue an outbox mutation first.
- The outbox coalesces pending changes per task and drains sequentially to PocketBase, sending explicit client-generated ids so offline creations are idempotent. Sync status shows Offline or Błąd synchronizacji with the pending count when edits cannot drain, and sync retries when connectivity returns or the app becomes visible or focused.
- The app logs in with a PocketBase user, reuses the user's workspace or creates `Osobisty`, pulls tasks when online, and shows pending sync count/status.

### Step 3: cadence and views

- Tasks have a manual `in_today` flag and optional `today_time` in HH:MM shown beside Today; unchecking Today clears the time. `Today` only shows tasks explicitly added there; cadence and due tasks never enter Today automatically.
- Completing a task with `recurrence_kind` other than `none` and `resolution=completed` creates one new task linked by `follows`, copies tags/priority/kind and recurrence configuration, sets `inbox=false`, `in_today=false`, empty `today_time` and empty `planned_week`, and computes the next schedule for `after_completion`, `weekdays`, `day_of_month` and `yearly`. Tasks shift Od, Deadline and the reminder preserving schedule offsets and local wall-clock time; events shift `starts_at` and `ends_at` preserving their local times and day span. Stored dates and times use UTC instants for Europe/Warsaw. The editor shows a completion confirmation with the next title and schedule before saving done. The server records a system `cadence.created` event on the source task; after sync the app shows a toast with the result and an Otwórz action, and the source history lists it. Manual follows relations do not block cadence, and re-completing the same source is idempotent.
- Views: `Inbox`, `Today`, `Plan tygodnia` (Backlog and Zaplanowane w tygodniu for a selected Monday-to-Sunday week with previous, next and Ten tydzień navigation, no day columns; backlog sorts by Deadline, high priority then title, and tasks are assigned or removed through the planner or the task editor's `Tydzień` select), `Kadencje` (all active recurring tasks, with future unavailable tasks greyed), `Timeline` (due_at for tasks and starts_at for shown events grouped by Po terminie, Dziś, Jutro and later days, with a `Lista`/`Kalendarz` toggle where `Kalendarz` shows a Monday-first month grid that expands across the available desktop width, with today highlighted, prev/next/Dziś navigation, per-day task pills showing local time and colour by event, high priority or done, and task opening from the pill), `Wszystkie`, `Tagi`, `Usunięte` and the separate `Szukaj` view. Done tasks remain in active views for 24 hours after `completed_at`, then hide unless `Pokaż zrobione` is checked in Wszystkie or a tag list. Events (`kind: event`) are hidden from task lists and search by default and appear after checking `Pokaż wydarzenia`, with rows showing `Początek` and `Koniec` where set and multi-day events covering each local calendar day from start to end. A task with `available_from` after today is hidden from Inbox, Today, Plan tygodnia, Timeline and the calendar, while Wszystkie, Kadencje and search show it greyed without strikethrough. Assigning a week whose Sunday is before available_from is refused locally, in the editor and by the server. Phone bottom navigation shows `Inbox`, `Today`, `Timeline`, `Tagi` and `Menu`; `Kadencje`, `Szukaj`, `Wszystkie`, `Tagi`, `Usunięte` and `Ustawienia` are under `Menu`, and bottom `Tagi` opens a searchable tag sheet with a `Zarządzaj tagami` action. The desktop sidebar keeps tag filters in the flexible remaining space, scrolls as a whole on short viewports, places `Usunięte` and `Ustawienia` compactly below the tags, and shows the running app version from `package.json`; the mobile menu shows the same version. Search is not shown in the header until the user opens `Szukaj` from the sidebar or mobile menu, and its field uses the full content width even when a sync count is visible; `/`, `Ctrl+K` and `Cmd+K` open it with focus.
- Schedule fields are `Od` (`available_from`), `Deadline` (`due_at`) and reminders (`Przypomnienie` with `Powtarzaj co (min)`). Od and Deadline are date-only local dates converted to UTC local midnight; setting a reminder defaults its repeat to 30 minutes, and clearing or moving the reminder clears its last-sent and snoozed state. Search is cleared when switching views or tags. Phone toasts sit above the floating add action so they never cover it. Capture is available only in Inbox: desktop shows the inline form there and phones show the floating `+` only there, opening a sheet that always adds to Inbox, switches to Inbox and briefly highlights the new top task. Mobile capture and tag sheets follow the visual viewport so their backdrop stays attached to the keyboard without exposing the task list between the input and keyboard. Historical cadence events already in the local store load silently and never repeat a toast after reload or reopening the app. Task lists, search results and Timeline sections sort by title, created or updated time in ascending or descending order, defaulting to newest created first. Lists are grouped rows with a non-interactive marker on the left (calendar icon for events, document icon without a check mark for tasks, colour for standard or high priority), a truncated title with the plain accent dot and uppercase `Today` indicator next to it when the task is in Today, a wrapping line under the title holding only active tags as coloured `#name` pills, and a right-side column with `Od` and `Deadline` badges for both non-empty schedule fields (`Dziś` for today's deadline). High priority is shown by an accent row background tint and marker colour, not by a chip in the tag line; tasks with Od in the future are greyed out without a strikethrough; the tag picker uses compact rows with the colour bar on the left, non-done assigned count on the right and descending count sorting; tasks are completed only from the task detail editor, where recurring tasks show the next-task preview in the completion confirmation. The editor shows the configured cadence summary with its number, e.g. `Co 7 dni po ukończeniu`. The relation builder, follow-up form and comment form stay collapsed behind their add buttons; the relation builder shows Ten task, a Relacja choice of five reciprocal relation types and a searchable Zadanie docelowe field; existing relation rows open the linked task in the same editor.
- Tags have a dedicated `Tagi` view listing every active tag with active and soft-deleted task counts, a colour selector (palette or automatic), inline rename and an `Archiwizuj` action with confirmation. Archived tags appear in a separate section with `Przywróć`. Archiving hides a tag from the sidebar filter list, mobile tag sheet, search, filters and tag picker, while the tombstone row, task tag ids on active and deleted tasks, and audit history stay intact. A toast `Zarchiwizowano tag` offers `Cofnij` to restore the tag, unless another active tag already uses that name. Tasks that still reference a deleted tag show a muted `#name (usunięty)` pill in detail with a control to remove it from that task only. Rename, colour and archive/restore run through the local outbox when offline. Typed reciprocal relations, follow-up creation, comments and full task history are editable offline and drain through the shared Dexie outbox.
- While the task editor or a phone sheet is open the page behind is locked and does not scroll; on desktop the lock keeps the sticky sidebar fixed at the top at full height, and closing restores the previous scroll position. The desktop sidebar shows the app name `03_Tasks` with the bare version number directly below it, without the `Zadania offline-first` subtitle or `Wersja` prefix. Opening a task shows one detail screen with tag pills, title, description, attributes, Terminy i przypomnienia (`Tydzień`, `Od`, `Deadline`, `Przypomnienie`, `Powtarzaj co (min)` plus optional `Godzina w Today` when Today is checked; events instead show `Początek`, optional `Koniec`, `Przypomnienie` and hide Od, Deadline and Today), Kadencja, relations, follow-up, comments and history. `Początek` and `Koniec` use the same calendar popover with optional hour and minute selects, where no hour means all-day; events refuse an end before the start. The week select fits the selected Monday date with no planned day or planned hour. No form is visible when it opens: attributes display as read rows and tapping a row replaces its right-side value with the edit control in place rather than adding a separate field below, with recurrence parameters appearing beneath Powtarzanie only when the selected cadence needs them. `Od`, `Deadline` and `Przypomnienie` open a custom Polish `react-day-picker` calendar popover instead of the browser native date picker; reminders also choose hour and minute selects. Escape closes an open date popover first and otherwise closes the editor and flushes pending edits; edits auto-save without a Save button, with pending text flushed on close, and the footer has `Usuń` without `Gotowe`. The `W Inboxie` checkbox is checked exactly when `inbox` is true. Tags open in a TickTick-style sheet with search, circular multi-select rows, a confirm check and a new-tag field. Relation create and delete events appear in both endpoint tasks' history with relation wording, and a selected but unadded relation target counts as an unsaved change that warns before closing or switching. Manual follow-up asks for confirmation, copies the source tags, creates an Inbox task linked by follows, marks the source done with resolution completed and switches the editor to the new task.
- Bot tokens are managed in the `Ustawienia` view reachable from the sidebar and mobile menu: the owner creates a bot with name and read/full permission, sees the `bt_` token once with copy/hide controls, and can disable, enable or delete bots. The token is not shown again after hiding or reloading.

### Step 4: push worker

- `worker/index.mjs` (Node + `web-push`) polls tasks with `reminder_at`, respects `reminder_snoozed_until` and `reminder_repeat_minutes`, sends Web Push to subscriptions in the task workspace and records `reminder_last_sent_at`.
- `public/push-sw.js` shows notifications with `Zrobione`, `Drzemka 10 min` and `Dismiss` actions; actions open the app with `?reminderAction=done|snooze&taskId=...` and the app applies the local mutation, so cadence creation and audit still work.
- The header shows `Włącz powiadomienia` in production builds when a VAPID public key is present (`VITE_VAPID_PUBLIC_KEY`, see `.env.production`). A push subscription is stored in `push_subscriptions`.

### Step 5: bots and MCP

- Owner creates a bot with `POST /api/tasks/bots` (authenticated as the owner), body `{name, permission: "read"|"full", workspace?}`; the response contains a `bt_...` token shown once and stored only as SHA-256 in `bots.token_hash`.
- `POST /api/tasks/bot-session` exchanges a bot token for an owner session, and `POST /api/tasks/bot-whoami` returns bot id/name/permission/workspace. Hooks reject writes from `read` bots and attribute audited task/comment changes to the bot actor when `X-Bot-Token` is present.
- `mcp/server.ts` exposes Streamable HTTP MCP at `/mcp` with bearer bot token and tools `list_tasks`, `get_task`, `create_task`, `update_task`, `add_comment`, `create_relation`, `list_tags`, `create_tag`, `delete_tag`. Read bots can use read tools; write tools require `full`. `list_tags` returns active tags by default and includes tombstones only with `include_deleted: true`; `delete_tag` soft-deletes a tag in the bot workspace with bot attribution.

## Tests

```sh
POCKETBASE_BIN=/path/to/pocketbase npm test
POCKETBASE_BIN=/path/to/pocketbase npm run test:e2e
```

- `npm test`: week and optional datetime helpers, cadence schedule calculations for all recurrence kinds including event start/end shifts, PocketBase schema with planned_week/today_time validation, event start/end validation and legacy event migration, audit, task and tag soft delete/restore, partial tag-name uniqueness and restore conflict, task tags preserved on deleted tasks, reciprocal relation canonicalization, cadence creation with Od/Deadline/reminder and event shifts, manual follow-up interaction and idempotency, reminder normalization, push subscription isolation, bot token/session/whoami, actor attribution and read-only bot rejection.
- `npm run specs:check`: validates `openspec/specs/` headings, `SHALL` requirements, `WHEN`/`THEN` scenarios and banned copy.
- `npm run test:e2e`: Cypress against real PocketBase + Vite: capture/edit/auto-save/tags/comments/follow-up/history/delete/restore, offline capture then sync, tag archive offline with confirmation counts, `Cofnij` restore and archived task pill, tag rename, recolour and restore from the Tagi view, recurring task preview/confirmation/audit/next schedule in Kadencje, Timeline calendar grid on a wide viewport with month navigation and pill opening, list row tags, right-side dates, title-adjacent Today indicator and high-priority row tint, future Od hidden in working views and greyed in Wszystkie/Kadencje/search, week planning with backlog/planned columns and Od validation, event start/end with optional time and multi-day calendar pills, Today time, compact tag picker sorted by open task count with color bar and count, sidebar staying in place while editing a scrolled list, bot settings, version and sidebar scroll, phone toast placement, reciprocal relations and sorting. The runner starts PocketBase and Vite on random ports in `Europe/Warsaw`, creates the owner user, and uses headless Chrome (with Xvfb on Linux). The displayed app version comes from `package.json`, so bump that version together with each release tag.

## Deployment

`installation/compose.yml` runs four pinned GHCR images: `pocketbase`, `frontend`, `mcp` and `worker`. `installation/frontend/Containerfile` builds the PWA with `.env.production` (VAPID public key); `installation/pocketbase/Containerfile`, `installation/mcp/Containerfile` and `installation/worker/Containerfile` package the services. Push tags matching semver trigger `.github/workflows/publish.yml`, which runs lint, integration tests, build and Cypress before publishing `03-tasks-{frontend,pocketbase,mcp,worker}` to GHCR.

Required compose env: `TASKS_VERSION`, `TASKS_DATA_DIR`, `TASKS_PB_ADMIN_EMAIL`, `TASKS_PB_ADMIN_PASSWORD`, `TASKS_VAPID_SUBJECT`, `TASKS_VAPID_PUBLIC_KEY`, `TASKS_VAPID_PRIVATE_KEY`.

## Development

```sh
npm install
npm run dev
```

For the local PocketBase instance:

```sh
podman compose up --build
```

Frontend: http://127.0.0.1:5179
PocketBase: http://127.0.0.1:8091

Create a local superuser:

```sh
podman compose exec pocketbase /pb/pocketbase superuser upsert admin@example.com 'REPLACE_WITH_STRONG_PASSWORD' --dir=/pb/pb_data
```

Then create the first user in the PocketBase dashboard at http://127.0.0.1:8091/_/ and sign in as that user. Public user signup is closed by migration; users are created by a superuser.
