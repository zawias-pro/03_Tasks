# views-and-search Specification

## Purpose
Define the fixed task views, offline navigation, tag filtering and search behaviour.

## Requirements

### Requirement: Fixed views
The app SHALL expose these views: Inbox (non-deleted tasks with inbox true), Today (non-deleted tasks with in_today true), Plan tygodnia (tasks planned in the selected week plus a backlog), Kadencje (non-deleted tasks with recurrence_kind other than none), Timeline (non-deleted tasks with due_at and shown events with starts_at), Wszystkie (all non-deleted tasks), Usunięte (all soft-deleted tasks) and Szukaj (a separate search view). Active views and their counts SHALL apply the Done visibility window, while Usunięte SHALL show every soft-deleted task regardless of status or age. Each task view SHALL show its current count. The Dostępne teraz filter SHALL NOT be shown. A task whose available_from is after the current local date SHALL be hidden from Inbox, Today, Plan tygodnia, Timeline and the calendar, while Kadencje, Wszystkie and Szukaj SHALL show it greyed out without a strikethrough unless its status is done. Counts follow the same visibility rules. Kadencje SHALL show future unavailable tasks while still selectable.

#### Scenario: Recurring tasks appear in Kadencje
- **WHEN** a task recurs with available_from today or earlier, another recurs with available_from in the future, and a third task does not recur
- **THEN** both recurring tasks appear in Kadencje with the future one greyed out, and the non-recurring task does not appear

#### Scenario: Future available task is hidden from working views
- **WHEN** a task has available_from after the current local date
- **THEN** it does not appear in Inbox, Today, Plan tygodnia, Timeline or the calendar

#### Scenario: Future available task is greyed without line-through in browsing views
- **WHEN** a task has available_from after the current local date and is shown in Wszystkie, Kadencje or search
- **THEN** its row is greyed out without a strikethrough, while done tasks keep their strikethrough

### Requirement: Weekly planning view
Plan tygodnia SHALL show a selected Monday-to-Sunday week with previous, next and Ten tydzień navigation, a Backlog column and a Zaplanowane w tygodniu column. Backlog SHALL list open non-deleted tasks without planned_week whose available_from is today or earlier, sorted by Deadline with undated tasks last, then high priority first, then title. The planned column SHALL list tasks whose planned_week equals the selected Monday, keeping the Done visibility window. Assigning a backlog task to the selected week SHALL set planned_week to that Monday, removing a task from the week SHALL clear planned_week, and a task may also be assigned a week from the task editor. Tasks SHALL never be assigned to a specific day or hour. Assignment to a week ending before available_from SHALL be blocked.

#### Scenario: Plan a task into a week and back to backlog
- **WHEN** the user opens Plan tygodnia, assigns a backlog task to the selected week, then removes it from the week
- **THEN** the task moves between Backlog and Zaplanowane w tygodniu and planned_week stores or clears the selected Monday date

#### Scenario: Week navigation changes the planned list
- **WHEN** the user moves to the next week and returns with Ten tydzień
- **THEN** the label and planned tasks follow the selected Monday and the original week restores its tasks

#### Scenario: Backlog hides future Od and sorts by deadline and priority
- **WHEN** tasks with different deadlines, priorities and future available_from are considered for the backlog
- **THEN** future tasks are absent and the rest sort by Deadline, high priority, then title

#### Scenario: Week before Od is blocked
- **WHEN** the selected week ends before a task's available_from local date
- **THEN** assigning that task to the week is refused and the task keeps its previous planned_week

#### Scenario: Planner has no day columns
- **WHEN** the user opens Plan tygodnia
- **THEN** the view contains only Backlog and Zaplanowane w tygodniu, with no per-day columns or hour pickers

#### Scenario: Planner is wide on desktop and stacks when narrow
- **WHEN** Plan tygodnia is open on a wide desktop viewport
- **THEN** its content expands beyond the list width so Backlog and Zaplanowane w tygodniu have room, while on narrower viewports the two sections stack in one column until the 2xl breakpoint and stack below it

#### Scenario: Deleted tasks are isolated
- **WHEN** a task has deleted_at set
- **THEN** it appears in Usunięte and not in Inbox, Today, Kadencje, Timeline, Wszystkie or Szukaj

### Requirement: Kind filter
Active views, Kadencje, tag counts, Timeline and search SHALL show tasks only by default and hide events. The Pokaż wydarzenia option SHALL reveal events alongside tasks in Wszystkie, tag-filtered lists, Kadencje, Timeline and search. Events SHALL remain visibly marked with the label Wydarzenie when shown, with Początek and Koniec dates in rows while tasks keep Od and Deadline, and Usunięte SHALL continue to show deleted events. The editor SHALL expose a Typ select with Zadanie and Wydarzenie for every task.

#### Scenario: Search hides events by default
- **WHEN** an event and a task match the search phrase
- **THEN** only the task appears until the user checks Pokaż wydarzenia

#### Scenario: Show events reveals them
- **WHEN** the user checks Pokaż wydarzenia
- **THEN** events appear in the list with the Wydarzenie label and their normal metadata

#### Scenario: Event is edited like a task
- **WHEN** the user changes an item to Wydarzenie in the editor
- **THEN** it leaves the default task lists, shows Początek and Koniec instead of Od, Deadline and Today, and remains available with starts_at, ends_at, tags, relations and comments when Pokaż wydarzenia is checked

### Requirement: Timeline by local due date
In its default Lista mode, Timeline SHALL show non-deleted tasks with due_at and, when Pokaż wydarzenia is checked, non-deleted events with starts_at in chronological sections by local date: Po terminie for dates before the current local date, Dziś for today, Jutro for tomorrow, and one section per later local date ordered ascending. Po terminie SHALL appear first. Tasks inside each section SHALL use the selected task sort, defaulting to created descending. Timeline SHALL use the Done visibility window so recently closed tasks stay visible struck through for 24 hours and then disappear.

#### Scenario: Overdue, today and upcoming tasks are separated
- **WHEN** the workspace has tasks due before today, today, tomorrow and later dates
- **THEN** Timeline shows sections Po terminie, Dziś, Jutro and dated sections in that order with each task in its section

#### Scenario: Overdue task appears first
- **WHEN** a task is due before the current local date
- **THEN** it appears in the Po terminie section above Dziś and upcoming dates

#### Scenario: Recently completed task stays in Timeline for a day
- **WHEN** a task due today is marked done
- **THEN** it remains visible struck through in the Dziś section until 24 hours after completed_at and then disappears

### Requirement: Timeline calendar view
Timeline SHALL offer a Lista and Kalendarz toggle, with Lista as the default. In Kalendarz mode the view SHALL render a Monday-first month grid with a Polish month and year label, previous and next month controls, a Dziś control returning to the current month, day numbers with today highlighted, and no sort controls. On wide desktops Kalendarz SHALL expand the content area beyond the list width to use the available width so day cells are wide enough to show meaningful task titles. Each day cell SHALL list the non-deleted tasks due that local date and events covering that local date from starts_at through ends_at inclusive, in chronological order, honouring the Pokaż wydarzenia option and the Done visibility window; events, high-priority tasks and done tasks SHALL be visually distinguishable, and tasks or events with a non-midnight local time SHALL show it. Activating a task in a day cell SHALL open the task editor.

#### Scenario: Calendar places tasks on due dates
- **WHEN** tasks are due today and on another day of the current month and the user switches Timeline to Kalendarz
- **THEN** the text sections disappear, the month grid appears, today is highlighted and each task appears in the cell for its local due date

#### Scenario: Calendar navigates months and returns to today
- **WHEN** the user moves to the previous or next month in Kalendarz
- **THEN** the month label and grid change accordingly, and activating Dziś returns to the current month

#### Scenario: Calendar uses available desktop width
- **WHEN** Timeline is in Kalendarz mode on a wide desktop viewport
- **THEN** the calendar expands beyond the list width into the available content area instead of staying in a narrow centered column

#### Scenario: Calendar opens a task
- **WHEN** the user activates a task in a calendar day cell
- **THEN** the task editor opens for that task and closing it returns to the same calendar month

#### Scenario: Multi-day event spans calendar days
- **WHEN** an event starts today at 18:00 and ends tomorrow at 20:00 with Pokaż wydarzenia checked
- **THEN** its pill with local time appears in both day cells and its list row shows Początek and Koniec

### Requirement: Done visibility window
A task with status done SHALL remain visible in active views and tag lists for 24 hours after completed_at, including Inbox, Today, Plan tygodnia, Kadencje, Timeline, Wszystkie and tag-filtered lists. After 24 hours, or when completed_at is missing or invalid, it SHALL be hidden from those views and from their counts and tag counts. In Wszystkie and tag-filtered lists the Pokaż zrobione option SHALL reveal all done tasks regardless of age. Search SHALL keep hiding all done tasks unless Pokaż zrobione is checked. Deleted tasks SHALL remain in Usunięte regardless of status or age.

#### Scenario: Done task stays visible for one day
- **WHEN** a task is marked done now
- **THEN** it stays in its active lists with struck-through styling and is still counted during the next 24 hours

#### Scenario: Old done task disappears from active lists
- **WHEN** a done task has completed_at older than 24 hours or has no completed_at
- **THEN** it is hidden from Inbox, Today, Plan tygodnia, Kadencje, Timeline, Wszystkie and tag lists unless Pokaż zrobione is checked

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
- **WHEN** the user is offline or has an active search query in Szukaj and changes the sort field or direction
- **THEN** the displayed matching tasks reorder immediately without clearing the search

### Requirement: Tag list and filtering
The interface SHALL show a list of active non-deleted tags with a stable colour marker and a count of non-deleted tasks visible for each tag under the Done visibility window and Pokaż zrobione state, SHALL allow filtering by one tag at a time, and SHALL show a task's active tags as coloured pills in its detail view. Selecting a tag SHALL show every non-deleted task carrying that tag that is visible under the same done rule; clearing the tag SHALL return to the unfiltered view. Soft-deleted tags SHALL NOT appear in tag filters or counts, and search SHALL match active tag names only.

#### Scenario: Filter by tag
- **WHEN** the user selects a tag in the sidebar or mobile tag row
- **THEN** the list shows every non-deleted task with that tag that is visible under the done rule, the tag is visibly active and a clear control removes the filter

#### Scenario: Tag count follows tasks
- **WHEN** a task gains or loses a tag, is deleted, or its done visibility expires
- **THEN** the tag count reflects the tasks currently visible for that tag

### Requirement: Offline global search
The interface SHALL provide search as a separate Szukaj view reachable from the desktop sidebar and the mobile menu instead of an always visible header field. The Szukaj view SHALL contain the search field, which searches offline across all non-deleted tasks in the workspace regardless of the previous view or tag filter, matching case-insensitively in the task title, description and tag names. The search field SHALL span the full available content width in its view on every screen size, including on a phone while the header shows a sync status label, so pending synchronization never narrows the search input. While a query is active, done tasks SHALL be hidden unless the Pokaż zrobione option is checked. The view SHALL show a prompt before a query, a clear control when non-empty, say it searches all tasks, and show a no-match message when nothing matches. The keyboard shortcut / or Ctrl+K or Cmd+K SHALL open Szukaj and focus the field when focus is not in an editable field. The mobile top bar SHALL NOT contain a persistent search button.

#### Scenario: Pending sync does not narrow phone search
- **WHEN** the user opens Szukaj on a phone while the header displays Do synchronizacji with a pending count
- **THEN** the search field fills the available content width instead of being squeezed into the header

#### Scenario: Search runs offline in its own view
- **WHEN** the device is offline, the user opens Szukaj from the navigation and types a phrase from a task that is not in the previous view
- **THEN** the Szukaj view is active, the matching task is shown from the local store and the heading indicates search

#### Scenario: Search is not always visible
- **WHEN** the user is in Inbox, Today or Timeline
- **THEN** no search input or mobile search icon is rendered in the top bar until the user opens Szukaj

#### Scenario: Keyboard shortcut opens search
- **WHEN** focus is not in an editable field and the user presses / or Ctrl+K or Cmd+K
- **THEN** the Szukaj view opens with the search field focused

#### Scenario: Done tasks are hidden by default
- **WHEN** a search phrase matches an open task and a done task
- **THEN** only the open task is shown until the user checks Pokaż zrobione

#### Scenario: Show done tasks in search
- **WHEN** the user checks Pokaż zrobione while a search phrase is active
- **THEN** matching done tasks appear alongside open matches with their struck-through styling

#### Scenario: Tags do not narrow search
- **WHEN** a tag filter was active and the user opens Szukaj and enters a search phrase
- **THEN** the tag filter is cleared and the search finds matches across the workspace

### Requirement: Search state is clear
The interface SHALL clear the search input with a visible control and SHALL show when no tasks match, while keeping capture available from Inbox.

#### Scenario: Clear search
- **WHEN** the search field contains text and the user activates the clear control
- **THEN** the query is cleared and the Szukaj view shows its prompt again

### Requirement: Navigation exits search
Choosing any other view from the bottom navigation, sidebar or mobile menu, or choosing a tag, SHALL clear the active search query and leave the Szukaj view before showing the chosen view or tag. Navigation SHALL never be inert merely because a search query is active.

#### Scenario: Tab switch while searching
- **WHEN** the user has an active search query in Szukaj and taps Today, Timeline, another bottom tab, another sidebar view or a tag
- **THEN** the search is cleared and the chosen view or tag appears immediately

#### Scenario: Mobile search leaves with tab change
- **WHEN** Szukaj is open on a phone and the user taps a bottom navigation tab
- **THEN** the search view exits and the top bar shows the chosen view heading
