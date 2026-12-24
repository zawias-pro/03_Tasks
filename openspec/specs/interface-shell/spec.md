# interface-shell Specification

## Purpose
Keep the task interface usable on desktop and phones, with tags visible as first-class navigation, a predictable editor and deliberate destructive actions.

## Requirements

### Requirement: Desktop sidebar and mobile navigation
On screens at least 768 px wide the app SHALL show a persistent sidebar containing the product brand, the fixed view navigation with counts, the tag list with counts and the signed-in account area. On smaller screens the view and tag navigation SHALL be available as horizontally scrollable controls; the sidebar MAY be hidden.

#### Scenario: Desktop has sidebar
- **WHEN** the app is open at a desktop width
- **THEN** the sidebar shows the six views and all tags without opening a menu

#### Scenario: Phone keeps views reachable
- **WHEN** the app is open at a phone width
- **THEN** the user can switch views and tags through the scrollable navigation and open the search field

### Requirement: Visual system
The interface SHALL use the warm paper background, dark forest sidebar, terracotta accent, distinct status colours for open, in progress and done, and a fixed muted palette with stable assignment per tag name. Keyboard focus SHALL remain visible, and user-visible text SHALL NOT contain the middle dot character (U+00B7).

#### Scenario: Same tag keeps its colour
- **WHEN** the same tag is rendered in the sidebar, on a task card and in the editor
- **THEN** it uses the same marker and chip colour

#### Scenario: Copy excludes the banned character
- **WHEN** the interface renders labels, metadata, comments or history
- **THEN** no user-visible string contains U+00B7

### Requirement: Task editor panel
Opening a task SHALL open an editor panel that occupies the right side on desktop and the full sheet on phones. The panel SHALL keep its header with a close button and its footer with save and delete actions visible while the middle content scrolls. The editor SHALL group fields into tabs Zadanie, Terminy, Relacje and Aktywność.

#### Scenario: Close button stays visible while scrolling
- **WHEN** the user opens a long task and scrolls the editor content
- **THEN** the header with the close button and the footer with Zapisz and Usuń remain visible

#### Scenario: Sections are separated
- **WHEN** the user opens the Terminy tab
- **THEN** only dates, reminder and cadence fields are shown, while title, description, status, priority, tags, relations and activity stay available on their own tabs

### Requirement: Deliberate deletion wording
The destructive action in the editor SHALL be labelled Usuń and SHALL ask for confirmation before setting deleted_at. A deleted task SHALL show Przywróć and Anuluj, and the interface SHALL NOT label soft delete as Ukryj.

#### Scenario: Delete action
- **WHEN** the user chooses Usuń and confirms
- **THEN** the task is soft-deleted, the editor closes and the task is available in Usunięte

#### Scenario: Cancel delete
- **WHEN** the user chooses Usuń and cancels the confirmation
- **THEN** the task remains unchanged and the editor stays open
