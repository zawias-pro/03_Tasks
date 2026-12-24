# interface-shell Specification

## Purpose
Keep the task interface usable on desktop and phones, with tags visible as first-class navigation, a predictable editor and deliberate destructive actions.

## Requirements

### Requirement: Desktop sidebar and mobile navigation
On screens at least 768 px wide the app SHALL show a persistent sidebar containing the product brand, the fixed view navigation with counts, the tag list with counts and the signed-in account area. On smaller screens the sidebar SHALL be hidden; the top bar SHALL show the current view title and compact search and menu controls, and the bottom bar SHALL expose Inbox, Today, Timeline, Tagi and Menu. The Menu sheet SHALL expose Dostępne teraz, Wszystkie, Usunięte, push and sign-out. Tapping Tagi SHALL open a tag sheet with a search field and all tags in the sheet's own scroll area.

#### Scenario: Desktop has sidebar
- **WHEN** the app is open at a desktop width
- **THEN** the sidebar shows the six views and all tags without opening a menu

#### Scenario: Phone keeps views reachable
- **WHEN** the app is open at a phone width
- **THEN** the bottom bar shows Inbox, Today, Timeline, Tagi and Menu, opening Menu reveals Dostępne teraz, Wszystkie, Usunięte and account actions, and opening Tagi reveals the tag list without horizontal chip rows above the task list

#### Scenario: Phone tag sheet is searchable
- **WHEN** the workspace has many tags and the user opens Tagi
- **THEN** the tag sheet shows a search field, all matching tag rows scroll within the sheet, and choosing a tag closes the sheet and filters the list

#### Scenario: Phone search stays out of the way
- **WHEN** the user taps the search icon in the phone top bar
- **THEN** the search field replaces the view title row, and closing it clears and hides the field

#### Scenario: Closing the phone editor keeps the view
- **WHEN** the user closes a task editor with Anuluj on a phone
- **THEN** the current view and bottom-bar selection stay unchanged and the closing tap does not activate another tab

### Requirement: Completed task styling
A task with status done SHALL be rendered as struck through and muted in every task list: its title SHALL use line-through and muted text, and its card background SHALL be visually subdued compared with active tasks. Its status dot and the word Zrobione SHALL remain readable.

#### Scenario: Done task in a list
- **WHEN** a task with status done is shown in Wszystkie, Today, Timeline or search results with Pokaż zrobione checked
- **THEN** its title is struck through and muted and the card does not look like an active task

#### Scenario: Active task stays prominent
- **WHEN** an open or in-progress task is shown next to a done task
- **THEN** the active task keeps normal dark title text without line-through

### Requirement: Calm task list
Task cards SHALL show the title and only the metadata that exists for the task: status only when not open, due date when set, priority only when high, and up to three tags with an overflow count. Task cards SHALL NOT preview the description. The capture row SHALL be a single compact line with one primary Dodaj action, and the main content SHALL NOT repeat a product eyebrow above the view heading. On phones task cards and lists SHALL use compact spacing: about 14 px title, 11 px metadata, reduced vertical padding and tighter gaps, while each card keeps at least a 44 px touch height; desktop keeps the roomier sizing.

Metadata SHALL use distinct visual grammar so status, due date, priority and tags are not interchangeable pills: status SHALL be a coloured dot followed by its word with no pill; due date SHALL be a calendar icon followed by text with no background and SHALL say Dziś or Po terminie when applicable; high priority SHALL be a flag icon followed by Ważne; event kind SHALL be a star icon followed by Wydarzenie; tags SHALL be #name in a thin outline with a small coloured dot and dark text.

#### Scenario: Open task with no metadata
- **WHEN** a task is open with no due date and no tags
- **THEN** its card shows only the title, without a status word or description preview

#### Scenario: Task metadata is distinguishable
- **WHEN** a task is in progress, due today, high priority and has tags
- **THEN** status renders as a coloured dot and word, due date as a calendar icon with Dziś, priority as a flag with Ważne, and each tag as #name with a coloured dot inside a thin outline

#### Scenario: Task with many tags
- **WHEN** a task has five tags
- **THEN** its card shows three #name tags and a +2 indicator

#### Scenario: Phone cards are compact
- **WHEN** an Inbox task with no metadata is shown at a phone width
- **THEN** its card is at least 44 px and at most 52 px high, its title uses 14 px type and the list uses tighter spacing while desktop keeps larger cards

### Requirement: Operation confirmations
Every successful write operation SHALL show a short confirmation toast: Dodano zadanie after capture, Zapisano zmiany after saving a task, Usunięto zadanie with a Cofnij action after soft delete, Przywrócono zadanie after restore, plus confirmations for adding a tag, relation, comment or follow-up. A failed push action SHALL show an error toast. Toasts SHALL be announced in a live region and SHALL dismiss automatically.

#### Scenario: Capture confirmation
- **WHEN** the user captures a task
- **THEN** a live-region toast shows Dodano zadanie and disappears automatically

#### Scenario: Delete confirmation with undo
- **WHEN** the user confirms Usuń on a task
- **THEN** a toast shows Usunięto zadanie with Cofnij and activating Cofnij restores the task and shows Przywrócono zadanie

#### Scenario: Save confirmation
- **WHEN** the user saves an edited task
- **THEN** the editor closes and a toast shows Zapisano zmiany

### Requirement: Phone quick capture
On phones the inline capture row SHALL be hidden and a floating Dodaj zadanie action SHALL open a bottom capture sheet. Saving a non-empty title SHALL always create the task in Inbox, close the sheet, clear any search and tag filter, switch to Inbox, highlight the new task briefly and place it first under the default created-descending sort. Desktop SHALL keep the inline capture row; a successful capture there SHALL also switch to Inbox and highlight the new task.

#### Scenario: Floating plus captures into Inbox
- **WHEN** the user taps the floating Dodaj zadanie action on a phone and submits a title
- **THEN** the capture sheet closes, the app shows Inbox with the new task at the top highlighted, and the task is in Inbox

#### Scenario: Capture is refused when empty
- **WHEN** the capture sheet is open with an empty or whitespace title
- **THEN** the Dodaj button is disabled and no task is created

### Requirement: Visual system
The interface SHALL use the warm paper background, dark forest sidebar, terracotta accent, distinct status colours for open, in progress and done, and a fixed muted palette with stable assignment per tag name. Keyboard focus SHALL remain visible, and user-visible text SHALL NOT contain the middle dot character (U+00B7).

#### Scenario: Same tag keeps its colour
- **WHEN** the same tag is rendered in the sidebar, on a task card and in the editor
- **THEN** it uses the same marker and chip colour

#### Scenario: Copy excludes the banned character
- **WHEN** the interface renders labels, metadata, comments or history
- **THEN** no user-visible string contains U+00B7

### Requirement: Task editor panel
Opening a task SHALL open the same editor panel for Inbox and non-Inbox tasks, occupying the right side on desktop and the full sheet on phones. The panel SHALL keep its header with a close button and its footer with save and delete actions visible while the middle content scrolls. The editor SHALL group fields into tabs Zadanie, Harmonogram, Relacje and Aktywność. The Zadanie tab SHALL show title, tags and due date before description, status, priority and Inbox/Today flags. Termin SHALL be a date-only input without time, while reminder remains a datetime input. The tag picker SHALL expand on demand with a search field and tag rows at least 44 px high, and selected tags SHALL appear as removable chips. Date and time inputs SHALL stay inside the panel width on narrow screens, and every non-empty date or reminder field SHALL offer a visible clear control.

#### Scenario: Close button stays visible while scrolling
- **WHEN** the user opens a long task and scrolls the editor content
- **THEN** the header with the close button and the footer with Zapisz and Usuń remain visible

#### Scenario: First tab focuses on organization
- **WHEN** the user opens a task from Inbox or from another list
- **THEN** the same editor opens with title, tags and due date above description, status, priority and Inbox/Today flags

#### Scenario: Tag picker is spacious
- **WHEN** the user opens Wybierz tagi
- **THEN** a search field and tag rows at least 44 px high appear, selecting a tag adds a removable chip, and the search filters tags by name

#### Scenario: Sections are separated
- **WHEN** the user opens the Harmonogram tab
- **THEN** only dostępność, reminder, repeat and cadence fields are shown, while title, tags, due date, description, status, priority, Inbox/Today, relations and activity stay on their own tabs

#### Scenario: Date controls fit the phone sheet
- **WHEN** the user opens a task with a due date on a narrow phone
- **THEN** the date and time inputs stay inside the editor width without horizontal overflow

#### Scenario: Clear a due date
- **WHEN** a task has a due date and the user chooses Wyczyść termin and saves
- **THEN** due_at is empty and the task leaves Timeline

### Requirement: Reciprocal relation builder
In the Relacje tab the relation builder SHALL show the current task under Ten task, a Relacja select with the five choices relates to, blocked by, blocks, follows and is followed by, and a Zadanie docelowe search field filtering other non-deleted tasks by title or description instead of a full task select. Search results SHALL show each task title with a status or due-date hint, selecting a result SHALL show it as Wybrany task docelowy, and adding SHALL create the reciprocal relation and clear the picker. Each existing relation SHALL use reciprocal wording from the current task's side, be activatable to open its linked task in the same editor, and keep deletion as a separate control.

#### Scenario: Five relation choices are visible
- **WHEN** the user opens the Relacje tab
- **THEN** the builder shows Ten task, the five relation choices and the target search field

#### Scenario: Search and add a reciprocal relation
- **WHEN** the user chooses blokuje, searches for a task, selects it and activates Dodaj relację
- **THEN** the current task shows Blokuje: target and the target task shows Jest blokowane przez: current without any full task select

#### Scenario: Follow relation is reciprocal
- **WHEN** the user chooses poprzedza and links another task
- **THEN** the current task shows Poprzedza: target and the target task shows Następuje po: current

#### Scenario: Open a linked task
- **WHEN** the user activates an existing relation row
- **THEN** the editor switches to the linked task, showing its title, and the reciprocal relation is visible under Relacje

### Requirement: Unsaved edit confirmation
The task editor SHALL compare the current form values with the saved task and mark unsaved changes. Attempting to close the editor with the close button or Anuluj, or to switch to a linked task, while changes are unsaved SHALL ask for confirmation. Cancelling the confirmation SHALL keep the editor open with the edits intact; confirming SHALL close or switch and discard them. Saving or deleting SHALL proceed without the discard prompt, and unloading the page with unsaved changes SHALL trigger the browser warning.

#### Scenario: Close button asks before discarding
- **WHEN** the user edits a task title and clicks the editor close button or Anuluj
- **THEN** a confirmation about unsaved changes appears, cancelling keeps the editor and edited title, and confirming closes the editor

#### Scenario: Linked task switch asks before discarding
- **WHEN** the user has unsaved edits and activates a linked relation row
- **THEN** a confirmation appears and cancelling keeps the current task editor open with the edits

#### Scenario: Save does not ask
- **WHEN** the user edits a task and clicks Zapisz
- **THEN** the changes are saved and the editor closes without an unsaved-changes confirmation

### Requirement: Deliberate deletion wording
The destructive action in the editor SHALL be labelled Usuń and SHALL ask for confirmation before setting deleted_at. A deleted task SHALL show Przywróć and Anuluj, and the interface SHALL NOT label soft delete as Ukryj.

#### Scenario: Delete action
- **WHEN** the user chooses Usuń and confirms
- **THEN** the task is soft-deleted, the editor closes and the task is available in Usunięte

#### Scenario: Cancel delete
- **WHEN** the user chooses Usuń and cancels the confirmation
- **THEN** the task remains unchanged and the editor stays open
