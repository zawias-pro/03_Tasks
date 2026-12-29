# cadence-and-followups Specification

## Purpose
Create the next task automatically after completing repeated work with an explicit Od, Deadline and reminder schedule, preview and audit the result, and let a user link a manual follow-up.

## Requirements

### Requirement: Recurrence configuration
A task SHALL support recurrence_kind none, after_completion, weekdays, day_of_month or yearly. After_completion SHALL carry a positive interval in days; weekdays SHALL carry a non-empty list of weekday codes; day_of_month SHALL carry a day from 1 to 31; yearly SHALL carry an MM-DD anchor. The default SHALL be none with empty parameters. Recurrence SHALL be independent of Od, Deadline and Przypomnienie for tasks and of Początek, Koniec and Przypomnienie for events, which remain editable schedule fields. The editor's Powtarzanie read row SHALL summarize the configured cadence with actual values, including Co N dni po ukończeniu with the configured number, selected weekdays, month day or yearly date, so the interval is visible without expanding the form.

#### Scenario: Recurrence persists on the task
- **WHEN** a user saves after_completion with interval 7 and later reopens the task offline
- **THEN** the editor shows the same recurrence kind and interval from the local store

#### Scenario: Schedule stays independent of cadence
- **WHEN** a task with recurrence none has Od, Deadline and a reminder
- **THEN** all three schedule fields are stored and shown without enabling cadence

#### Scenario: Cadence summary shows the interval
- **WHEN** a task has after_completion cadence with interval 7 and the editor is open
- **THEN** the Powtarzanie row shows Co 7 dni po ukończeniu without expanding it

### Requirement: Completion confirmation and preview
Before any task changes to done in the editor, the app SHALL open a completion confirmation with a resolution select and SHALL NOT save status done until the user confirms. For a recurring task with resolution completed it SHALL preview the next task title, Od, Deadline and Przypomnienie shifted by the recurrence, and for a recurring event it SHALL preview the next title, Początek, Koniec and Przypomnienie; for won't_do or duplicate, or a non-recurring task, it SHALL state that no next task will be created. Cancelling SHALL leave the task with its previous status. Task lists SHALL NOT provide a direct completion control; tapping a list row opens the task editor.

#### Scenario: Preview before completion
- **WHEN** a user selects done for a recurring task with Od, Deadline and reminder
- **THEN** the confirmation shows the next task title, its Od, its Deadline and its shifted reminder before anything is saved

#### Scenario: Cancel keeps the task open
- **WHEN** the user cancels the recurring completion confirmation
- **THEN** the task remains open with its previous status and no next task is created

#### Scenario: Non-recurring completion asks first
- **WHEN** a user selects done for a non-recurring task in the editor
- **THEN** a confirmation with a resolution select appears and cancelling leaves the task with its previous status

#### Scenario: Refused resolution does not create a next task
- **WHEN** the user chooses won't_do or duplicate in the completion confirmation
- **THEN** the task becomes done with that resolution and the server creates no next task

#### Scenario: List has no direct completion control
- **WHEN** the user taps an open task in a list
- **THEN** the task editor opens with status open and no completion happens from the list

### Requirement: Cadence task on completion
When a task changes to done with resolution completed and recurrence_kind other than none, the server SHALL create exactly one next task in the same workspace, copy its title, description, priority, tags, kind and recurrence configuration, set status open, resolution empty, inbox false, in_today false, today_time empty and planned_week empty, and create a follows relation from the new task to the completed task. For a task the next due schedule uses available_from, due_at and starts_at and ends_at stay empty; for an event the next schedule uses starts_at and ends_at with available_from and due_at empty. Idempotency SHALL be tracked by a cadence.created event for the source task, so a manual follows relation SHALL NOT block cadence and reopening and completing the source again SHALL NOT create a duplicate. A completion with resolution won't_do or duplicate, or with recurrence none, SHALL NOT create a next task.

The next occurrence date SHALL be computed in the Europe/Warsaw local calendar: after_completion adds the interval days to the completion date; weekdays picks the next selected weekday strictly after the base date, falling back to seven days; day_of_month picks the next matching day strictly after that base date clamped to the month length; yearly picks the next MM-DD anchor strictly after that base date clamped to the month length. For tasks the base date is the later of the completion date and source Deadline, the anchor is source Od when present, otherwise source Deadline, otherwise the completion date, and next Deadline is next Od plus the calendar-day distance from the anchor to source Deadline. For events the base date is the later of the completion date and source Początek, the anchor is source Początek or the completion date, next Początek preserves the source local wall-clock time on that date, and next Koniec preserves the source local end time at the same day distance from the source Koniec, or stays empty when the source has no Koniec. The next reminder SHALL preserve the source local wall-clock time on next occurrence plus the calendar-day distance from the anchor to the source reminder local date, with its repeat interval preserved and defaulted to 30 minutes when missing, or be empty when the source has no reminder. Stored available_from, due_at, starts_at and ends_at SHALL be UTC instants of the Europe/Warsaw local date or wall-clock time chosen.

#### Scenario: Full schedule shifts to the next occurrence
- **WHEN** a task with after_completion interval 7, Od on day 0, Deadline on day 2 and a 09:00 reminder on day 0 is completed on day 0
- **THEN** the next task has Od on day 7, Deadline on day 9 and a 09:00 reminder on day 7 with the same repeat interval

#### Scenario: Event cadence shifts start and end
- **WHEN** an event starting day 0 at 18:00 and ending day 2 at 20:00 with after_completion interval 7 is completed on day 0
- **THEN** the next event starts day 7 at 18:00 and ends day 9 at 20:00, with empty Od and Deadline

#### Scenario: Event cadence can be all-day
- **WHEN** a recurring all-day event has starts_at as a date without time
- **THEN** the next event starts on the next occurrence as an all-day date without time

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
The server SHALL append a system-attributed cadence.created event on the source task whose after_json contains next_task_id, title, kind, available_from, due_at, starts_at, ends_at, reminder_at, reminder_repeat_minutes and recurrence_kind. It SHALL also append system-attributed tasks.create and task_relations.create events for the generated task and follows relation. After the cadence event reaches the synced local store, the app SHALL show a success toast with the next task title, Od, Deadline and reminder and an Otwórz action for the new task, and the source task history SHALL show Utworzono następne zadanie (kadencja) with the same details. Historical cadence events already present when the app loads SHALL NOT produce a toast, including after reloading or reopening the installed app with cadence events already in the local store.

#### Scenario: Old cadence events stay silent after reload
- **WHEN** the app is reloaded or reopened with cadence.created events already saved in the local store
- **THEN** it waits for the local history to load before marking those events as seen and shows no cadence toast for them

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
A task created by cadence SHALL have empty planned_week and today_time, SHALL not appear in Today or Inbox, SHALL appear in Kadencje greyed out while its available_from date is in the future, and SHALL not trigger a push notification merely because it became available. Once the current local date reaches available_from it SHALL appear normally in Kadencje without grey styling. It SHALL stay editable from Wszystkie and Kadencje and SHALL remain in the workspace with inbox false.

#### Scenario: Future cadence task is greyed in Kadencje
- **WHEN** the next cadence task has available_from in the future
- **THEN** it is absent from Inbox and Today, appears greyed out in Kadencje, and no availability notification is sent

#### Scenario: Cadence task becomes available
- **WHEN** the current date reaches the cadence task's available_from
- **THEN** the task appears normally in Kadencje without grey styling and without any push notification

### Requirement: Manual follow-up
A user SHALL be able to create a follow-up task from a task by providing a non-empty title and confirming that the source task will be closed. The new task SHALL be created in the same workspace as an open Inbox task with inbox true, today false, a follows relation to the source task and tags identical to the source task. Confirming SHALL mark the source task done with resolution completed (keeping an already done source unchanged), after which the editor SHALL switch to the new task in Inbox, where the new task is first and highlighted, and both tasks SHALL show the reciprocal follow relation. Cancelling SHALL create no task and leave the source unchanged.

#### Scenario: Create follow-up
- **WHEN** the user reveals Dodaj follow-up, enters a title, submits it and confirms closing the source
- **THEN** a new open Inbox task with the same tags is created with a follows relation to the source, the source becomes done with resolution completed, the editor switches to the new task and both tasks show the reciprocal relation

#### Scenario: Follow-up copies tags
- **WHEN** the source task carries tags and the user creates a follow-up
- **THEN** the new task has identical tag ids to the source task

#### Scenario: Follow-up cancel leaves source open
- **WHEN** the user cancels the confirmation that closing the source task is required for a follow-up
- **THEN** no follow-up task or relation is created and the source task keeps its previous status and resolution

#### Scenario: Follow-up is linked both ways
- **WHEN** the follow-up editor is open and the user views its relations
- **THEN** it shows Następuje po: source, and opening the source shows Poprzedza: follow-up

#### Scenario: Pending relation draft warns before follow-up
- **WHEN** the source task has a selected but unadded relation target and the user submits a follow-up
- **THEN** the app asks before discarding that relation draft and does not create the follow-up when the user cancels
