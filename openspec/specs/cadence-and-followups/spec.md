# cadence-and-followups Specification

## Purpose
Create the next task automatically after completing repeated work with an explicit Od, Deadline and reminder schedule, preview and audit the result, and let a user link a manual follow-up.

## Requirements

### Requirement: Recurrence configuration
A task SHALL support recurrence_kind none, after_completion, weekdays, day_of_month or yearly. After_completion SHALL carry a positive interval in days; weekdays SHALL carry a non-empty list of weekday codes; day_of_month SHALL carry a day from 1 to 31; yearly SHALL carry an MM-DD anchor. The default SHALL be none with empty parameters. Recurrence SHALL be independent of Od, Deadline and Przypomnienie, which remain editable schedule fields on every task.

#### Scenario: Recurrence persists on the task
- **WHEN** a user saves after_completion with interval 7 and later reopens the task offline
- **THEN** the editor shows the same recurrence kind and interval from the local store

#### Scenario: Schedule stays independent of cadence
- **WHEN** a task with recurrence none has Od, Deadline and a reminder
- **THEN** all three schedule fields are stored and shown without enabling cadence

### Requirement: Completion confirmation and preview
Before a recurring task changes to done in the editor, the app SHALL open a completion confirmation with a resolution select and SHALL NOT save status done until the user confirms. With resolution completed it SHALL preview the next task title, Od, Deadline and Przypomnienie shifted by the recurrence; with won't_do or duplicate it SHALL state that no next task will be created. Cancelling SHALL leave the task open with its previous status. Completing a recurring task from the list completion circle SHALL first ask for confirmation with the same preview, and cancelling SHALL leave the task open.

#### Scenario: Preview before completion
- **WHEN** a user selects done for a recurring task with Od, Deadline and reminder
- **THEN** the confirmation shows the next task title, its Od, its Deadline and its shifted reminder before anything is saved

#### Scenario: Cancel keeps the task open
- **WHEN** the user cancels the recurring completion confirmation
- **THEN** the task remains open with its previous status and no next task is created

#### Scenario: Refused resolution does not create a next task
- **WHEN** the user chooses won't_do or duplicate in the completion confirmation
- **THEN** the task becomes done with that resolution and the server creates no next task

#### Scenario: Quick circle asks before completing recurring work
- **WHEN** the user taps the completion circle of an open recurring task in a list
- **THEN** a confirmation shows the next task title, Od, Deadline and reminder, and cancelling keeps the task open

### Requirement: Cadence task on completion
When a task changes to done with resolution completed and recurrence_kind other than none, the server SHALL create exactly one next task in the same workspace, copy its title, description, priority, tags, kind and recurrence configuration, set status open, resolution empty, inbox false and in_today false, and create a follows relation from the new task to the completed task. Idempotency SHALL be tracked by a cadence.created event for the source task, so a manual follows relation SHALL NOT block cadence and reopening and completing the source again SHALL NOT create a duplicate. A completion with resolution won't_do or duplicate, or with recurrence none, SHALL NOT create a next task.

The next Od SHALL be computed in the Europe/Warsaw local calendar: after_completion adds the interval days to the completion date; weekdays picks the next selected weekday strictly after the later of the completion date and source Deadline, falling back to seven days; day_of_month picks the next matching day strictly after that base date clamped to the month length; yearly picks the next MM-DD anchor strictly after that base date clamped to the month length. The schedule anchor SHALL be source Od when present, otherwise source Deadline, otherwise the completion date. The next Deadline SHALL be next Od plus the calendar-day distance from the anchor to source Deadline, or empty when the source has no Deadline. The next reminder SHALL preserve the source local wall-clock time on next Od plus the calendar-day distance from the anchor to the source reminder local date, with its repeat interval preserved and defaulted to 30 minutes when missing, or be empty when the source has no reminder. Stored available_from and due_at SHALL be the UTC instants of Europe/Warsaw local midnight for those dates, and reminder_at SHALL be the UTC instant of the Europe/Warsaw local wall-clock time.

#### Scenario: Full schedule shifts to the next occurrence
- **WHEN** a task with after_completion interval 7, Od on day 0, Deadline on day 2 and a 09:00 reminder on day 0 is completed on day 0
- **THEN** the next task has Od on day 7, Deadline on day 9 and a 09:00 reminder on day 7 with the same repeat interval

#### Scenario: Weekday, month-day and yearly cadence
- **WHEN** a task configured for weekdays, day_of_month or yearly is completed
- **THEN** the next task receives the next matching local start date, its shifted Deadline and shifted reminder, and the follows relation

#### Scenario: No schedule fields stay empty
- **WHEN** a recurring task has no Deadline and no reminder
- **THEN** the next task has Od computed from the recurrence and empty Deadline and reminder

#### Scenario: Won't do and duplicate do not recur
- **WHEN** a recurring task is closed with resolution won't_do or duplicate
- **THEN** no next task is created

#### Scenario: Manual follow-up does not block cadence
- **WHEN** a recurring task already has a manual follows relation pointing to it and is completed with completed resolution
- **THEN** the server still creates the cadence next task and both follows relations remain

#### Scenario: Re-completing the source is idempotent
- **WHEN** a completed recurring task is reopened and completed again
- **THEN** no second cadence task is created and only one cadence.created event exists for the source

### Requirement: Cadence result and audit
The server SHALL append a system-attributed cadence.created event on the source task whose after_json contains next_task_id, title, available_from, due_at, reminder_at, reminder_repeat_minutes and recurrence_kind. It SHALL also append system-attributed tasks.create and task_relations.create events for the generated task and follows relation. After the cadence event reaches the synced local store, the app SHALL show a success toast with the next task title, Od, Deadline and reminder and an Otwórz action for the new task, and the source task history SHALL show Utworzono następne zadanie (kadencja) with the same details. Historical cadence events already present when the app loads SHALL NOT produce a toast.

#### Scenario: Cadence event is recorded
- **WHEN** the server creates a next cadence task
- **THEN** one cadence.created event references the source task and the new task with its Od, Deadline, reminder and repeat, while the new task and relation events are attributed to system

#### Scenario: History shows the created next task
- **WHEN** the source task detail receives the cadence event
- **THEN** its history card says Utworzono następne zadanie (kadencja) and lists Następne zadanie with the title, Od, Deadline and Przypomnienie

#### Scenario: Toast announces the created next task
- **WHEN** a new cadence event arrives through sync after the user completes a recurring task
- **THEN** one toast announces the next title, Od, Deadline and reminder and offers Otwórz to open the generated task

#### Scenario: Old cadence events stay silent
- **WHEN** the app loads with existing cadence.created events in the local store
- **THEN** no toast is shown for those historical events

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
- **WHEN** the follow-up editor is open and the user views its relations
- **THEN** it shows Następuje po: source, and opening the source shows Poprzedza: follow-up

#### Scenario: Pending relation draft warns before follow-up
- **WHEN** the source task has a selected but unadded relation target and the user submits a Follow-up
- **THEN** the app asks before discarding that relation draft and does not create the follow-up when the user cancels
