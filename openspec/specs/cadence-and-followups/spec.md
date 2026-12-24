# cadence-and-followups Specification

## Purpose
Let repeated work create the next task automatically after completion, and let a user link a manual follow-up without changing the current task.

## Requirements

### Requirement: Recurrence configuration
A task SHALL support recurrence_kind none, after_completion, weekdays, day_of_month or yearly. After_completion SHALL carry a positive interval in days; weekdays SHALL carry a non-empty list of weekday codes; day_of_month SHALL carry a day from 1 to 31; yearly SHALL carry an MM-DD anchor. The default SHALL be none with empty parameters.

#### Scenario: Recurrence persists on the task
- **WHEN** a user saves after_completion with interval 7 and later reopens the task offline
- **THEN** the editor shows the same recurrence kind and interval from the local store

### Requirement: Cadence task on completion
When a task changes to done with resolution completed and recurrence_kind other than none, the server SHALL create exactly one next task in the same workspace, copy its title, tags, priority and reminder settings, set inbox false, compute available_from from the completion date and recurrence, and create a follows relation from the new task to the completed task. A completion with resolution won't_do or duplicate, or with recurrence none, SHALL NOT create a next task.

#### Scenario: After-completion cadence
- **WHEN** a task with after_completion interval 7 is completed on 2026-01-10
- **THEN** one new open task is created with available_from 2026-01-17, inbox false and a follows relation to the completed task

#### Scenario: Weekday, month-day and yearly cadence
- **WHEN** a task configured for weekdays, day_of_month or yearly is completed
- **THEN** the next task receives the next matching date as available_from and the follows relation

#### Scenario: Won't do does not recur
- **WHEN** a recurring task is closed with resolution won't_do
- **THEN** no next task is created

### Requirement: Cadence task availability
A task created by cadence SHALL not appear in Today or Dostępne teraz before its available_from date, SHALL appear in Dostępne teraz on or after that date, and SHALL not trigger a push notification merely because it became available. It SHALL stay editable from Wszystkie and SHALL remain in the workspace with inbox false.

#### Scenario: Future cadence task is hidden from active views
- **WHEN** the next cadence task has available_from in the future
- **THEN** it is absent from Inbox, Today and Dostępne teraz, and no availability notification is sent

#### Scenario: Cadence task becomes available
- **WHEN** the current date reaches the cadence task's available_from
- **THEN** the task appears in Dostępne teraz without any push notification

### Requirement: Manual follow-up
A user SHALL be able to create a follow-up task from a task by providing a non-empty title. The new task SHALL be created in the same workspace as an open Inbox task with inbox true, today false and a follows relation to the source task, without changing the source task's status, resolution or fields other than relations. After creating the follow-up the editor SHALL switch to the new task in Inbox, where the new task is first and highlighted, and both tasks SHALL show the reciprocal follow relation.

#### Scenario: Create follow-up
- **WHEN** the user enters a title in Follow-up and submits it
- **THEN** a new open Inbox task is created with a follows relation to the source task, the editor switches to the new task, and the source task stays unchanged

#### Scenario: Follow-up is linked both ways
- **WHEN** the follow-up editor is open and the user views its Relacje tab
- **THEN** it shows Następuje po: source, and opening the source shows Poprzedza: follow-up

#### Scenario: Unsaved source edits
- **WHEN** the source task has unsaved form changes and the user submits a Follow-up
- **THEN** the app asks before discarding those changes and does not create the follow-up when the user cancels
