# 03_Tasks

PWA for fast task capture, an explicit Inbox, relations, cadences, follow-ups, reminders and an auditable history. Proof of concept first; requirements are expected to change after real use.

## Status

Steps 1 and 2 are implemented, plus the cadence backend and manual Today/Available/Terms views from step 3.

### Step 1: backend

- PocketBase collections: `workspaces`, `workspace_members`, `bots`, `workspace_bots`, `tags`, `tasks`, `task_relations`, `comments`, `events`.
- Tasks have status `open` / `in_progress` / `done`, resolution at `done`, a manual Inbox flag, tags, `available_from`, `due_at`, reminder fields, recurrence fields, `normal` / `high` priority and `deleted_at`.
- `DELETE` on tasks is disabled at the API rule level; soft delete and restore are audited PATCH operations on `deleted_at`.
- Task create/update, tags, relations and comments append an immutable record to `events` with actor, action and before/after snapshots.
- Notes and comments are separate. Relations are typed `relates_to`, `follows`, `blocked` and do not trigger automatic status changes.

### Step 2: offline capture and Inbox

- Capture accepts only a title and writes immediately to IndexedDB (Dexie), even with no network or VPN.
- Inbox, all active tasks and soft-deleted tasks are views over the local store. Editing, status, resolution, priority, Inbox flag, hide and restore all queue an outbox mutation first.
- The outbox coalesces pending changes per task and drains sequentially to PocketBase, sending explicit client-generated ids so offline creations are idempotent.
- The app logs in with a PocketBase user, reuses the user's workspace or creates `Osobisty`, pulls tasks when online, and shows pending sync count/status.

### Step 3: cadence and views (partial)

- Tasks have a manual `in_today` flag. `Today` only shows tasks explicitly added there; cadence and due tasks never enter Today automatically.
- Completing a task with `recurrence_kind` other than `none` and `resolution=completed` creates a new task linked by `follows`, copies tags/priority/reminder settings, sets `inbox=false` and computes `available_from` for `after_completion`, `weekdays`, `day_of_month` and `yearly`.
- Views: `Inbox`, `Today`, `Dostępne` (available_from reached), `Terminy` (due_at set), `Wszystkie`, `Usunięte`.
- Tags can be created and assigned to tasks; tasks can have typed relations (`relates_to`, `follows`, `blocked`) and a follow-up action creates the next task linked by `follows`.
- Tag/relation/follow-up mutations require network in this iteration and then refresh the local Dexie cache; task mutations remain offline-first.

Still to do in step 3: recurrence editor in the UI and full offline mutations for tags/relations/follow-up. Steps 4 and 5 (push worker, bot token exchange/MCP) are not started.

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

## Tests

The schema/audit test needs a PocketBase binary matching the container version:

```sh
POCKETBASE_BIN=/path/to/pocketbase npm test
```

`npm run lint && npm test && npm run build` requires project dependencies. The schema test itself uses only Node built-ins and a PocketBase binary.
