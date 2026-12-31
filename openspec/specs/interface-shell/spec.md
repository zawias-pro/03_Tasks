# interface-shell Specification

## Purpose
Keep the task interface usable on desktop and phones, with tags visible as first-class navigation, a predictable editor and deliberate destructive actions.

## Requirements

### Requirement: Desktop sidebar and mobile navigation
On screens at least 768 px wide the app SHALL show a persistent sidebar containing the product brand with the visible app version, the primary view navigation with counts for Inbox, Today, Kadencje, Timeline, Wszystkie and Szukaj, a collapsible Tygodnie section listing the selectable weeks and Brak, a collapsible Tagi section with counts of active non-deleted tags and archived tags with restore, compact secondary controls for Usunięte and Ustawienia below, and the signed-in account area. The sidebar SHALL scroll vertically as a whole when its content exceeds the viewport height, such as on a short landscape phone or tablet at least 768 px wide, so weeks, tags, Usunięte, Ustawienia and account controls remain reachable. On smaller screens the sidebar SHALL be hidden; the top bar SHALL show the current view title and a compact menu control without a persistent search button, and the bottom bar SHALL expose Inbox, Today, Timeline, Tagi and Menu. The Menu sheet SHALL expose Kadencje, Wszystkie, Szukaj, Usunięte, Ustawienia, push, sign-out and the visible app version, and SHALL NOT expose Plan tygodnia or a Tagi management view. Tapping Tagi SHALL open a tag sheet with a search field and all active non-deleted tags in the sheet's own scroll area for filtering only, without a Zarządzaj tagami control and without tag management or drag and drop.

#### Scenario: Desktop has sidebar
- **WHEN** the app is open at a desktop width
- **THEN** the sidebar shows the primary views with counts, collapsible Tygodnie and Tagi sections, and the compact Usunięte and Ustawienia controls lower in the sidebar without opening a menu

#### Scenario: Phone keeps views reachable
- **WHEN** the app is open at a phone width
- **THEN** the bottom bar shows Inbox, Today, Timeline, Tagi and Menu, opening Menu reveals Kadencje, Wszystkie, Szukaj, Usunięte, Ustawienia and account actions with no Plan tygodnia, and opening Tagi reveals the tag list without horizontal chip rows above the task list

#### Scenario: Phone tag sheet is searchable
- **WHEN** the workspace has many tags and the user opens Tagi
- **THEN** the tag sheet shows a search field, all matching tag rows scroll within the sheet, choosing a tag closes the sheet and filters the list, and no tag management controls are shown

#### Scenario: Phone search lives in the menu
- **WHEN** the user opens Menu and chooses Szukaj
- **THEN** the Szukaj view opens with the search field focused, and the top bar has no persistent search icon

#### Scenario: Closing the phone editor keeps the view
- **WHEN** the user closes a task editor with the close control on a phone
- **THEN** the current view and bottom-bar selection stay unchanged and the closing tap does not activate another tab

#### Scenario: Wide short viewport scrolls the sidebar
- **WHEN** the app is open at 844 by 390 px or another short viewport at least 768 px wide
- **THEN** the sidebar is scrollable from top to bottom and Usunięte, Ustawienia and account controls can be reached

#### Scenario: Version is visible in sidebar and phone menu
- **WHEN** the app is open
- **THEN** the sidebar shows the app name 03_Tasks with the bare version number directly below it, without a subtitle or Wersja prefix, and the phone Menu sheet also shows the running package version number

### Requirement: Visible application version
The running application SHALL display its version from package.json directly below the app name in the desktop sidebar as the bare version number, and in the mobile menu, so the user can verify which deployed build is active. The sidebar brand block SHALL NOT show the Zadania offline-first subtitle or the Wersja word.

#### Scenario: Deployed version matches the release tag
- **WHEN** the app bundle is built for a release
- **THEN** the displayed version matches the package.json version used for that release

### Requirement: Toast placement
On phones toasts SHALL sit above the floating Dodaj zadanie action and bottom navigation so they never cover the add button. On desktop toasts SHALL remain anchored to the bottom right.

#### Scenario: Phone toast does not cover the add button
- **WHEN** a toast appears on a phone while the floating Dodaj zadanie action is visible in Inbox
- **THEN** the toast is positioned fully above that action and the action remains unobstructed

### Requirement: Completed task styling
A task with status done SHALL be rendered as struck through and muted in every task list: its title SHALL use line-through and muted text, and its row background SHALL be visually subdued compared with active tasks.

#### Scenario: Done task in a list
- **WHEN** a task with status done is shown in Wszystkie, Today, Timeline or search results with Pokaż zrobione checked
- **THEN** its title is struck through and muted and the row does not look like an active task

#### Scenario: Active task stays prominent
- **WHEN** an open or in-progress task is shown next to a done task
- **THEN** the active task keeps normal dark title text without line-through

### Requirement: Calm task list
Task lists SHALL be grouped rows inside one rounded container with thin dividers instead of separate large cards. Each row SHALL contain a non-interactive marker on the left, a compact content block with a single-line truncated title, an optional Today indicator next to the title, an optional wrapping line under the title containing only active tag pills, and optional right-aligned schedule badges in a vertical column on the right side of the row. For tasks the schedule badges SHALL show `Od` followed by the short local date from available_from and `Deadline` followed by the short local date from due_at only when non-empty, where today's deadline reads `Dziś` and overdue deadlines are emphasised; for events they SHALL show `Początek` and `Koniec` with the short local date and optional local HH:MM time; badges SHALL NOT appear on the tag line. The `Today` indicator SHALL be a distinct accent dot with an uppercase label sitting next to the title rather than a tag-style pill, with the optional today_time shown beside it in HH:MM, and SHALL NOT appear on the tag line. High priority SHALL be represented by a distinct accent row background tint and marker colour instead of any chip or badge, so the tag line contains only tags; soft-deleted tags stay hidden on the list and appear only archived in the detail view. The marker SHALL show the task kind with a distinct icon (a calendar for events and a document icon for tasks, without a check mark) and the priority with colour. Rows SHALL NOT contain a completion circle or any control that changes status or completion directly from the list; status changes belong to the task detail editor. Rows SHALL NOT show description previews or Inbox labels; description and attributes belong to the task detail view. On phones a row with no metadata SHALL keep a 44 to 52 px touch height and about 14 px title type; rows with tags or schedule badges may grow to fit.

#### Scenario: Open task with no metadata
- **WHEN** an open task with no due date, no available_from, no tags, normal priority and in_today false is shown in a list
- **THEN** its row shows the task/priority marker and the title only, without tag or date lines or a description preview

#### Scenario: Task metadata is split by area
- **WHEN** a task is due today, in Today, has high priority and is tagged
- **THEN** its row shows the plain accent `Today` indicator next to the title, the tag pill alone on the tag line, and the `Deadline Dziś` badge in the right-side dates column, with high priority shown by the row background tint and no priority chip

#### Scenario: Both schedule fields are shown on the right
- **WHEN** a task has both available_from and due_at set
- **THEN** its row shows separate `Od` and `Deadline` badges stacked in the right-side column, while a task with only one of them set shows only that badge and neither appears on the tag line

#### Scenario: Event interval and Today time on rows
- **WHEN** an event has starts_at and ends_at and a task in Today has today_time 18:00
- **THEN** the event row shows `Początek` and `Koniec` with local times while the task row shows Today with 18:00 next to the title

#### Scenario: Today is not part of the tag line
- **WHEN** a task is in Today and has tags
- **THEN** the Today indicator sits next to the title while the line under the title contains only the tag pills

#### Scenario: High priority is a row highlight
- **WHEN** a task has high priority
- **THEN** its row background differs from a normal-priority row and no priority chip or badge appears in the tag line

#### Scenario: Soft-deleted tag is hidden on the list
- **WHEN** a task references a soft-deleted tag
- **THEN** the list row shows no pill for that tag while the task detail still shows `#name (usunięty)`

#### Scenario: List marker shows kind and priority
- **WHEN** a task is an event with high priority
- **THEN** its row marker shows the event icon in the high-priority colour and has no completion circle

#### Scenario: List marker does not complete the task
- **WHEN** the user taps a task row or its marker in a list
- **THEN** the task editor opens and the task stays open with no completion event and no cadence task

#### Scenario: Task with many tags shows pills
- **WHEN** a task has five tags
- **THEN** its list row shows all five tags as pills in the wrapping metadata line, and the detail view shows the same tags

#### Scenario: Phone rows are compact
- **WHEN** an Inbox task with no metadata is shown at a phone width
- **THEN** its row is at least 44 px and at most 52 px high, its title uses 14 px type and the list uses tighter spacing while desktop keeps larger type

### Requirement: Operation confirmations
Every successful write operation SHALL show a short confirmation toast: Dodano zadanie after capture, Usunięto zadanie with a Cofnij action after soft delete, Przywrócono zadanie after restore, Zarchiwizowano tag with a Cofnij action after archiving, Przywrócono tag after restore, Zmieniono nazwę tagu after rename and Zmieniono kolor tagu after colour change, plus confirmations for adding a tag, relation, comment or follow-up. Task edits SHALL save automatically without a confirmation toast and show a Zapisano or Zapisuję indicator in the editor header. A failed push action SHALL show an error toast. Toasts SHALL be announced in a live region and SHALL dismiss automatically.

#### Scenario: Capture confirmation
- **WHEN** the user captures a task
- **THEN** a live-region toast shows Dodano zadanie and disappears automatically

#### Scenario: Delete confirmation with undo
- **WHEN** the user confirms Usuń on a task
- **THEN** a toast shows Usunięto zadanie with Cofnij and activating Cofnij restores the task and shows Przywrócono zadanie

#### Scenario: Auto-save has no toast
- **WHEN** the user edits a task attribute and closes the editor
- **THEN** the change is stored without a Zapisano zmiany toast and the editor header shows the save state

### Requirement: Mobile sheet viewport
On phones, bottom sheets that contain text inputs, including task capture and the tag sheet, SHALL be positioned and sized against the visual viewport so the sheet and its backdrop cover the area up to the on-screen keyboard. The task list or page behind SHALL NOT show through between the sheet input and the keyboard.

#### Scenario: Capture sheet stays attached to the keyboard
- **WHEN** the capture sheet is open on a phone and the on-screen keyboard appears or resizes the visual viewport
- **THEN** the sheet bottom and backdrop follow the visual viewport edge at the keyboard without a gap exposing the task list

### Requirement: Phone quick capture
The inline capture form SHALL be shown only in the Inbox view and SHALL be hidden in other views, because capture always creates a task in Inbox. On phones the inline capture row SHALL be hidden and a floating Dodaj zadanie action SHALL be shown only in the Inbox view to open a bottom capture sheet. Saving a non-empty title SHALL always create the task in Inbox, close the sheet, clear any search and tag filter, switch to Inbox, highlight the new task briefly and place it first under the default created-descending sort. Desktop SHALL show the inline capture row only in the Inbox view; a successful capture there SHALL also switch to Inbox and highlight the new task.

#### Scenario: Floating plus captures into Inbox
- **WHEN** the user taps the floating Dodaj zadanie action on a phone in Inbox and submits a title
- **THEN** the capture sheet closes, the app shows Inbox with the new task at the top highlighted, and the task is in Inbox

#### Scenario: Capture is refused when empty
- **WHEN** the capture sheet is open with an empty or whitespace title
- **THEN** the Dodaj button is disabled and no task is created

#### Scenario: Capture is shown only in Inbox
- **WHEN** the user opens Today, Timeline, Kadencje, Szukaj or another non-Inbox view
- **THEN** neither the desktop capture form nor the phone floating add action is shown there

### Requirement: Visual system
The interface SHALL use the warm paper background, dark forest sidebar, terracotta accent, distinct status colours for open, in progress and done, and a fixed muted palette with stable assignment per tag name. Keyboard focus SHALL remain visible, and user-visible text SHALL NOT contain the middle dot character (U+00B7).

#### Scenario: Same tag keeps its colour
- **WHEN** the same tag is rendered in the sidebar, on a task card and in the editor
- **THEN** it uses the same marker and chip colour

#### Scenario: Copy excludes the banned character
- **WHEN** the interface renders labels, metadata, comments or history
- **THEN** no user-visible string contains U+00B7

### Requirement: Background scroll lock
While the task editor panel or a phone sheet is open, the page behind SHALL NOT scroll; only the open panel or sheet content SHALL scroll, and closing it SHALL restore the previous page scroll position. On desktop widths the lock SHALL use overflow hidden without changing body position, so a sticky sidebar stays fixed at the top of the viewport at full height while a task near the bottom of a long list is edited.

#### Scenario: Editor blocks background scroll
- **WHEN** the task editor is open over a scrolled task list
- **THEN** the list behind does not scroll and the editor content scrolls independently

#### Scenario: Sidebar stays in place on a scrolled list
- **WHEN** the user scrolls a long task list down and opens a task near the bottom on desktop
- **THEN** the sidebar stays at the top of the viewport at full height, the editor opens over the scrolled list, and closing restores the previous scroll position

#### Scenario: Closing restores the page
- **WHEN** the task editor or a phone sheet closes
- **THEN** background scrolling and the previous scroll position are restored

### Requirement: Task editor panel
Opening a task SHALL open the same detail panel for Inbox and non-Inbox tasks, occupying the right side on desktop and the full sheet on phones. The panel SHALL show everything important in one scrollable view without tabs: tag pills and an add-tag control, the title, the description, status and resolution, priority, kind, Today and W Inboxie controls, a Terminy i przypomnienia section with Tydzień, Od, Deadline, Przypomnienie and Powtarzaj co (min) rows for tasks or Początek, Koniec, Przypomnienie and Powtarzaj co (min) rows for events, a Kadencja section, relations, follow-up, comments and history. No form SHALL be visible when the panel first opens: attribute edit controls, short text inputs, the relation builder, the follow-up form and the comment form SHALL appear only after the user activates their read row or an explicit add button, and the tag selector opens only after activating the add-tag control. Activating an attribute row SHALL replace its right-side value with the edit control in place instead of adding a separate edit field below the row; only recurrence parameter controls may appear beneath the Powtarzanie row for the selected cadence kind. The Escape key SHALL close the task editor panel, flushing any pending text save first and keeping the relation-draft confirmation; when the date picker popover is open, Escape SHALL close only the popover first. The header SHALL keep the close button and a Zapisano saving indicator visible, and the footer SHALL keep Usuń visible while the content scrolls; the footer SHALL NOT contain a Gotowe button. Every edit SHALL auto-save, including title and description after a short debounce and discrete controls immediately, and closing SHALL flush any pending save without asking about unsaved changes. Tydzień SHALL be a week select with Monday dates and no day choice, tasks with Today checked SHALL show an optional Godzina w Today time row, and checking Dodaj do Today SHALL set planned_week to the current week automatically when the task has no planned_week and that week does not end before available_from, while preserving an existing planned_week. Od, Deadline, Początek, Koniec and Przypomnienie SHALL use a custom calendar popover with Polish locale instead of the browser native date picker: Od and Deadline select a date only, Początek and Koniec select a date with optional hour and minute selects where no time means an all-day event, while Przypomnienie combines a calendar day with hour and minute selects. Events SHALL hide Od, Deadline, Tydzień and Today, and show Początek and optional Koniec after Początek is set. Setting a reminder SHALL default Powtarzaj co (min) to 30, and clearing the reminder SHALL clear both its repeat and stored send state. Date controls and the calendar popover SHALL stay inside the panel width on narrow screens, every non-empty date or reminder control SHALL offer a visible clear action, invalid weeks before Od SHALL be blocked with a message, and an event end before its start or before start is set SHALL be refused.

The Inbox control SHALL be a W Inboxie checkbox checked when the task's inbox flag is true, so checking it keeps the task in Inbox and unchecking moves it out. The tag selector SHALL open as a full-panel sheet styled like TickTick: a close X on the left, the title Tagi in the centre, a circular accent confirm button on the right, a search field with a magnifying glass, compact divided rows around 40 px high sorted by the count of non-deleted non-done tasks assigned to the tag descending with ties by name, and a Nowy tag field with Dodaj tag. Each row SHALL show the tag colour as a vertical bar on the left, the circular multi-select indicator, the tag name and the non-done assigned task count on the right. Tapping a tag toggles its circle locally, the confirm button applies the selection and saves, and the close X discards the pending selection. Selected active tags SHALL show as coloured pills in the detail view, while selected soft-deleted tags SHALL show as muted pills with #name (usunięty) and a control to remove that tag from the task only.

The desktop Tagi section SHALL list active tags in the sidebar and SHALL NOT open a separate Tagi view. Selecting a tag SHALL show its tasks and a management bar with a coloured pill, active and soft-deleted task counts, an inline rename control, a colour selector and an Archiwizuj control, while archived tags appear in a separate sidebar section with a Przywróć control. Renaming SHALL trim the name, reject an empty name or a name already used by another active tag, save locally, queue sync and show Zmieniono nazwę tagu. Changing the colour SHALL save one of the palette colours or automatic colouring locally, queue sync and show Zmieniono kolor tagu. Archiving SHALL ask for confirmation with the tag name and active and deleted task counts, soft-delete the tag locally and queue sync, immediately hide it from the sidebar filter list, mobile tag sheet, search, filters and tag picker, move it to the archived sidebar section and show a Zarchiwizowano tag toast with Cofnij. Cofnij SHALL restore the tag and show Przywrócono tag, or show an error when another active tag already uses that name; Przywróć in the archived sidebar section SHALL do the same. Dragging a task row onto an active tag in the sidebar SHALL append that tag to the task.

#### Scenario: Archive a tag from the sidebar tag view
- **WHEN** the user selects a tag in the sidebar, activates Archiwizuj and confirms the dialog showing its active and deleted task counts
- **THEN** the tag leaves the active sidebar list, appears under Zarchiwizowane, the toast shows Zarchiwizowano tag with Cofnij, and Cofnij restores the tag with Przywrócono tag

#### Scenario: Rename and recolour a tag
- **WHEN** the user renames a selected tag and selects a colour in the tag management bar
- **THEN** the tag pill and dot update to the new name and colour, confirmation toasts appear, and both changes survive a reload and sync

#### Scenario: Rename collision
- **WHEN** the user renames a tag to a name already used by another active tag
- **THEN** the rename is refused with an error toast and the original name stays

#### Scenario: Restore an archived tag
- **WHEN** the user activates Przywróć on an archived tag in the sidebar without a conflicting active name
- **THEN** the tag returns to the active sidebar list with its colour, task counts and filter entry

#### Scenario: One detail screen shows key fields
- **WHEN** the user opens a task from Inbox or from another list
- **THEN** the same detail view shows tag pills, title, description and all attribute rows without switching tabs

#### Scenario: Edit control replaces the value in place
- **WHEN** the user taps the Priorytet row
- **THEN** that row's right-side value is replaced by the priority select without adding a separate field below, and choosing Wysoki updates the row and saves automatically

#### Scenario: Escape closes the editor
- **WHEN** the task editor is open and the user presses Escape
- **THEN** the editor closes, any pending edit is saved and the surrounding view stays unchanged

#### Scenario: Editor opens without visible forms
- **WHEN** the user opens a task detail view
- **THEN** the relation builder, follow-up input and comment input are not rendered until the user activates Dodaj relację, Dodaj follow-up or Dodaj komentarz respectively, and the footer has no Gotowe button

#### Scenario: Comment form appears on demand
- **WHEN** the user activates Dodaj komentarz
- **THEN** the comment input and Dodaj button appear, while relations and follow-up stay collapsed

#### Scenario: Closing flushes pending edits
- **WHEN** the user edits the title and immediately closes the editor
- **THEN** the pending title save is flushed before the editor closes and the change is stored without a prompt

#### Scenario: Tag picker follows TickTick
- **WHEN** the user taps the add-tag control
- **THEN** the tag sheet shows X, Tagi, a circular confirm button, a search field, compact rows around 40 px high with a colour bar on the left, the tag name and the non-done task count on the right, plus a new-tag field; selecting tags and confirming shows them as coloured pills

#### Scenario: Tag picker sorts by open task count
- **WHEN** the tag picker lists tags with different numbers of assigned non-done tasks
- **THEN** rows appear with the highest non-done count first, done and deleted tasks do not add to the count, and a tag with zero open tasks appears after tags with open tasks

#### Scenario: Tag picker close discards selection
- **WHEN** the user toggles a tag in the tag sheet and taps the close X
- **THEN** the task's tags remain unchanged

#### Scenario: Deleted tag stays visible as archived on a task
- **WHEN** a task references a tag that was soft-deleted
- **THEN** the task detail shows #name (usunięty) and removing that pill removes the tag only from that task

#### Scenario: Date controls fit the phone sheet
- **WHEN** the user opens the Deadline row on a narrow phone
- **THEN** the date trigger and calendar popover stay inside the editor width without horizontal overflow

#### Scenario: Event editor shows start and optional end
- **WHEN** the user switches a task to event
- **THEN** Od, Deadline, Tydzień and Today disappear, Początek and optional Koniec appear, and setting a date without hour keeps an all-day event

#### Scenario: Today also plans the current week
- **WHEN** the user checks Dodaj do Today on a task without a planned week and with available_from no later than the current week end
- **THEN** the task saves planned_week as the current week and the Tydzień row shows that week

#### Scenario: Week validation in the editor
- **WHEN** the selected planned week ends before a newly set Od date or the user tries to choose such a week
- **THEN** the invalid plan is cleared or refused with a visible message

#### Scenario: Custom calendar selects a date
- **WHEN** the user activates the Deadline row and picks a day in the calendar popover
- **THEN** the row saves that local date, closes the popover and returns to its read value without using the browser native date picker

#### Scenario: Reminder combines date and time
- **WHEN** the user activates Przypomnienie, picks a day and chooses hour and minute
- **THEN** the reminder saves that local date and time, defaults Powtarzaj co (min) to 30 and shows the date and time in the row

#### Scenario: Clear a due date
- **WHEN** a task has a due date and the user activates its clear deadline control
- **THEN** due_at is cleared locally and saved automatically and the task leaves Timeline

#### Scenario: Schedule labels are explicit
- **WHEN** the user opens a task with a week plan, start date, deadline and reminder
- **THEN** Terminy i przypomnienia shows Tydzień, Od, Deadline, Przypomnienie and Powtarzaj co (min) as separate rows, and Kadencja is its own section

### Requirement: Reciprocal relation builder
The relations section SHALL show existing relations plus a Dodaj relację control; activating it SHALL reveal the relation builder with the current task under Ten task, a Relacja select with the five choices relates to, blocked by, blocks, follows and is followed by, and a Zadanie docelowe search field filtering other non-deleted tasks by title or description instead of a full task select. Search results SHALL show each task title with a status or due-date hint, selecting a result SHALL show it as Wybrany task docelowy, and activating Zapisz relację SHALL create the reciprocal relation, clear the picker and collapse the builder. Each existing relation SHALL use reciprocal wording from the current task's side, be activatable to open its linked task in the same editor, and keep deletion as a separate control.

#### Scenario: Relation builder appears after tapping Dodaj relację
- **WHEN** the user activates Dodaj relację in the relations section
- **THEN** the builder shows Ten task, the five relation choices and the target search field

#### Scenario: Search and add a reciprocal relation
- **WHEN** the user activates Dodaj relację, chooses blokuje, searches for a task, selects it and activates Zapisz relację
- **THEN** the current task shows Blokuje: target and the target task shows Jest blokowane przez: current without any full task select

#### Scenario: Follow relation is reciprocal
- **WHEN** the user chooses poprzedza and links another task
- **THEN** the current task shows Poprzedza: target and the target task shows Następuje po: current

#### Scenario: Open a linked task
- **WHEN** the user activates an existing relation row
- **THEN** the editor switches to the linked task, showing its title, and the reciprocal relation is visible under Relacje

### Requirement: Auto-save task details
The task editor SHALL auto-save every edit to the local store without a Save button or unsaved-changes prompt. Discrete controls such as status, priority, tags, dates and toggles SHALL save immediately; title and description text SHALL save after a short debounce and on blur. The header SHALL show Zapisuję while saving and Zapisano after success, and a failed save SHALL show an error and keep the edit available for retry. Closing the editor or switching to a linked task SHALL flush any pending debounced edit before navigating. A blank trimmed title SHALL not be saved and SHALL show a validation message.

#### Scenario: Status change to done asks first
- **WHEN** the user changes Status to Zrobione in the editor
- **THEN** the completion confirmation opens and only a confirmed change saves the task as done, after which the header returns to Zapisano

#### Scenario: Title saves on blur
- **WHEN** the user edits the title and leaves the field
- **THEN** the new title is saved locally and survives closing and reopening the task

#### Scenario: Close does not ask and keeps edits
- **WHEN** the user edits the title and taps the close control
- **THEN** no discarded-changes confirmation appears, the pending edit is flushed and reopening the task shows the saved title

#### Scenario: Pending relation draft warns before leaving
- **WHEN** the user selects a relation target without activating Zapisz relację and closes the editor, switches to a linked task or starts a follow-up
- **THEN** the header shows Niezapisane zmiany and a confirmation asks whether to discard the unadded relation; cancelling keeps the editor and selected target

#### Scenario: Added relation does not leave a draft warning
- **WHEN** the user activates Zapisz relację and the relation is created
- **THEN** the pending target clears, the relation appears immediately and closing the editor does not ask about that relation

#### Scenario: Inbox checkbox reflects inbox flag
- **WHEN** a captured task is open in the detail view
- **THEN** W Inboxie is checked; unchecking it moves the task out of Inbox automatically and reopening shows it unchecked

#### Scenario: Blank title is rejected
- **WHEN** the user clears the title and leaves it empty
- **THEN** the empty title is not saved and the editor shows a validation message

### Requirement: Deliberate deletion wording
The destructive action in the editor SHALL be labelled Usuń and SHALL ask for confirmation before setting deleted_at. A deleted task SHALL show Przywróć and Anuluj, and the interface SHALL NOT label soft delete as Ukryj.

#### Scenario: Delete action
- **WHEN** the user chooses Usuń and confirms
- **THEN** the task is soft-deleted, the editor closes and the task is available in Usunięte

#### Scenario: Cancel delete
- **WHEN** the user chooses Usuń and cancels the confirmation
- **THEN** the task remains unchanged and the editor stays open
