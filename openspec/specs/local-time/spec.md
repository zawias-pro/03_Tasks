# local-time Specification

## Purpose
Store and exchange timestamps in UTC on the server while showing, editing and comparing dates in the user's local time zone in the PWA.

## Requirements

### Requirement: Server stores UTC
PocketBase timestamps, task due_at, starts_at, ends_at, reminder_at, reminder_snoozed_until, recurrence dates and audit/comment created fields SHALL be stored and returned in UTC. A local date chosen for Deadline (due_at), Od (available_from), or an all-day event Początek or Koniec (starts_at, ends_at), including next dates calculated by cadence, SHALL be converted to the UTC instant of local midnight in Europe/Warsaw for that date; a local datetime chosen for a reminder or a timed event start or end SHALL be converted to its UTC instant before it is written. planned_week SHALL be stored as a local calendar Monday date YYYY-MM-DD without timezone conversion, and today_time SHALL be stored as local HH:MM. Cadence SHALL preserve the reminder's local wall-clock time across the next cycle, including across daylight saving changes, rather than copying a UTC hour.

#### Scenario: Local due date is sent as UTC
- **WHEN** the user sets Deadline to 2026-12-31 in Europe/Warsaw
- **THEN** the stored due_at is 2026-12-30T23:00:00.000Z in UTC

#### Scenario: Local reminder datetime is sent as UTC
- **WHEN** the user sets Przypomnienie to 2026-12-31 00:30 in Europe/Warsaw
- **THEN** the stored reminder_at is 2026-12-30T23:30:00.000Z in UTC

#### Scenario: Cadence keeps local reminder time
- **WHEN** a recurring task with a 09:00 Europe/Warsaw reminder is completed and its next occurrence falls in summer time
- **THEN** the next reminder is stored as the UTC instant of 09:00 local summer time and the editor shows 09:00

### Requirement: Local display and input
The app SHALL display task due_at and available_from as local calendar dates without time and edit them with date-only calendar pickers labeled Deadline and Od. Event starts_at and ends_at SHALL be displayed and edited as local dates with optional local hour and minute selects, where no time means an all-day event. Reminder editing SHALL combine the calendar date with hour and minute selects containing local wall-clock time. Comments and activity history SHALL use local time where they show a time, while Od and Deadline changes in history SHALL show only the local date. A server UTC timestamp SHALL be converted to local date or time before rendering; the app SHALL NOT render raw UTC clock time or a UTC-derived calendar day for a local user.

#### Scenario: Due date uses local day
- **WHEN** a task due_at is 2026-12-30T23:00:00.000Z and the browser is in Europe/Warsaw
- **THEN** the task card shows 2026-12-31 and not 2026-12-30

#### Scenario: Due date picker has no time
- **WHEN** the user opens a task whose due_at is 2026-12-30T23:00:00.000Z in Europe/Warsaw
- **THEN** the Deadline row shows 2026-12-31 and its calendar picker offers no hour control

#### Scenario: History shows local due date
- **WHEN** the task due date was changed to the local date 2026-12-31
- **THEN** the history shows Deadline with 2026-12-31 and not the UTC date 2026-12-30 or a clock time

#### Scenario: Timed event keeps local wall-clock time
- **WHEN** the user sets event Początek to 2027-02-14 18:00 and Koniec to 2027-02-15 20:00 in Europe/Warsaw
- **THEN** starts_at and ends_at are stored as the UTC instants of those local times and the editor shows the same local date and time

#### Scenario: All-day event uses local date
- **WHEN** the user sets event Początek to 2027-02-14 without a time
- **THEN** starts_at is the UTC instant of local midnight for 2027-02-14 and the editor shows 2027-02-14 without a time

### Requirement: Local date boundaries
The Today view, Kadencje availability styling, Timeline dates and overdue/today indicators SHALL compare the local calendar day, derived from the user's local time, not the UTC date.

#### Scenario: Around local midnight
- **WHEN** the local clock is just after midnight and an instant is still the previous day in UTC
- **THEN** Today, Kadencje future-task styling, Timeline and overdue checks use the new local date
