# app-shell Specification

## Purpose

The app shell is the page around the 3D view: a toolbar holding app-wide controls, and the
light and dark themes every panel and control follows.

## Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar 48 px tall across the top of the window, above the 3D view. From
left to right it holds the "Game" menu, the "Undo" and "Redo" buttons, the "Add" and "Edit"
menus, and the "Ruler", "Range", "Terrain", "Dice", "Tokens" and "Snap" buttons; the "Reset
view" button sits at its right end. The page title SHALL be "Wargaming Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar 48 px tall spans the window's top, containing a button named "Reset view"
  and a button named "Game"
- **AND** the 3D view fills the rest of the window, 1280 × 752 px, from the toolbar's bottom
  edge to the window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the "Add" and "Edit" buttons are left of the "Reset view" button
- **AND** the "Add" menu holds "Add unit", and the "Edit" menu holds "Group", "Edit unit" and
  "Delete"

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Game", "Undo", "Redo", "Add",
  "Edit", "Ruler", "Range", "Terrain", "Dice", "Tokens", "Snap" and "Reset view"
- **AND** the right edge of "Reset view" is within 8 px of the window's right edge

### Requirement: [shell.browsers] The app runs in the major desktop browsers
The app SHALL work, with the same behaviour as every other requirement specifies, in the latest
two versions of Chrome, Edge, Firefox and Safari, on Windows, macOS and Linux, using a mouse and
a Windows or Mac keyboard. Touch and trackpad gestures are not supported.

#### Scenario: [shell.browsers#engines] Works in each browser engine
- **GIVEN** the app mounted in Chromium, Firefox and WebKit, in a 1280 × 800 px window
- **WHEN** in each engine the stand is left-dragged from its centre to the screen point over
  table point (300, 0), the wheel scrolls with deltaY −100 at the centre of the 3D view, and W
  is held for 0.5 s
- **THEN** in each engine the 3D view shows with no console errors, the stand is centred at
  (300, 0) within 2 mm in the game state, and the camera distance has shrunk and its focus has
  moved north

### Requirement: [theme.choice] The player picks Light, Dark or System
The "Theme" menu SHALL offer Light, Dark and System, with the current choice marked. Light and
Dark apply that theme; System applies the operating system's preference and follows it when
it changes. The default is System.

#### Scenario: [theme.choice#default-system] First visit follows the OS
- **GIVEN** no saved theme choice and the operating system prefers dark
- **WHEN** the app loads
- **THEN** the dark theme is applied and System is the marked choice

#### Scenario: [theme.choice#light] Choosing Light
- **GIVEN** the operating system prefers dark
- **WHEN** the player chooses Light in the Theme menu
- **THEN** the light theme is applied and Light is the marked choice

#### Scenario: [theme.choice#system-live] System follows OS changes
- **GIVEN** the choice is System and the operating system prefers light
- **WHEN** the operating system preference changes to dark
- **THEN** the dark theme is applied without reloading

#### Scenario: [theme.choice#fixed-ignores-os] Fixed choice ignores OS changes
- **GIVEN** the choice is Light
- **WHEN** the operating system preference changes to dark
- **THEN** the light theme stays applied

### Requirement: [theme.persist] The theme choice is remembered in this browser
The theme choice SHALL be saved in the browser (format in `theme.storage`) and restored on the
next load before the app's scripts run, so the page does not flash the other theme. A missing or
invalid saved value SHALL mean System.

#### Scenario: [theme.persist#reload] Choice survives a reload
- **GIVEN** the operating system prefers light and the player chose Dark
- **WHEN** the page is reloaded
- **THEN** the dark theme is applied and Dark is the marked choice
- **AND** the dark theme is already applied when the app's JavaScript bundle is blocked from
  loading

#### Scenario: [theme.persist#garbage] Unrecognised saved value
- **GIVEN** the saved theme text is `"purple"` (valid JSON, unknown choice) and the operating system prefers light
- **WHEN** the app loads
- **THEN** the light theme is applied and System is the marked choice

#### Scenario: [theme.persist#not-json] Saved value that is not JSON
- **GIVEN** the saved theme text is `dark` (no quotes, so not valid JSON) and the operating
  system prefers light
- **WHEN** the app loads
- **THEN** the light theme is applied and System is the marked choice

### Requirement: [theme.storage] The saved theme has a fixed format
The theme choice SHALL be stored in the browser's `localStorage` under the key
`wargaming.theme`, as JSON text of exactly one of the strings `"light"`, `"dark"` or
`"system"`. Any other stored text, including text that is not JSON, is not a valid choice.

#### Scenario: [theme.storage#format] Stored text for each choice
- **WHEN** the player chooses Light, then Dark, then System in the Theme menu
- **THEN** `localStorage["wargaming.theme"]` is exactly `"light"`, then `"dark"`, then
  `"system"`, each including the double quotes

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL, outside terrain mode, apply one
`units.remove`, `stands.remove` or `loose.remove` naming every selected unit, stand or loose
token, which clears the selection. With nothing selected, or while measure mode is on, the
button is disabled and the keys do nothing; the keys also do nothing while a menu or dialog is
open or a drag or turn is in progress. In terrain mode they delete terrain
(`terrain-delete.selected`).

#### Scenario: [delete.selected#button] Delete two of three
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at (-200, 0) and `C` at
  (200, 0), with the units of `A` and `C` selected
- **WHEN** the "Delete" button is clicked
- **THEN** exactly one `units.remove` command naming those two units is applied, only `B` and
  its unit are left, and nothing is selected

#### Scenario: [delete.selected#keys] Delete and Backspace keys
- **GIVEN** a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at (-200, 0), with `A`'s
  unit selected
- **WHEN** Backspace is pressed, then `B` is clicked and Delete is pressed
- **THEN** two `units.remove` commands are applied and the game has no stands

#### Scenario: [delete.selected#nothing] Nothing selected
- **GIVEN** a new game with nothing selected
- **WHEN** the toolbar is shown and Delete is pressed
- **THEN** the "Delete" button is disabled and no command is applied

#### Scenario: [delete.selected#dialog] Typing in the dialog does not delete
- **GIVEN** a new game with its unit selected and the "Add unit" dialog open
- **WHEN** Backspace is pressed in the Name field
- **THEN** no command is applied and the stand still exists

#### Scenario: [delete.selected#casualty] Removing a casualty from a regiment
- **GIVEN** the 7-stand regiment of `state.close-order#layout`, with the stand `S2` selected
- **WHEN** Delete is pressed
- **THEN** exactly one `stands.remove` naming `S2` is applied, `S7` is centred at (25, 0), and
  nothing is selected

#### Scenario: [delete.selected#loose] Deleting loose tokens
- **GIVEN** a new game with loose tokens `O` and `X`, both selected
- **WHEN** Delete is pressed
- **THEN** exactly one `loose.remove` naming `O` and `X` is applied, the game has no
  `looseTokens` field, the stand is still there, and nothing is selected

### Requirement: [shell.toolbar-menus] What the toolbar menus hold
The "Game" menu SHALL hold "New game", "Save game", "Load game…" (`file.menu`), "Players…"
(`player.dialog`), the submenus "Table" (`mat.menu`), "Units" (`measure.units`), "Theme" (`theme.choice`),
then "Home" (`page.leave`). "Add" holds "Add unit" and "Add terrain". "Edit" holds sections headed "Clipboard"
(`clip.menu`), "Select" (`select.menu`), "Unit" with "Group" and submenus "Edit unit" and "Player"
(`player.menu`), "Terrain" with "Edit terrain", then "Delete". All three are always enabled.

#### Scenario: [shell.toolbar-menus#game] The Game menu
- **GIVEN** a new game
- **WHEN** the "Game" menu is opened
- **THEN** its items read, from top to bottom, "New game", "Save game", "Load game…",
  "Players…", "Table", "Units", "Theme" and "Home", and "Table", "Units" and "Theme" open submenus

#### Scenario: [shell.toolbar-menus#add] The Add menu
- **GIVEN** a new game with measure mode on
- **WHEN** the "Add" menu is opened
- **THEN** its items read "Add unit" and then "Add terrain"

#### Scenario: [shell.toolbar-menus#edit] The Edit menu
- **GIVEN** a new game
- **WHEN** the "Edit" menu is opened
- **THEN** it reads, from top to bottom, the heading "Clipboard", "Cut", "Copy", "Paste", the
  heading "Select", "Select all", "Deselect all", the heading "Unit", "Group", "Edit unit",
  "Player", the heading "Terrain", "Edit terrain" and "Delete"
- **AND** "Edit unit" opens a submenu holding "Rename…", "Reform…", "Remove a
  casualty", "Remove casualties…" and "Ungroup"

### Requirement: [shell.toolbar-names] Toolbar controls keep their names and rules
Where a requirement names a toolbar button or menu, it SHALL mean the control with that label
in `shell.toolbar` or `shell.toolbar-menus`, enabled by the same rules. To click or choose one
that sits in a menu is to open that menu, and its parent for a submenu, and choose it. A
disabled item shows disabled in its menu and does nothing. Choosing an item closes the menus,
and an item that opens a dialog opens it as its button did.

#### Scenario: [shell.toolbar-names#disabled] Disabled items in the Edit menu
- **GIVEN** a new game with nothing selected and an empty clipboard
- **WHEN** the "Edit" menu is opened
- **THEN** "Select all" is enabled, and "Cut", "Copy", "Paste", "Deselect all", "Group", "Edit
  unit", "Player", "Edit terrain" and "Delete" are disabled
- **AND** after the unit is selected and the menu is opened again, "Cut", "Copy", "Edit
  unit", "Player" and "Delete" are enabled and "Paste" and "Group" are still disabled

#### Scenario: [shell.toolbar-names#dialog] An item opens its dialog
- **GIVEN** a new game
- **WHEN** the "Add" menu is opened and "Add unit" is chosen
- **THEN** no menu is open, and the "Add unit" dialog is open with its Name field reading
  "Unit 2"

### Requirement: [shell.toolbar-icons] Icon buttons with tooltips
Each toolbar button SHALL show an icon and no visible text, with its label as its accessible
name. While the pointer rests on one, even a disabled one, or it has keyboard focus, a tooltip
SHALL show its label, followed in brackets by its shortcut for "Undo" (Ctrl+Z, ⌘Z on macOS),
"Redo" (Ctrl+Shift+Z, ⇧⌘Z on macOS), "Ruler" (M), "Range" (R), "Terrain" (T) and "Reset view"
(Home). The tooltip hides when the pointer leaves or focus moves.

#### Scenario: [shell.toolbar-icons#icons] Icons, not text
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** each of the 11 toolbar buttons holds an `svg` icon and no visible text, and their
  accessible names are the labels of `shell.toolbar#measure-controls`

#### Scenario: [shell.toolbar-icons#tooltip] Name and shortcut
- **GIVEN** the app on Windows
- **WHEN** the pointer rests on "Ruler", then on "Game", then leaves the toolbar
- **THEN** a tooltip reads "Ruler (M)", then "Game", then no tooltip is shown

#### Scenario: [shell.toolbar-icons#disabled] A disabled button's tooltip
- **GIVEN** the app on Windows with a new game, so "Undo" is disabled
- **WHEN** the pointer rests on "Undo"
- **THEN** a tooltip reads "Undo (Ctrl+Z)"

#### Scenario: [shell.toolbar-icons#mac] Shortcuts on macOS
- **GIVEN** the app on macOS
- **WHEN** the pointer rests on "Redo"
- **THEN** a tooltip reads "Redo (⇧⌘Z)"

#### Scenario: [shell.toolbar-icons#focus] Keyboard focus shows the tooltip
- **GIVEN** the app with "Tokens" focused
- **WHEN** Shift+Tab moves the focus to "Dice"
- **THEN** a tooltip reads "Dice"

### Requirement: [shell.toolbar-narrow] The toolbar fits narrow windows
At every window width from 480 px, the toolbar SHALL stay one row 48 px tall with every
toolbar button wholly inside the window, and the page SHALL NOT scroll sideways. The 3D view
fills the window below the toolbar.

#### Scenario: [shell.toolbar-narrow#480] A 480 px window
- **WHEN** the app loads in a window 480 × 800 px
- **THEN** each of the 11 toolbar buttons lies within x 0 to 480 px and y 0 to 48 px
- **AND** the document's scroll width is 480 px, and the 3D view is 480 × 752 px

#### Scenario: [shell.toolbar-narrow#resize] Narrowing the window
- **GIVEN** the app in a window 1280 × 800 px
- **WHEN** the window is resized to 600 × 800 px
- **THEN** each of the 11 toolbar buttons lies within x 0 to 600 px and y 0 to 48 px, and the
  right edge of "Reset view" is within 8 px of the window's right edge

### Requirement: [theme.canvas] The 3D view ignores the theme
Everything drawn in the 3D view, including its background, the dice, rulers, move lines and
outlines, SHALL look the same in the light and dark themes. Changing the theme changes only the
page around and over the view: the toolbar, menus, dialogs, panels and text labels. It never moves
the camera.

#### Scenario: [theme.canvas#switch] Switching theme leaves the scene alone
- **GIVEN** the light theme, a new game with one rolled D6, a ruler shown, and the camera panned
  away from the initial overview
- **WHEN** the player chooses Dark
- **THEN** the view's background, lights, die colours and ruler colour are the same as before
- **AND** the camera's focus, distance, yaw and pitch are unchanged

#### Scenario: [theme.canvas#load] Loading in the dark theme
- **GIVEN** the same saved game
- **WHEN** the app is loaded once in the light theme and once in the dark theme
- **THEN** the view's background, lights and die colours are the same both times
