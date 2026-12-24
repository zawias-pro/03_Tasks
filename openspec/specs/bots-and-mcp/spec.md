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
The server SHALL expose Streamable HTTP MCP at /mcp authenticated with a bearer bt_ token. The MCP server SHALL expose tools list_tasks, get_task, create_task, update_task, add_comment, create_relation, list_tags and create_tag. Read tools SHALL be available to read and full bots; write tools SHALL require full permission. list_tasks SHALL default to kind task and accept kind event; create_task and update_task SHALL accept kind task or event.

#### Scenario: Full bot reads and writes through MCP
- **WHEN** a full bot calls search or list_tasks and then create_task over /mcp
- **THEN** the list is scoped to the bot's workspace and the new task is stored with the bot as its audit actor

#### Scenario: Read bot uses a write tool
- **WHEN** a read bot calls create_task or update_task over MCP
- **THEN** the call is refused and no task is changed

#### Scenario: Missing or invalid token
- **WHEN** a request to /mcp has no bearer token or an unknown bt_ token
- **THEN** the server rejects it and no workspace data is returned
