# workspaces-and-access Specification

## Purpose
Make the workspace the tenant boundary for all task data from the start, while keeping the MVP access model limited to the owner and owner-linked bots.

## Requirements

### Requirement: Workspace tenancy
Every task, tag, relation, comment, event and bot SHALL belong to exactly one workspace. Records SHALL be readable and writable only by the workspace owner or an authorized workspace member or bot; cross-workspace requests SHALL be refused.

#### Scenario: Cross-workspace task is not exposed
- **WHEN** a user of workspace A requests a task or list from workspace B
- **THEN** the request returns no data from workspace B and writes are refused

#### Scenario: Records carry the workspace
- **WHEN** a task, tag, relation, comment or event is created
- **THEN** it stores the workspace id of the authenticated actor's workspace

### Requirement: Personal workspace bootstrap
On sign-in the client SHALL reuse an existing workspace owned by the user and SHALL create one named Osobisty with the user as owner when none exists. The client SHALL scope local IndexedDB queries and writes to that workspace id.

#### Scenario: Reuse existing workspace
- **WHEN** the owner signs in after the workspace already exists
- **THEN** the app loads the existing Osobisty workspace without creating a duplicate

#### Scenario: First login
- **WHEN** a new owner signs in with no workspace
- **THEN** the app creates Osobisty and starts loading its tasks into the local store

### Requirement: MVP access model
In the MVP human access SHALL be limited to the workspace owner, and shared access SHALL be provided only through owner-linked bots with read or full permission. The data model SHALL retain workspace_members for future human sharing without exposing another user's workspace data. Public user signup SHALL be closed; accounts SHALL be created by a PocketBase superuser.

#### Scenario: Public signup is closed
- **WHEN** an unauthenticated client tries to create a users record through public registration
- **THEN** the request is refused and only a superuser can create the account

#### Scenario: Bot access follows the workspace
- **WHEN** a bot is created for a workspace
- **THEN** the bot record and its workspace link are stored and every bot request is limited to that workspace
