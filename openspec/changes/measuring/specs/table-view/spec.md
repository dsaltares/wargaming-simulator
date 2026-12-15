# Spec Delta

## MODIFIED Requirements

### Requirement: [select.click] Clicking selects one stand
Outside measure mode, a left click (press and release without moving, Ctrl not held) on a stand
SHALL make it the only selected stand. A click on empty table, or Escape with no drag, turn,
menu or dialog in progress, SHALL clear it. A left-drag starting on empty table leaves it
unchanged. The selection is view state: changing it applies no command.

#### Scenario: [select.click#select] Click a stand
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is clicked
- **THEN** only `A` is selected and no command has been applied

#### Scenario: [select.click#empty] Click empty table
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the table at (-500, 300) is clicked
- **THEN** no stand is selected

#### Scenario: [select.click#empty-drag] Dragging empty table keeps the selection
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the left button is pressed over table point (-500, 300), dragged 200 px right and
  released
- **THEN** the stand is still selected and no command has been applied

#### Scenario: [select.click#escape] Escape clears
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** Escape is pressed
- **THEN** no stand is selected

#### Scenario: [select.click#ctrl] Ctrl+click does not select
- **GIVEN** a new game in the default view with nothing selected
- **WHEN** the stand is clicked with Ctrl held
- **THEN** no stand is selected

### Requirement: [select.toggle] Shift+click adds and removes
Outside measure mode, a left click on a stand with Shift held SHALL add it to the selection if
it is not selected, and remove it if it is. A Shift+click on empty table SHALL leave the
selection unchanged.

#### Scenario: [select.toggle#add-remove] Build and trim a selection
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0), `B` at
  (-200, 0) and `C` at (200, 0), and nothing selected
- **WHEN** `A` is clicked, then `B` and `C` are Shift+clicked, then `A` is Shift+clicked
- **THEN** after each click the selection is {`A`}, {`A`, `B`}, {`A`, `B`, `C`}, {`B`, `C`}

#### Scenario: [select.toggle#empty] Shift+click on empty table
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** the table at (-500, 300) is clicked with Shift held
- **THEN** the stand is still selected

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure mode, pressing the left mouse button on a stand and moving the pointer SHALL
drag the selection. If the stand was not selected, it first becomes the only selected stand, or,
with Shift held, is added to the selection. The selection slides as a group so the table point
grabbed stays under the pointer. Releasing applies exactly one command: `stand.move` with the
final position, rounded to whole mm, if one stand is selected, else `stands.move` with every
selected stand.

#### Scenario: [drag.move#centre] Drag from the centre
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over the stand's centre, the pointer moves to the screen
  point over table point (300, 0) and the button is released
- **THEN** exactly one `stand.move` command for the stand is applied
- **AND** the stand is centred in the game state at (300, 0) within 2 mm

#### Scenario: [drag.move#offset] Grabbed point stays under the pointer
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over table point (10, 10) (inside the stand, off its
  centre), the pointer moves to the screen point over table point (200, 100) and is released
- **THEN** the stand is centred in the game state at (190, 90) within 2 mm

#### Scenario: [drag.move#preview] The stand follows the pointer before release
- **GIVEN** a drag of the stand in progress from its centre
- **WHEN** the pointer is over table point (150, 50) and the button is still held
- **THEN** the stand is drawn centred at (150, 50) within 2 mm
- **AND** the game state still has the stand at (0, 0) and no command has been applied

#### Scenario: [drag.move#release-outside] Release outside the window
- **GIVEN** a drag of the stand in progress whose stand is drawn at (150, 50)
- **WHEN** the pointer leaves the browser window and the button is released there
- **THEN** exactly one `stand.move` command is applied and the stand is centred in the game state at (150, 50)
  within 2 mm

#### Scenario: [drag.move#selects] Dragging an unselected stand selects only it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** only `A` is selected
- **AND** exactly one `stand.move` command for `A` is applied, `A` is centred at (100, 100)
  within 2 mm, and `B` is still at (-200, 0)

#### Scenario: [drag.move#group] Dragging the selection moves it as one group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** exactly one `stands.move` command naming `A` and `B` is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm, and both stay
  selected

#### Scenario: [drag.move#shift-adds] Shift-dragging an unselected stand adds it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B` selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (100, 100)
- **THEN** `A` and `B` are selected, and one `stands.move` command naming both is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm

### Requirement: [drag.cursor] The cursor shows that stands can be grabbed
Outside measure mode, the pointer cursor SHALL be `grab` while over a stand and no drag is in
progress, `grabbing` during a drag, and the default cursor elsewhere.

#### Scenario: [drag.cursor#states] Cursor through a drag
- **GIVEN** a new game and the default view
- **WHEN** the pointer moves over empty table, then over the stand, then presses the left button
  and moves, then releases over empty table
- **THEN** the cursor is `default`, then `grab`, then `grabbing`, then `default`

### Requirement: [rotate.handle] A selected stand shows a rotate handle
When exactly one stand is selected, no drag is in progress and measure mode is off, a rotate
handle SHALL be drawn on the table in front of it: on the line from its centre along its facing,
15 mm beyond its front (half its depth, or half its diameter, plus 15 mm). Otherwise no handle
is drawn.

#### Scenario: [rotate.handle#north] Handle of a stand facing north
- **GIVEN** a new game in the default view
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (0, 27.5) within 0.5 mm

#### Scenario: [rotate.handle#turned] Handle of a turned oval
- **GIVEN** the default view of a game with one stand, an oval base 35 mm wide and 60 mm deep
  at (100, 0) facing 900
- **WHEN** the stand is clicked
- **THEN** a rotate handle is drawn centred at (145, 0) within 0.5 mm

#### Scenario: [rotate.handle#hidden] No handle for none or several
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0)
- **WHEN** nothing is selected, and then both stands are selected
- **THEN** no rotate handle is drawn in either case

### Requirement: [rotate.keys] Q and E turn the selected stand
With exactly one stand selected and no drag or turn in progress, the keys in the physical Q and
E positions SHALL apply one `stand.rotate` turning it 15° counter-clockwise (Q) or clockwise
(E), or 1° with Shift held, per press or key repeat. They do nothing otherwise, while a menu or
dialog is open, or while measure mode is on.

#### Scenario: [rotate.keys#steps] Q, E and Shift
- **GIVEN** a new game in the default view with its stand selected
- **WHEN** E is pressed, then Q twice, then Shift+E
- **THEN** after each press one `stand.rotate` has been applied and the stand faces 150, 0,
  3450 and 3460 in turn

#### Scenario: [rotate.keys#several] Nothing with several selected
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both selected
- **WHEN** E is pressed
- **THEN** no command is applied

#### Scenario: [rotate.keys#azerty] Physical position on AZERTY
- **GIVEN** an AZERTY layout and a new game in the default view with its stand selected
- **WHEN** the key in the physical Q position (labelled A) is pressed
- **THEN** the stand faces 3450
