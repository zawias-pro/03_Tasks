# task-model Specification

## Purpose
Define a task's fields, allowed states, tags, relations, manual focus flags and soft-delete behaviour so every client, bot and integration observes the same invariants.

## Requirements

### Requirement: Task fields and ownership
Every task SHALL have an id, workspace, title, description, status, resolution, inbox flag, today flag, today_time, planned_week, priority, kind, tag ids, available_from, due_at, starts_at, ends_at, reminder fields, recurrence fields, completed_at, deleted_at, created and updated timestamps. A task SHALL belong to exactly one workspace, and its title SHALL be non-empty after trimming.

#### Scenario: Quick capture creates an open Inbox task
- **WHEN** the user captures a trimmed title
- **THEN** a task is created in the current workspace with status open, resolution empty, priority normal, inbox true, today false and empty tags

#### Scenario: Empty title is rejected
- **WHEN** a client tries to save a task whose title is empty after trimming
- **THEN** the change is refused and no task is stored

### Requirement: Status and resolution
A task status SHALL be one of open, in_progress or done. A done task SHALL carry a resolution of completed, won't_do or duplicate; open and in_progress tasks SHALL carry no resolution. Status and resolution SHALL change only through explicit task edits or explicit notification actions, never through a due date, relation or tag.

#### Scenario: Done defaults to completed and API requires resolution
- **WHEN** a user changes a task to status done in the editor, or a client API write sends done without resolution
- **THEN** the editor sets resolution to completed and saves, while the API write without resolution is rejected

#### Scenario: Leaving done clears resolution
- **WHEN** the user changes a done task back to open or in_progress
- **THEN** the stored resolution is cleared

#### Scenario: Relation does not alter status
- **WHEN** a task is marked as blocked by another task or follows another task
- **THEN** its status remains unchanged

### Requirement: Completion timestamp
A task entering status done SHALL store completed_at as a UTC timestamp and a task leaving status done SHALL clear completed_at. Editing an already done task without leaving done SHALL preserve its completed_at. A done task without a valid completed_at SHALL be treated as an old closed task rather than a recently closed one. The server SHALL fill completed_at when a done write has none and SHALL clear it when status leaves done.

#### Scenario: Completing sets completion time
- **WHEN** an open or in-progress task is saved as done
- **THEN** completed_at is a UTC timestamp and the task remains visible in active lists for 24 hours

#### Scenario: Reopening clears completion time
- **WHEN** a done task is changed back to open or in_progress
- **THEN** completed_at is cleared and the task is active again

#### Scenario: Editing a done task preserves completion time
- **WHEN** the user edits the description or title of a task that is already done
- **THEN** completed_at is unchanged

#### Scenario: API completion writes timestamp
- **WHEN** a client sends a done status without completed_at through the API
- **THEN** the stored task receives a UTC completed_at timestamp

### Requirement: Priority
A task priority SHALL be normal or high, defaulting to normal.

#### Scenario: Only two priorities are accepted
- **WHEN** a client sends a priority other than normal or high
- **THEN** the write is rejected

### Requirement: Task and event kind
Every task SHALL have kind task or event, defaulting to task when omitted. Tasks SHALL use available_from, due_at, in_today, today_time and planned_week and SHALL store empty starts_at and ends_at. Events SHALL use starts_at and optional ends_at and SHALL store empty due_at, available_from, planned_week and today_time with in_today false. An event SHALL support the same tags, reminders, cadence, relations, comments, resolution, deletion and audit history as a task. Kind SHALL change only through explicit editor or API writes, and cadence creation SHALL preserve the source kind.

#### Scenario: New items default to task
- **WHEN** a user captures a task or an API client creates a task without kind
- **THEN** the stored kind is task with empty starts_at and ends_at

#### Scenario: Event supports start and optional end
- **WHEN** a task is saved with kind event, starts_at, optional ends_at, tags and a comment
- **THEN** starts_at and ends_at are stored, due_at and available_from stay empty, and tags, comment and history stay visible

#### Scenario: Event end validation
- **WHEN** an event is saved with ends_at without starts_at or with ends_at before starts_at
- **THEN** the write is refused

#### Scenario: Event keeps time optional
- **WHEN** an event starts_at is a local date without a time
- **THEN** it is stored as local midnight and displayed as an all-day event, while a date with a time shows that local time

#### Scenario: Legacy event due date migrates to start
- **WHEN** an existing event has due_at before the migration
- **THEN** starts_at receives due_at, due_at and available_from are cleared, in_today is false and today_time is empty

#### Scenario: Cadence keeps kind
- **WHEN** an event with cadence is completed
- **THEN** the generated next task also has kind event, shifted starts_at and ends_at, and empty due_at and available_from

### Requirement: Manual Inbox and Today focus
The Inbox flag SHALL be set when a task is captured and SHALL leave Inbox only through an explicit user edit. The Today flag SHALL be set only through an explicit user edit; due dates, availability dates and cadence creation SHALL never set or clear it. Setting the Today flag on a task without planned_week SHALL set planned_week to the current local Monday week automatically when that week does not end before available_from; an existing planned_week SHALL be preserved. A task in Today MAY carry an optional today_time in HH:MM format, cleared when Today is unchecked; invalid times and times on tasks outside Today are refused or cleared by the server. Tasks SHALL have no planned day or planned time field other than planned_week and Today.

#### Scenario: Task remains in Inbox until moved manually
- **WHEN** a captured task has tags, a due date or a cadence assigned without changing its Inbox flag
- **THEN** it still appears in Inbox

#### Scenario: Today stays manual
- **WHEN** a task becomes due today or becomes available today
- **THEN** it does not appear in Today unless its Today flag is set

#### Scenario: Today time is optional
- **WHEN** a task is in Today with today_time 18:00
- **THEN** the list shows Today with 18:00, and unchecking Today clears today_time

#### Scenario: Adding to Today plans the current week
- **WHEN** a task without a planned week and with available_from no later than the current week end is added to Today
- **THEN** planned_week is set to the current local Monday week automatically, while a task with an existing planned_week or a later available_from keeps its own week or empty week

#### Scenario: Planning is week-only
- **WHEN** a task is planned
- **THEN** only planned_week is stored as a Monday date, with no specific planned day or planned time

### Requirement: Weekly planning field
A task SHALL carry planned_week as an empty string or a Monday local date in YYYY-MM-DD format. Assigning a week whose Sunday precedes the local date of available_from SHALL be refused in the app and by the server. Moving a task to Brak SHALL clear planned_week. Events SHALL never carry planned_week.

#### Scenario: Assign and clear a week
- **WHEN** a user assigns a task to a Monday week and later clears it
- **THEN** planned_week stores that Monday date and clearing returns the task to Brak

#### Scenario: Week before Od is refused
- **WHEN** a task has available_from on a date after the Sunday of the chosen planned_week
- **THEN** the assignment is refused and no invalid planned_week is stored

#### Scenario: Non-Monday week is refused
- **WHEN** an API client sends planned_week that is not a Monday or not YYYY-MM-DD
- **THEN** the server refuses the write

### Requirement: Tags replace projects
Tasks SHALL be organised with tags instead of project containers. A task MAY hold multiple tag ids; a tag SHALL have a name unique within a workspace among active tags and MAY have a colour. Tag names SHALL be trimmed and non-empty. Tags SHALL be soft-deleted with deleted_at: hard delete SHALL be disabled, and deleting a tag SHALL hide it from navigation, pickers, filters and search while preserving its row, name, colour, task tag ids on active and soft-deleted tasks, and audit history. Creating a tag with the same name as a soft-deleted tag SHALL create a new active tag with a new id. Restoring a soft-deleted tag SHALL clear deleted_at and SHALL be refused while another active tag already uses that name. Renaming a tag SHALL trim the new name and refuse an empty name or one already used by another active tag; changing its colour SHALL store a palette colour or an empty value for automatic colouring. Rename and colour changes SHALL queue through offline sync and be recorded as tag update events.

#### Scenario: Task carries multiple tags
- **WHEN** a task is assigned two tags
- **THEN** both tag ids are stored on the task and both tags filter views independently

#### Scenario: Duplicate active tag name
- **WHEN** a user creates or assigns a tag whose trimmed name already exists among active tags in the workspace
- **THEN** the existing active tag is reused instead of creating a duplicate

#### Scenario: Soft-deleted tag stays on a deleted task
- **WHEN** a tag is soft-deleted while an active or soft-deleted task references it
- **THEN** the tag row stays in storage, the task keeps its tag id, hard delete of the tag is refused, and restoring the task still resolves the tag name

#### Scenario: Recreate a deleted tag name
- **WHEN** a user creates a tag whose name matches a soft-deleted tag
- **THEN** a new active tag is created with a new id while the deleted tag row remains as history

#### Scenario: Restore conflicts with an active tag
- **WHEN** a soft-deleted tag is restored while another active tag already uses the same name
- **THEN** the restore is refused and neither tag is changed

#### Scenario: Rename a tag
- **WHEN** a user renames an active tag to a trimmed unused name
- **THEN** the tag stores the new name, keeps its id, task references and colour, and the change queues for sync

#### Scenario: Rename collision or blank name
- **WHEN** a user renames a tag to a name used by another active tag or to an empty string
- **THEN** the rename is refused and the original name stays

#### Scenario: Change a tag colour
- **WHEN** a user selects a palette colour or automatic for a tag
- **THEN** the tag stores that colour value and its dot and pill everywhere use the chosen colour instead of the hash fallback

### Requirement: Typed relations without side effects
Task relations SHALL be reciprocal and SHALL be created from five task-relative choices: relates_to, blocked_by, blocks, follows and followed_by. The server SHALL store canonical kinds relates_to (symmetric), blocks (from the blocking task to the blocked task) and follows (from the later task to the earlier task), swapping endpoints for blocked_by and followed_by. A relation SHALL link two distinct tasks in the same workspace and SHALL be unique for the canonical from_task, to_task and kind triple. Relations SHALL not change task status, priority, resolution or focus flags automatically. Both linked tasks SHALL show the relation with matching reciprocal wording.

#### Scenario: Self relation is rejected
- **WHEN** a client tries to create a relation from a task to itself
- **THEN** the relation is rejected

#### Scenario: Duplicate relation is idempotent
- **WHEN** the same relation triple is created twice
- **THEN** the existing relation is returned and no duplicate is stored

#### Scenario: Blocking relation is reciprocal
- **WHEN** task A is saved as blocking task B or task B is saved as blocked by task A
- **THEN** the server stores blocks from A to B, A shows Blokuje: B and B shows Jest blokowane przez: A

#### Scenario: Follow relation is reciprocal
- **WHEN** task A is saved as following task B or task B is saved as followed by task A
- **THEN** the server stores follows from A to B, A shows Następuje po: B and B shows Poprzedza: A

### Requirement: Soft delete and restore
Deleting a task SHALL set deleted_at rather than removing the row; hard delete of a task SHALL be disabled through task API rules. Deleted tasks SHALL appear only in the Usunięte view, SHALL be restorable, and SHALL remain in audit history.

#### Scenario: Delete and restore
- **WHEN** a user chooses Usuń on a task and later chooses Przywróć in Usunięte
- **THEN** deleted_at is set, the task leaves active views, and after restore it returns to active views with the same fields

#### Scenario: Hard delete is unavailable
- **WHEN** an API client sends DELETE for a task record
- **THEN** the server refuses the operation and the row remains available for restore
