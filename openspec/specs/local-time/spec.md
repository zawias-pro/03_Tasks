# local-time Specification

## Purpose
Store and exchange all timestamps in UTC on the server while showing, editing and comparing dates in the user's local time zone in the PWA.

## Requirements

### Requirement: Server stores UTC
PocketBase timestamps, task due_at, reminder_at, reminder_snoozed_until, recurrence dates and audit/comment created fields SHALL be stored and returned in UTC. A local datetime chosen in the editor SHALL be converted to a UTC ISO instant before it is written.

#### Scenario: Local datetime is sent as UTC
- **WHEN** the user sets a due date to 2026-12-31 00:30 in Europe/Warsaw
- **THEN** the stored due_at is 2026-12-30T23:30:00.000Z in UTC

### Requirement: Local display and input
The app SHALL display and edit due_at, reminder_at, available_from, comments and activity history in the user's local time zone. A server UTC timestamp SHALL be converted to local date and time before rendering; datetime-local inputs SHALL contain local wall-clock time. The app SHALL NOT render raw UTC clock time or a UTC-derived calendar day for a local user.

#### Scenario: Due date uses local day
- **WHEN** a task due_at is 2026-12-30T23:30:00.000Z and the browser is in Europe/Warsaw
- **THEN** the task card shows 2026-12-31 and not 2026-12-30

#### Scenario: History shows local time
- **WHEN** the task was changed with a local due date of 2026-12-31 00:30
- **THEN** the activity history shows 2026-12-31 00:30 for the Termin change, not the UTC time 2026-12-30 23:30

#### Scenario: Reopening the editor preserves local time
- **WHEN** the user reopens a task whose due_at is 2026-12-30T23:30:00.000Z
- **THEN** the Termin datetime-local input contains 2026-12-31T00:30

### Requirement: Local date boundaries
The Today view, Dostępne teraz and overdue/today indicators SHALL compare the local calendar day, derived from the user's local time, not the UTC date.

#### Scenario: Around local midnight
- **WHEN** the local clock is just after midnight and an instant is still the previous day in UTC
- **THEN** Today and Dostępne teraz use the new local date and overdue checks compare against it
