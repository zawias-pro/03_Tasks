# audit-and-comments Specification

## Purpose
Keep an immutable, attributable history of every task change and keep user discussion separate from that history.

## Requirements

### Requirement: Append-only audit events
The server SHALL append an event for every audited mutation: task create and update, soft delete and restore, tag create, relation create and delete, and comment create. An event SHALL record id, workspace, actor kind, actor id, actor name, source, action, entity, entity id, before state, after state and created timestamp. Events SHALL be immutable; update and delete of event records SHALL be refused by API rules.

#### Scenario: Task update records before and after
- **WHEN** a user changes a task's title from A to B
- **THEN** one event records action tasks.update, entity tasks, entity_id of the task, before title A and after title B

#### Scenario: Soft delete and restore are audited
- **WHEN** a user deletes a task and later restores it
- **THEN** separate delete and restore events are recorded with their actors and timestamps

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
Comments SHALL be stored in the comments collection with task, workspace, body, author kind, author id, author name and created timestamp. Creating a comment SHALL append an audit event that says a comment was added, while the comment body SHALL live in the comment record and SHALL NOT be duplicated into history snapshots. The task editor SHALL show comments and history in separate sections of the Aktywność tab.

#### Scenario: Comment appears separately
- **WHEN** a user adds a comment to a task
- **THEN** the comment body appears in the comments list and the history contains a comment-created event without duplicating the body

#### Scenario: History is read-only
- **WHEN** the user opens the history section of a task
- **THEN** the entries show what happened, who did it and when, and there is no control to edit or delete an event
