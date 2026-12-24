# views-and-search Specification

## Purpose
Define the fixed task views, offline navigation, tag filtering and search behaviour.

## Requirements

### Requirement: Fixed views
The app SHALL expose these views: Inbox (non-deleted tasks with inbox true), Today (non-deleted tasks with today true), Dostępne teraz (non-done non-deleted tasks whose available_from is on or before the current date), Terminy (non-done non-deleted tasks with due_at), Wszystkie (all non-deleted tasks) and Usunięte (all soft-deleted tasks). Each view SHALL show its current count.

#### Scenario: Available tasks appear in Dostępne teraz
- **WHEN** a non-done task has available_from equal to or earlier than the current date and another non-done task has available_from in the future
- **THEN** only the first task appears in Dostępne teraz

#### Scenario: Deleted tasks are isolated
- **WHEN** a task has deleted_at set
- **THEN** it appears in Usunięte and not in Inbox, Today, Dostępne teraz, Terminy or Wszystkie

### Requirement: Tag list and filtering
The interface SHALL show a tag list with a stable colour marker and a count of non-deleted tasks for each tag, SHALL allow filtering by one tag at a time, and SHALL show task tags on task cards. Selecting a tag SHALL show all non-deleted tasks carrying that tag; clearing the tag SHALL return to the unfiltered view.

#### Scenario: Filter by tag
- **WHEN** the user selects a tag in the sidebar or mobile tag row
- **THEN** the list shows every non-deleted task with that tag, the tag is visibly active and a clear control removes the filter

#### Scenario: Tag count follows tasks
- **WHEN** a task gains or loses a tag or is deleted
- **THEN** the tag count reflects the non-deleted tasks carrying that tag

### Requirement: Offline search
The interface SHALL provide a search field that filters the current view offline, matching case-insensitively in the task title, description and tag names. The search SHALL combine with the active tag filter and view filter, SHALL show a clear control when non-empty and SHALL focus from the keyboard shortcut / or Ctrl+K or Cmd+K when focus is not in an editable field.

#### Scenario: Search runs offline
- **WHEN** the device is offline and the user types a phrase from a task title, description or tag name
- **THEN** matching tasks from the local store are shown without a network request

#### Scenario: Search and tag combine
- **WHEN** a tag filter is active and the user enters a search phrase
- **THEN** only tasks that match both the tag and the phrase are shown

### Requirement: Search state is clear
The interface SHALL clear the search input with a visible control and SHALL show when no tasks match, while keeping capture available.

#### Scenario: Clear search
- **WHEN** the search field contains text and the user activates the clear control
- **THEN** the search is cleared and the current view and tag filter apply again
