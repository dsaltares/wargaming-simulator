# app-shell Specification

## Purpose

The app shell is the page around the 3D view: a toolbar holding app-wide controls, and the
light and dark themes every panel and control follows.

## Requirements

### Requirement: [shell.toolbar] A toolbar sits above the 3D view
The page SHALL show a toolbar across the top of the window, above the 3D view. At its left end
are the "Game" menu, the "Table" menu, the "Select" menu, the "Add unit" button, the "Group"
button, the "Edit unit" menu, and the "Delete", "Ruler", "Range", "Terrain", "Add terrain",
"Edit terrain", "Dice" and "Tokens" buttons. At its right end are the "Undo" and "Redo" buttons, the
"Reset view" button, a "Units" menu and a "Theme" menu. The page title SHALL be "Wargaming
Simulator".

#### Scenario: [shell.toolbar#layout] Toolbar contents
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the document title is "Wargaming Simulator"
- **AND** a toolbar spans the window's top, containing a button named "Reset view" and a button
  named "Theme"
- **AND** the 3D view fills the rest of the window, from the toolbar's bottom edge to the
  window's bottom edge

#### Scenario: [shell.toolbar#stand-controls] Stand controls on the left
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar contains buttons named "Add unit", "Group", "Edit unit" and "Delete", all
  left of the "Reset view" button

#### Scenario: [shell.toolbar#measure-controls] Measure controls
- **WHEN** the app loads in a window 1280 × 800 px
- **THEN** the toolbar's buttons read, from left to right, "Game", "Table", "Select", "Add
  unit", "Group", "Edit unit", "Delete", "Ruler", "Range", "Terrain", "Add terrain", "Edit
  terrain", "Dice", "Tokens", "Undo", "Redo", "Reset view", "Units" and "Theme"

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

### Requirement: [theme.scene] The 3D view follows the theme
The 3D view's background SHALL use the active theme's background colour, and change when the
theme changes without reloading the page or resetting the camera.

#### Scenario: [theme.scene#switch] Switching theme recolours the scene
- **GIVEN** the light theme is applied and the camera was panned away from the initial overview
- **WHEN** the player chooses Dark
- **THEN** the 3D view's background is the dark theme's background colour
- **AND** the camera's focus, distance, yaw and pitch are unchanged

### Requirement: [delete.selected] Deleting the selected stands
The "Delete" button, and the Delete and Backspace keys, SHALL, outside terrain mode, apply one
`units.remove` naming every selected unit, or one `stands.remove` naming every selected stand,
which clears the selection. With nothing selected, or while measure mode is on, the button is
disabled and the keys do nothing; the keys also do nothing while a menu or dialog is open or a
drag or turn is in progress. In terrain mode they delete terrain (`terrain-delete.selected`).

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
