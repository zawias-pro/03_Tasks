# task-model Specification

## Purpose
Define a task's fields, allowed states, tags, relations, manual focus flags and soft-delete behaviour so every client, bot and integration observes the same invariants.

## Requirements

### Requirement: Task fields and ownership
Every task SHALL have an id, workspace, title, description, status, resolution, inbox flag, today flag, priority, tag ids, available_from, due_at, reminder fields, recurrence fields, deleted_at, created and updated timestamps. A task SHALL belong to exactly one workspace, and its title SHALL be non-empty after trimming.

#### Scenario: Quick capture creates an open Inbox task
- **WHEN** the user captures a trimmed title
- **THEN** a task is created in the current workspace with status open, resolution empty, priority normal, inbox true, today false and empty tags

#### Scenario: Empty title is rejected
- **WHEN** a client tries to save a task whose title is empty after trimming
- **THEN** the change is refused and no task is stored

### Requirement: Status and resolution
A task status SHALL be one of open, in_progress or done. A done task SHALL carry a resolution of completed, won't_do or duplicate; open and in_progress tasks SHALL carry no resolution. Status and resolution SHALL change only through explicit task edits or explicit notification actions, never through a due date, relation or tag.

#### Scenario: Completion requires resolution
- **WHEN** a user edits a task to status done without choosing a resolution
- **THEN** the editor refuses to save and a client API write without resolution is rejected

#### Scenario: Leaving done clears resolution
- **WHEN** the user changes a done task back to open or in_progress
- **THEN** the stored resolution is cleared

#### Scenario: Relation does not alter status
- **WHEN** a task is marked as blocked by another task or follows another task
- **THEN** its status remains unchanged

### Requirement: Priority
A task priority SHALL be normal or high, defaulting to normal.

#### Scenario: Only two priorities are accepted
- **WHEN** a client sends a priority other than normal or high
- **THEN** the write is rejected

### Requirement: Manual Inbox and Today focus
The Inbox flag SHALL be set when a task is captured and SHALL leave Inbox only through an explicit user edit. The Today flag SHALL be set only through an explicit user edit; due dates, availability dates and cadence creation SHALL never set or clear it.

#### Scenario: Task remains in Inbox until moved manually
- **WHEN** a captured task has tags, a due date or a cadence assigned without changing its Inbox flag
- **THEN** it still appears in Inbox

#### Scenario: Today stays manual
- **WHEN** a task becomes due today or becomes available today
- **THEN** it does not appear in Today unless its Today flag is set

### Requirement: Tags replace projects
Tasks SHALL be organised with tags instead of project containers. A task MAY hold multiple tag ids; a tag SHALL have a name unique within a workspace and MAY have a colour. Tag names SHALL be trimmed and non-empty.

#### Scenario: Task carries multiple tags
- **WHEN** a task is assigned two tags
- **THEN** both tag ids are stored on the task and both tags filter views independently

#### Scenario: Duplicate tag name
- **WHEN** a user creates or assigns a tag whose trimmed name already exists in the workspace
- **THEN** the existing tag is reused instead of creating a duplicate

### Requirement: Typed relations without side effects
Task relations SHALL use a kind of relates_to, follows or blocked. A relation SHALL link two distinct tasks in the same workspace and SHALL be unique for the from_task, to_task and kind triple. Relations SHALL not change task status, priority, resolution or focus flags automatically.

#### Scenario: Self relation is rejected
- **WHEN** a client tries to create a relation from a task to itself
- **THEN** the relation is rejected

#### Scenario: Duplicate relation is idempotent
- **WHEN** the same relation triple is created twice
- **THEN** the existing relation is returned and no duplicate is stored

### Requirement: Soft delete and restore
Deleting a task SHALL set deleted_at rather than removing the row; hard delete of a task SHALL be disabled through task API rules. Deleted tasks SHALL appear only in the Usunięte view, SHALL be restorable, and SHALL remain in audit history.

#### Scenario: Delete and restore
- **WHEN** a user chooses Usuń on a task and later chooses Przywróć in Usunięte
- **THEN** deleted_at is set, the task leaves active views, and after restore it returns to active views with the same fields

#### Scenario: Hard delete is unavailable
- **WHEN** an API client sends DELETE for a task record
- **THEN** the server refuses the operation and the row remains available for restore
