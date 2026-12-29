# audit-and-comments Specification

## Purpose
Keep an immutable, attributable history of every task change and keep user discussion separate from that history.

## Requirements

### Requirement: Append-only audit events
The server SHALL append an event for every audited mutation: task create and update, soft delete and restore, tag create and update, soft delete and restore, relation create and delete, comment create, and cadence task creation. An event SHALL record id, workspace, actor kind, actor id, actor name, source, action, entity, entity id, before state, after state and created timestamp. Task snapshots SHALL include planned_week, today_time, starts_at and ends_at. Tag snapshots SHALL include deleted_at, and soft tag deletion and restore SHALL use actions tag.delete and tag.restore while other tag edits stay tags.update. Cadence-generated task, relation and cadence.created events SHALL identify the system actor. Events SHALL be immutable; update and delete of event records SHALL be refused by API rules.

#### Scenario: Task update records before and after
- **WHEN** a user changes a task's title from A to B
- **THEN** one event records action tasks.update, entity tasks, entity_id of the task, before title A and after title B

#### Scenario: Soft delete and restore are audited
- **WHEN** a user deletes a task and later restores it
- **THEN** separate delete and restore events are recorded with their actors and timestamps

#### Scenario: Tag soft delete and restore are audited
- **WHEN** a user soft-deletes a tag and later restores it
- **THEN** event records with actions tag.delete and tag.restore store the actor, timestamps, the tag name and before_json and after_json with deleted_at changing from empty to a timestamp and back

#### Scenario: Cadence creation is audited on the source task
- **WHEN** completing a recurring task creates the next task
- **THEN** a system-attributed cadence.created event on the source task records the next task id, title, Od, Deadline, reminder and repeat, alongside the system task-create and relation-create events

#### Scenario: Event cannot be edited
- **WHEN** an API client tries to update or delete an event record
- **THEN** the server refuses the operation and the event remains unchanged

### Requirement: Human, bot and system attribution
An event SHALL distinguish actors by actor_kind, actor_id, actor_name and source. User edits SHALL be attributed to the signed-in user; bot edits SHALL be attributed to the bot's kind and name when authenticated with a bot token; system actions such as cadence creation SHALL identify a system or bot actor distinct from a human user.

#### Scenario: Bot edit is attributed to the bot
- **WHEN** a full-access bot updates a task through the API or MCP
- **THEN** the audit event has actor_kind bot and the bot's name and source instead of a human actor

#### Scenario: User edit stays human
- **WHEN** the owner edits a task in the app
- **THEN** the event identifies the user actor and the app source

### Requirement: Comments are separate from history
Comments SHALL be stored in the comments collection with task, workspace, body, author kind, author id, author name and created timestamp. Creating a comment SHALL append an audit event that says a comment was added, while the comment body SHALL live in the comment record and SHALL NOT be duplicated into history snapshots. The task detail view SHALL show comments and history in separate sections below the task attributes.

#### Scenario: Comment appears separately
- **WHEN** a user adds a comment to a task
- **THEN** the comment body appears in the comments list and the history contains a comment-created event without duplicating the body

#### Scenario: History is read-only
- **WHEN** the user opens the history section of a task
- **THEN** the entries show what happened, who did it and when, and there is no control to edit or delete an event

### Requirement: Readable change history
The task editor SHALL render each audited event as a card whose top line names the actor and timestamp, followed by the action in Polish. For a task update, the card SHALL compare before_json and after_json, list only changed fields using human labels, including Typ for task and event kind, show the old value muted and the new value emphasized, describe tag changes as dodano or usunięto with #names, truncate long description previews, and never show raw JSON. History SHALL include relation create and delete events for both tasks that are endpoints of the relation, showing the reciprocal relation wording with the other task title, and comment create events. History SHALL show cadence.created as Utworzono następne zadanie (kadencja) with Następne zadanie and Od, Deadline and Przypomnienie for tasks or Początek, Koniec and Przypomnienie for events, including its repeat. The history section SHALL show the five newest events by default and offer a Pokaż wcześniejsze button with the remaining count.

#### Scenario: Edited task history lists changed fields
- **WHEN** a user saves an update that changes the title, status and assigns a tag
- **THEN** the history card lists Tytuł with old and new values, Status with old and new values, and Tagi with dodano #name, while unchanged fields do not appear

#### Scenario: Relation appears in both tasks' history
- **WHEN** a user adds a blocks relation from task A to task B
- **THEN** task A history shows Dodano relację with Relacja: Blokuje: B and task B history shows Dodano relację with Relacja: Jest blokowane przez: A

#### Scenario: Relation removal appears in history
- **WHEN** a user removes a relation between two tasks
- **THEN** both tasks' history shows Usunięto relację with the removed relation wording and the other task title

#### Scenario: Cadence result appears in history
- **WHEN** a recurring task is completed and the cadence event arrives
- **THEN** its history shows Utworzono następne zadanie (kadencja) with the generated title, Od, Deadline, reminder and repeat

#### Scenario: Long history is progressive
- **WHEN** a task has more than five audit events
- **THEN** five newest history cards are shown and a Pokaż wcześniejsze button reveals the rest
