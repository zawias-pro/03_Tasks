# reminders-and-push Specification

## Purpose
Deliver reliable repeating reminders as Web Push notifications with actions that remain safe offline.

## Requirements

### Requirement: Reminder fields
A task SHALL store reminder_at, reminder_repeat_minutes, reminder_last_sent_at and reminder_snoozed_until. The editor SHALL show them under Terminy i przypomnienia as Przypomnienie and Powtarzaj co (min), with Od and Deadline as separate date-only rows. Setting a reminder datetime without an explicit repeat interval SHALL default the repeat interval to 30 minutes in the editor and on the server. Clearing reminder_at SHALL clear reminder_repeat_minutes, reminder_last_sent_at and reminder_snoozed_until. Changing reminder_at to another time SHALL reset reminder_last_sent_at and reminder_snoozed_until so the new reminder is not suppressed by an older delivery. A repeat interval SHALL be between 1 and 1440 minutes.

#### Scenario: Reminder defaults repeat
- **WHEN** a user sets a reminder datetime
- **THEN** the editor immediately shows and saves Powtarzaj co (min) as 30 minutes and the task has reminder_repeat_minutes equal to 30

#### Scenario: Clearing a reminder clears its state
- **WHEN** a user clears Przypomnienie on a task that was already sent and snoozed
- **THEN** reminder_at, reminder_repeat_minutes, reminder_last_sent_at and reminder_snoozed_until are empty or zero

#### Scenario: Changing reminder time allows immediate delivery
- **WHEN** a user changes an already sent reminder to a new datetime
- **THEN** reminder_last_sent_at and reminder_snoozed_until are reset and the worker can deliver at the new time

### Requirement: Repeating delivery until done
The push worker SHALL send a notification when a task has reminder_at due, is not done, is not snoozed past the current time, and either has not been sent or the repeat interval has elapsed since reminder_last_sent_at. After sending, it SHALL record reminder_last_sent_at and SHALL repeat every reminder_repeat_minutes until the task is done, the reminder is cleared or the task is deleted. Sending SHALL target subscriptions in the task's workspace only.

#### Scenario: Reminder repeats every interval
- **WHEN** a task has repeat interval 15 minutes and reminder_last_sent_at is at least 15 minutes ago
- **THEN** the worker sends another notification and updates reminder_last_sent_at

#### Scenario: Done task stops reminders
- **WHEN** the task status is done
- **THEN** the worker sends no further notifications for that reminder

#### Scenario: Other workspace is isolated
- **WHEN** a task reminder fires in one workspace
- **THEN** only push subscriptions of that workspace receive it

### Requirement: Notification actions
A reminder notification SHALL offer the actions Zrobione, Drzemka 10 min and Dismiss. Zrobione SHALL mark the task done with resolution completed, stop further reminders and trigger the normal cadence rules. Drzemka 10 min SHALL suppress delivery for 10 minutes by setting reminder_snoozed_until. Dismiss SHALL close the current occurrence without marking the task done, clearing the reminder or disabling later repeated occurrences.

#### Scenario: Done from notification
- **WHEN** the user activates Zrobione on a reminder notification
- **THEN** the task becomes done with resolution completed and later repeat sends stop

#### Scenario: Snooze from notification
- **WHEN** the user activates Drzemka 10 min
- **THEN** no reminder is delivered for 10 minutes and the task stays open with its reminder

#### Scenario: Dismiss one occurrence
- **WHEN** the user activates Dismiss
- **THEN** the current notification closes and the next scheduled repeat still fires

### Requirement: Offline reminder actions
A notification action SHALL apply its change to the local Dexie store and queue it in the outbox, so it works offline and synchronises with the same audit and cadence behaviour as an in-app edit.

#### Scenario: Done while offline
- **WHEN** the device is offline and the user activates Zrobione from a notification
- **THEN** the task is locally done with resolution completed, the change waits in the outbox and syncs on reconnect

### Requirement: Push registration
The app SHALL register a service worker and request a push subscription only in production builds with a configured VAPID public key. A subscription SHALL be stored in push_subscriptions for the signed-in user and workspace, and the interface SHALL show whether push is enabled or offer to enable it.

#### Scenario: Enable push
- **WHEN** the user accepts notifications in a production build with VAPID configured
- **THEN** a subscription is created and stored for the current user and workspace, and the interface shows Push włączony
