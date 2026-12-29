# bots-and-mcp Specification

## Purpose
Let the owner create scoped bot identities for automation and expose task tools through HTTP endpoints and MCP without exposing the owner's password or tokens.

## Requirements

### Requirement: Owner-managed bots
The workspace owner SHALL be able to create a bot with a name, permission read or full, and optional workspace using the authenticated owner session at POST /api/tasks/bots. The response SHALL return a bt_ token exactly once; the server SHALL store only its SHA-256 hash. A bot SHALL be linked to its owner and workspace and SHALL be disableable by the owner.

#### Scenario: Create a bot
- **WHEN** the owner sends POST /api/tasks/bots with a name and permission full
- **THEN** the response contains the bot id and a bt_ token once, and the stored bot holds only the token hash

#### Scenario: Unauthenticated bot creation
- **WHEN** a request without an owner session tries to create a bot
- **THEN** the server refuses the request and no bot is created

### Requirement: Bot settings view
The app SHALL provide a Ustawienia view reachable from the desktop sidebar and the mobile menu. The view SHALL list the owner's bots with name, permission, active or disabled status and last use, SHALL allow creating a bot with a name and read or full permission through POST /api/tasks/bots, SHALL display the returned bt_ token exactly once until the user hides it or creates another, and SHALL allow disabling, enabling and deleting each bot. After the token is hidden or the view is reloaded it SHALL NOT be displayed again.

#### Scenario: Create a bot from settings
- **WHEN** the owner opens Ustawienia, enters a name and permission and activates Utwórz bota
- **THEN** the bot appears in the list and its bt_ token is shown once with copy and hide controls

#### Scenario: Disable a bot from settings
- **WHEN** the owner activates Wyłącz on an active bot
- **THEN** the bot becomes disabled in the list and the server refuses its token

#### Scenario: Delete a bot from settings
- **WHEN** the owner confirms deleting a bot
- **THEN** the bot disappears from the list and its token is refused

### Requirement: Bot authentication and scoping
A bot SHALL authenticate with its bt_ token through POST /api/tasks/bot-session or X-Bot-Token on supported API writes. A read bot SHALL be refused every task, tag, relation or comment write; a full bot SHALL be able to perform the writes its owner can perform inside the bot's workspace. A disabled or revoked bot token SHALL be refused. Bot writes SHALL be audited as the bot actor, not as the owner.

#### Scenario: Read bot cannot write
- **WHEN** a read bot sends a task update or comment create
- **THEN** the server refuses the write and the task and audit log stay unchanged

#### Scenario: Full bot writes
- **WHEN** a full bot updates a task in its workspace
- **THEN** the write succeeds and the audit event names the bot actor

#### Scenario: Disabled bot is refused
- **WHEN** an owner disables a bot and the bot tries a request with its old token
- **THEN** the request is refused

#### Scenario: Cross-workspace bot write
- **WHEN** a bot tries to read or write a task in another workspace
- **THEN** the request is refused and no data from the other workspace is returned

### Requirement: MCP endpoint
The server SHALL expose Streamable HTTP MCP at /mcp authenticated with a bearer bt_ token. The MCP server SHALL expose tools list_tasks, get_task, create_task, update_task, add_comment, create_relation, list_tags, create_tag and delete_tag. Read tools SHALL be available to read and full bots; write tools SHALL require full permission. list_tasks SHALL default to kind task and accept kind event; create_task and update_task SHALL accept kind task or event, due_at, available_from, planned_week, today_time, starts_at and ends_at. list_tags SHALL return active tags by default and include soft-deleted tags only when include_deleted is true; delete_tag SHALL soft-delete a tag in the bot workspace without removing it from tasks or audit history.

#### Scenario: Full bot reads and writes through MCP
- **WHEN** a full bot calls search or list_tasks and then create_task over /mcp
- **THEN** the list is scoped to the bot's workspace and the new task is stored with the bot as its audit actor

#### Scenario: Read bot uses a write tool
- **WHEN** a read bot calls create_task, update_task, create_tag or delete_tag over MCP
- **THEN** the call is refused and no task or tag is changed

#### Scenario: Full bot lists and deletes a tag over MCP
- **WHEN** a full bot calls list_tags and delete_tag for a tag in its workspace
- **THEN** list_tags hides the tag after deletion unless include_deleted is true, the tag row stays for audit and the event names the bot actor

#### Scenario: Missing or invalid token
- **WHEN** a request to /mcp has no bearer token or an unknown bt_ token
- **THEN** the server rejects it and no workspace data is returned

#### Scenario: Bot plans a week and schedules an event over MCP
- **WHEN** a full bot creates a task with planned_week and today_time or an event with starts_at and ends_at over MCP
- **THEN** the fields are stored subject to the same week, time and event validation as user API writes
