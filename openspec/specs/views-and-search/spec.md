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

### Requirement: Offline global search
The interface SHALL provide a search field that searches offline across all non-deleted tasks in the workspace regardless of the active view or tag filter, matching case-insensitively in the task title, description and tag names. While a query is active, done tasks SHALL be hidden unless the Pokaż zrobione option is checked. The search SHALL show a clear control when non-empty, SHALL say it searches all tasks, and SHALL focus from the keyboard shortcut / or Ctrl+K or Cmd+K when focus is not in an editable field.

#### Scenario: Search runs offline across views
- **WHEN** the device is offline, the user is in the Terminy view and types a phrase from a task that is not in Terminy
- **THEN** the matching task is shown from the local store and the heading indicates search

#### Scenario: Done tasks are hidden by default
- **WHEN** a search phrase matches an open task and a done task
- **THEN** only the open task is shown until the user checks Pokaż zrobione

#### Scenario: Show done tasks in search
- **WHEN** the user checks Pokaż zrobione while a search phrase is active
- **THEN** matching done tasks appear alongside open matches with their struck-through styling

#### Scenario: Tags do not narrow search
- **WHEN** a tag filter was active and the user enters a search phrase
- **THEN** the tag filter is cleared and the search finds matches across the workspace

### Requirement: Search state is clear
The interface SHALL clear the search input with a visible control and SHALL show when no tasks match, while keeping capture available.

#### Scenario: Clear search
- **WHEN** the search field contains text and the user activates the clear control
- **THEN** the search is cleared and the current view applies again
