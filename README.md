# 03_Tasks

PWA for fast task capture, an explicit Inbox, relations, cadences, follow-ups, reminders and an auditable history. Proof of concept first; requirements are expected to change after real use.

## Step 1 status

This repository currently contains the schema, audit hooks, soft delete and a minimal PWA shell.

- PocketBase collections: `workspaces`, `workspace_members`, `bots`, `workspace_bots`, `tags`, `tasks`, `task_relations`, `comments`, `events`.
- Tasks have status `open` / `in_progress` / `done`, resolution at `done`, a manual Inbox flag, tags, `available_from`, `due_at`, reminder fields, recurrence fields, `normal` / `high` priority and `deleted_at`.
- `DELETE` on tasks is disabled at the API rule level; soft delete and restore are audited PATCH operations on `deleted_at`.
- Task create/update, tags, relations and comments append an immutable record to `events` with actor, action and before/after snapshots.
- Notes and comments are separate. Relations are typed `relates_to`, `follows`, `blocked` and do not trigger automatic status changes.

Not implemented yet: capture UI and offline outbox (step 2), automatic cadence creation (step 3), web push worker (step 4), bot token exchange and MCP (step 5).

## Development

```sh
podman compose up --build
```

Frontend: http://127.0.0.1:5179
PocketBase: http://127.0.0.1:8091

Create a local superuser:

```sh
podman compose exec pocketbase /pb/pocketbase superuser upsert admin@example.com 'REPLACE_WITH_STRONG_PASSWORD' --dir=/pb/pb_data
```

Then create the first user in the PocketBase dashboard at http://127.0.0.1:8091/_/ and sign in. Public user signup is closed by migration; users are created by a superuser.

## Tests

The schema/audit test needs a PocketBase binary matching the container version:

```sh
POCKETBASE_BIN=/path/to/pocketbase npm test
```

`npm run lint && npm test && npm run build` requires project dependencies. The schema test itself uses only Node built-ins and a PocketBase binary.
