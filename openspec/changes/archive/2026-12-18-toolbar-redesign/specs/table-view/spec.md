## MODIFIED Requirements

### Requirement: [select.menu] The "Select" menu
The "Select" section of the toolbar's "Edit" menu SHALL hold "Select all", reading the hint
"Ctrl+A" (or "⌘A" on macOS), and "Deselect all", reading "Esc". "Select all" makes every unit
of the game, in game order, the selection; it is disabled when the game has no units. "Deselect
all" clears the selection; it is disabled when nothing is selected. Both work in measure mode
and apply no command. Elsewhere, the "Select" menu means this section.

#### Scenario: [select.menu#items] Select all, then deselect all
- **GIVEN** the app on Windows with a game whose units, in this order, hold the 25 × 25 mm rect
  stands `A` at (0, 0), `B` at (-200, 0) and `C` at (200, 0), with the stand `A` selected with
  Alt
- **WHEN** the "Edit" menu is opened, "Select all" is chosen, the menu is opened again and
  "Deselect all" is chosen
- **THEN** the first time the menu shows "Select all" with "Ctrl+A" and "Deselect all" with
  "Esc", both enabled, under the heading "Select"
- **AND** after "Select all" the selection is the units of `A`, `B` and `C`, in that order, and
  after "Deselect all" nothing is selected, and no command has been applied

#### Scenario: [select.menu#disabled] Nothing to select or deselect
- **GIVEN** a game with no stands, and separately a new game with nothing selected
- **WHEN** the "Edit" menu is opened in each
- **THEN** "Select all" is disabled in the first and enabled in the second, and "Deselect all"
  is disabled in both

#### Scenario: [select.menu#measure] Selecting all while measuring
- **GIVEN** a new game in the default view with nothing selected and the Ruler tool on
- **WHEN** "Select all" is chosen in the "Edit" menu
- **THEN** the unit is selected and its stand has a highlight, and the Ruler tool is still on

#### Scenario: [select.menu#mac] The hint on macOS
- **GIVEN** the app on macOS
- **WHEN** the "Edit" menu is opened
- **THEN** "Select all" reads the hint "⌘A"
