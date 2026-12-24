# local-time Specification

## Purpose
Store and exchange timestamps in UTC on the server while showing, editing and comparing dates in the user's local time zone in the PWA.

## Requirements

### Requirement: Server stores UTC
PocketBase timestamps, task due_at, reminder_at, reminder_snoozed_until, recurrence dates and audit/comment created fields SHALL be stored and returned in UTC. A local date chosen for Termin or Dostępne od SHALL be converted to the UTC instant of local midnight for that date; a local datetime chosen for a reminder SHALL be converted to its UTC instant before it is written.

#### Scenario: Local due date is sent as UTC
- **WHEN** the user sets Termin to 2026-12-31 in Europe/Warsaw
- **THEN** the stored due_at is 2026-12-30T23:00:00.000Z in UTC

#### Scenario: Local reminder datetime is sent as UTC
- **WHEN** the user sets Przypomnienie to 2026-12-31 00:30 in Europe/Warsaw
- **THEN** the stored reminder_at is 2026-12-30T23:30:00.000Z in UTC

### Requirement: Local display and input
The app SHALL display due_at and available_from as local calendar dates without time and edit them with date-only inputs. Reminder inputs SHALL remain datetime-local inputs containing local wall-clock time. Comments and activity history SHALL use local time where they show a time, while the Termin change in history SHALL show only the local date. A server UTC timestamp SHALL be converted to local date or time before rendering; the app SHALL NOT render raw UTC clock time or a UTC-derived calendar day for a local user.

#### Scenario: Due date uses local day
- **WHEN** a task due_at is 2026-12-30T23:00:00.000Z and the browser is in Europe/Warsaw
- **THEN** the task card shows 2026-12-31 and not 2026-12-30

#### Scenario: Due date input has no time
- **WHEN** the user opens a task whose due_at is 2026-12-30T23:00:00.000Z in Europe/Warsaw
- **THEN** the Termin field is a date input with value 2026-12-31 and no hour control

#### Scenario: History shows local due date
- **WHEN** the task due date was changed to the local date 2026-12-31
- **THEN** the history shows Termin with 2026-12-31 and not the UTC date 2026-12-30 or a clock time

### Requirement: Local date boundaries
The Today view, Dostępne teraz and overdue/today indicators SHALL compare the local calendar day, derived from the user's local time, not the UTC date.

#### Scenario: Around local midnight
- **WHEN** the local clock is just after midnight and an instant is still the previous day in UTC
- **THEN** Today and Dostępne teraz use the new local date and overdue checks compare against it
