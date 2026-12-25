# views-and-search Specification

## Purpose
Define the fixed task views, offline navigation, tag filtering and search behaviour.

## Requirements

### Requirement: Fixed views
The app SHALL expose these views: Inbox (non-deleted tasks with inbox true), Today (non-deleted tasks with in_today true), Dostępne teraz (non-deleted tasks whose available_from is on or before the current local date), Timeline (non-deleted tasks with due_at), Wszystkie (all non-deleted tasks) and Usunięte (all soft-deleted tasks). Active views and their counts SHALL apply the Done visibility window, while Usunięte SHALL show every soft-deleted task regardless of status or age. Each view SHALL show its current count.

#### Scenario: Available tasks appear in Dostępne teraz
- **WHEN** a task has available_from equal to or earlier than the current local date and another task has available_from in the future
- **THEN** only the first task appears in Dostępne teraz

#### Scenario: Deleted tasks are isolated
- **WHEN** a task has deleted_at set
- **THEN** it appears in Usunięte and not in Inbox, Today, Dostępne teraz, Timeline or Wszystkie

### Requirement: Kind filter
Active views, tag counts, Timeline and search SHALL show tasks only by default and hide events. The Pokaż wydarzenia option SHALL reveal events alongside tasks in Wszystkie, tag-filtered lists, Timeline and search. Events SHALL remain visibly marked with the label Wydarzenie when shown, and Usunięte SHALL continue to show deleted events. The editor SHALL expose a Typ select with Zadanie and Wydarzenie for every task.

#### Scenario: Search hides events by default
- **WHEN** an event and a task match the search phrase
- **THEN** only the task appears until the user checks Pokaż wydarzenia

#### Scenario: Show events reveals them
- **WHEN** the user checks Pokaż wydarzenia
- **THEN** events appear in the list with the Wydarzenie label and their normal metadata

#### Scenario: Event is edited like a task
- **WHEN** the user changes an item to Wydarzenie in the editor
- **THEN** it leaves the default task lists and remains available with due dates, tags, relations and comments when Pokaż wydarzenia is checked

### Requirement: Timeline by local due date
Timeline SHALL show non-deleted tasks with due_at in chronological sections by local date: Po terminie for dates before the current local date, Dziś for today, Jutro for tomorrow, and one section per later local date ordered ascending. Po terminie SHALL appear first. Tasks inside each section SHALL use the selected task sort, defaulting to created descending. Timeline SHALL use the Done visibility window so recently closed tasks stay visible struck through for 24 hours and then disappear.

#### Scenario: Overdue, today and upcoming tasks are separated
- **WHEN** the workspace has tasks due before today, today, tomorrow and later dates
- **THEN** Timeline shows sections Po terminie, Dziś, Jutro and dated sections in that order with each task in its section

#### Scenario: Overdue task appears first
- **WHEN** a task is due before the current local date
- **THEN** it appears in the Po terminie section above Dziś and upcoming dates

#### Scenario: Recently completed task stays in Timeline for a day
- **WHEN** a task due today is marked done
- **THEN** it remains visible struck through in the Dziś section until 24 hours after completed_at and then disappears

### Requirement: Done visibility window
A task with status done SHALL remain visible in active views and tag lists for 24 hours after completed_at, including Inbox, Today, Dostępne teraz, Timeline, Wszystkie and tag-filtered lists. After 24 hours, or when completed_at is missing or invalid, it SHALL be hidden from those views and from their counts and tag counts. In Wszystkie and tag-filtered lists the Pokaż zrobione option SHALL reveal all done tasks regardless of age. Search SHALL keep hiding all done tasks unless Pokaż zrobione is checked. Deleted tasks SHALL remain in Usunięte regardless of status or age.

#### Scenario: Done task stays visible for one day
- **WHEN** a task is marked done now
- **THEN** it stays in its active lists with struck-through styling and is still counted during the next 24 hours

#### Scenario: Old done task disappears from active lists
- **WHEN** a done task has completed_at older than 24 hours or has no completed_at
- **THEN** it is hidden from Inbox, Today, Dostępne teraz, Timeline, Wszystkie and tag lists unless Pokaż zrobione is checked

#### Scenario: Show done reveals old done tasks
- **WHEN** the user checks Pokaż zrobione in Wszystkie or a tag-filtered list
- **THEN** all done tasks matching the current filter appear struck through and the tag counts match

#### Scenario: Reopened task returns to active lists
- **WHEN** completed_at is cleared because the task is reopened
- **THEN** the task appears again as an active task without waiting for the 24-hour window

### Requirement: Task sorting
Every task list, tag-filtered list, search result list and Timeline section SHALL offer sorting by Alfabetycznie (task title), Data utworzenia (created) and Data ostatniej zmiany (updated), each in Rosnąco or Malejąco direction, defaulting to Data utworzenia Malejąco. Changing the field or direction SHALL reorder the currently visible tasks offline. Timeline SHALL keep its date sections in chronological order while applying the selected sort inside each section.

#### Scenario: Sort alphabetically both ways
- **WHEN** the user chooses Alfabetycznie and toggles the direction
- **THEN** visible tasks are ordered A to Z ascending and Z to A descending

#### Scenario: Sort by creation and update
- **WHEN** the user chooses Data utworzenia or Data ostatniej zmiany and toggles the direction
- **THEN** tasks reorder by that timestamp in both directions using the local store

#### Scenario: Sorting works with search and offline
- **WHEN** the user is offline or has an active search query and changes the sort field or direction
- **THEN** the displayed matching tasks reorder immediately without clearing the search

### Requirement: Tag list and filtering
The interface SHALL show a tag list with a stable colour marker and a count of non-deleted tasks visible for each tag under the Done visibility window and Pokaż zrobione state, SHALL allow filtering by one tag at a time, and SHALL show a task's tags as coloured pills in its detail view. Selecting a tag SHALL show every non-deleted task carrying that tag that is visible under the same done rule; clearing the tag SHALL return to the unfiltered view.

#### Scenario: Filter by tag
- **WHEN** the user selects a tag in the sidebar or mobile tag row
- **THEN** the list shows every non-deleted task with that tag that is visible under the done rule, the tag is visibly active and a clear control removes the filter

#### Scenario: Tag count follows tasks
- **WHEN** a task gains or loses a tag, is deleted, or its done visibility expires
- **THEN** the tag count reflects the tasks currently visible for that tag

### Requirement: Offline global search
The interface SHALL provide a search field that searches offline across all non-deleted tasks in the workspace regardless of the active view or tag filter, matching case-insensitively in the task title, description and tag names. While a query is active, done tasks SHALL be hidden unless the Pokaż zrobione option is checked. The search SHALL show a clear control when non-empty, SHALL say it searches all tasks, and SHALL focus from the keyboard shortcut / or Ctrl+K or Cmd+K when focus is not in an editable field.

#### Scenario: Search runs offline across views
- **WHEN** the device is offline, the user is in the Timeline view and types a phrase from a task that is not in Timeline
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

### Requirement: Navigation exits search
Choosing any view from the bottom navigation, sidebar or mobile menu, or choosing a tag, SHALL clear the active search query and close the mobile search field before showing the chosen view or tag. Navigation SHALL never be inert merely because a search query is active.

#### Scenario: Tab switch while searching
- **WHEN** the user has an active search query and taps Today, Timeline, another bottom tab or a tag
- **THEN** the search is cleared and the chosen view or tag appears immediately

#### Scenario: Search field closes on tab change
- **WHEN** the mobile search field is open and the user taps a bottom navigation tab
- **THEN** the search field closes and the top bar shows the chosen view heading
