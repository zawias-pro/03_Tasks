# offline-sync Specification

## Purpose
Make the installed PWA usable with no network or VPN: every view reads from local storage, every edit is queued locally and synchronisation runs when a connection returns.

## Requirements

### Requirement: Local store is the source of truth
The client SHALL keep a complete local copy of the user's tasks, tags, relations, comments and history in IndexedDB through Dexie, and SHALL render every view from that copy. Edits SHALL be applied to the local store before any network request.

#### Scenario: Edit with no network
- **WHEN** the device is offline and the user creates, edits, completes, deletes or restores tasks, tags, relations or comments
- **THEN** every change is visible immediately and survives a page reload

#### Scenario: Offline tag soft delete syncs
- **WHEN** the device is offline and the user soft-deletes a tag in Ustawienia
- **THEN** the tag disappears from active tag lists immediately, the outbox queues its update with deleted_at, and reconnecting sends the update while keeping the tag tombstone and task references

#### Scenario: Installed app opens offline
- **WHEN** the installed PWA is opened with no network or VPN after a previous successful sign-in
- **THEN** it opens to the local tasks without an error page

### Requirement: Quick capture
Quick capture SHALL accept only a title, SHALL require the title to be non-empty after trimming, and SHALL create the local open task in Inbox immediately, even offline. The input SHALL clear after a successful local create.

#### Scenario: Capture while offline
- **WHEN** the network is offline and the user enters a title and submits capture
- **THEN** the task appears in Inbox immediately, the capture input clears and the change is queued in the outbox

### Requirement: Outbox and idempotent sync
Every local create, update and delete SHALL be queued in the Dexie outbox with its collection, entity id, operation and payload, including planned_week, today_time, starts_at and ends_at for tasks. The outbox SHALL coalesce repeated changes to the same entity, SHALL drain sequentially to PocketBase, SHALL reuse client-generated ids so a retry is idempotent, and SHALL keep failed items queued for a later retry.

#### Scenario: Offline edits upload on reconnect
- **WHEN** the device made edits offline and the network or VPN returns
- **THEN** the outbox sends the queued writes in order, clears sent items and pulls remote records without dropping pending local edits

#### Scenario: Retry after lost response
- **WHEN** a create request succeeds on the server but its response is lost and the client retries with the same client id
- **THEN** the server returns the existing record instead of failing and the outbox completes

### Requirement: Sync status
The interface SHALL show whether the app is offline, has pending changes, is syncing or is synchronised, and SHALL show the number of pending changes when offline with queued edits. A failed sync SHALL be shown as Błąd synchronizacji with the pending count when edits remain queued, instead of looking like a normal pending state, and the error detail SHALL be available in the status title and accessible label. Sync SHALL run on start, when connectivity returns, when the app becomes visible or focused again, on the periodic timer and after local changes while online.

#### Scenario: Offline pending status
- **WHEN** the browser reports offline while the outbox holds edits
- **THEN** the status reads Offline with the pending change count

#### Scenario: Failed sync with pending edits is visible
- **WHEN** an online sync attempt fails while queued edits remain
- **THEN** the status shows Błąd synchronizacji with the pending count and exposes the error detail

#### Scenario: Returning to the app retries sync
- **WHEN** the installed PWA becomes visible or focused and the network is online with queued edits
- **THEN** synchronization starts immediately instead of waiting for the next periodic timer

#### Scenario: Sync completes
- **WHEN** a successful sync drains the outbox and the connection is online
- **THEN** the status reads Zsynchronizowane

### Requirement: Authentication and workspace bootstrap
The app SHALL require a signed-in PocketBase user and SHALL reuse the user's workspace, creating one named Osobisty when none exists. Signing out SHALL clear the active session and local viewing state; local data stays scoped to the workspace.

#### Scenario: First sign-in creates workspace
- **WHEN** a user signs in for the first time
- **THEN** the app creates or loads the Osobisty workspace and loads its local data

#### Scenario: Sign-out returns to login
- **WHEN** the user signs out
- **THEN** the app clears the session and shows the login form
