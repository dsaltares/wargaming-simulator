# Spec Delta

## ADDED Requirements

### Requirement: [snap.edges] A unit's contact edges
A close-order unit's contact edges SHALL be the four sides of its wheel frame
(`state.wheel-frame`). A skirmish unit's contact edges SHALL be the four sides of each of its
rect stands' footprints (`state.footprint`); its round and oval stands have none. Each edge
faces outward, away from the frame or stand it bounds.

#### Scenario: [snap.edges#regiment] A regiment snaps by its block's side
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` (its frame
  spans x -12.5 to 62.5 and y -62.5 to 12.5) and a one-stand unit whose 25 × 25 mm rect stand
  `B` is at (100, 0) facing 0
- **WHEN** `S1` is left-dragged from its centre to the screen point over table point (22, 0)
  and the button is still held
- **THEN** `S1` is drawn at (25, 0) and `S3` at (75, 0), each within 0.1 mm: the frame's right
  side touches `B` with their front ends flush

#### Scenario: [snap.edges#round] Round stands don't snap
- **GIVEN** the default view of a game with a one-stand unit whose round stand `A` 25 mm across
  is at (0, 0), and a one-stand unit whose 40 × 20 mm rect stand `B` is at (0, 50) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 25)
  (3 mm short of `B`) and the button is still held
- **THEN** `A` is drawn at (2, 25) within 0.1 mm

### Requirement: [snap.contact] A unit drag snaps into contact
While units are dragged (`drag.move`) and snapping is on (`snap.skip`), the drop SHALL snap when,
where `drag.contact` leaves it, a contact edge of a dragged unit faces one of an unselected
unit: their outward directions are opposite to within 5°, and the dragged edge's midpoint is
outside the other edge's line, at most 5 mm from it. The dragged units turn about that midpoint
until the edges are parallel, then move to touch: at most 0.2 mm apart, not overlapping.

#### Scenario: [snap.contact#front] Front to front
- **GIVEN** the default view of a game with two one-stand units: `A`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `B`'s 40 × 20 mm rect stand at (0, 50) facing 1800 (its front edge on
  y 40)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (0, 30) within 0.1 mm, facing 0, its front edge on `B`'s
- **AND** the game state still has `A` at (0, 0) and no command has been applied

#### Scenario: [snap.contact#too-far] More than 5 mm away doesn't snap
- **GIVEN** the game of `snap.contact#front`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 24)
  (6 mm short of `B`) and the button is still held
- **THEN** `A` is drawn at (2, 24) within 0.1 mm

#### Scenario: [snap.contact#side] Side by side
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (200, 0) facing 0
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (43, 3) and
  the button is still held
- **THEN** `A` is drawn at (40, 0) within 0.1 mm: its left side on `B`'s right side, front
  edges in line

#### Scenario: [snap.contact#back] Back to back
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (0, -200) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, -23)
  and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm, facing 1800: the two rear edges touch

#### Scenario: [snap.contact#turn] A unit 3° off is squared up
- **GIVEN** the game of `snap.contact#front`, but with `B` facing 1830
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (1, 27) and
  the button is still held
- **THEN** `A` is drawn facing 30, centred at (-1.0, 30.0) within 0.2 mm, its front edge at
  most 0.2 mm from `B`'s and not overlapping `B`

#### Scenario: [snap.contact#too-steep] More than 5° off doesn't snap
- **GIVEN** the game of `snap.contact#front`, but with `B` facing 1860
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (0, 25) and
  the button is still held
- **THEN** `A` is drawn at (0, 25) within 0.1 mm, facing 0

### Requirement: [snap.align] A snap lines the edges up
Once the edges touch, the dragged units SHALL slide along them by the shortest of these shifts
that is at most 5 mm: the one that puts the two edges' ends flush on one side, on the other
side, or their midpoints together. If none is, they don't slide.

#### Scenario: [snap.align#corner] Corners flush with the end of a line
- **GIVEN** the default view of a game with a close-order unit `B` of three 40 × 20 mm rect
  stands in one rank facing 0, at (-40, 0), (0, 0) and (40, 0), and a one-stand unit whose
  40 × 20 mm rect stand `A` is at (0, 200) facing 1800
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (-37, 23)
  and the button is still held
- **THEN** `A` is drawn at (-40, 20) within 0.1 mm: its front edge on `B`'s, with their west
  ends flush

#### Scenario: [snap.align#centre] Midpoints together
- **GIVEN** the game of `snap.align#corner`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (3, 23) and
  the button is still held
- **THEN** `A` is drawn at (0, 20) within 0.1 mm

#### Scenario: [snap.align#free] Touching, with no slide
- **GIVEN** the game of `snap.align#corner`
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (20, 23)
  and the button is still held
- **THEN** `A` is drawn at (20, 20) within 0.1 mm

### Requirement: [snap.choice] The nearest snap that fits wins
Of the snaps that `snap.contact` and `snap.align` allow, the drag SHALL take the one that moves
the dragged edge's midpoint least, then the one that turns least. Any dragged unit may snap;
the selection moves and turns as one. A snap is skipped if its edges then share less than 1 mm,
or if it would leave a dragged stand off the table or overlapping an unselected stand
(`state.overlap`). With none left, the drag is drawn where `drag.contact` leaves it.

#### Scenario: [snap.choice#nearest] The nearer edge wins
- **GIVEN** the game of `snap.contact#front`, and a third one-stand unit whose 40 × 20 mm rect
  stand `C` is at (46, 27) facing 0 (its left side 4 mm from `A`'s right side at (2, 27))
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (0, 30) within 0.1 mm: snapped to `B`, a 3.6 mm move, not to `C`,
  a 4 mm move

#### Scenario: [snap.choice#blocked] A snap onto another stand is skipped
- **GIVEN** the game of `snap.contact#front`, and a round stand `D` 25 mm across at (-32, 25)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (2, 27) within 0.1 mm (snapped to (0, 30) it would overlap `D`)

#### Scenario: [snap.choice#group] Another selected unit snaps for the group
- **GIVEN** the game of `snap.contact#front`, but with `B` at (-100, 50), and a third one-stand
  unit whose 40 × 20 mm rect stand `E` is at (-100, 0) facing 0, with `A`'s and `E`'s units
  selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `E` is drawn at (-100, 30) and `A` at (0, 30), each within 0.1 mm

#### Scenario: [snap.choice#no-overlap] Edges that don't share a stretch don't snap
- **GIVEN** the game of `snap.contact#front`, but with `B` at (100, 50)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  the button is still held
- **THEN** `A` is drawn at (2, 27) within 0.1 mm

### Requirement: [snap.release] Releasing a snapped drag
Releasing a snapped drag SHALL apply exactly one `units.move` naming every selected unit that
leaves them where they are drawn: with `turn` (`state.move-turn`) only if the snap turned them.
While snapped, the move line and label (`drag.distance`) run to the grabbed stand's drawn
centre.

#### Scenario: [snap.release#move] A snap that only slides
- **GIVEN** the drag of `snap.contact#front` before release, units Inches
- **WHEN** the button is released
- **THEN** before release the move label reads `1.2"` (30 mm)
- **AND** exactly one `units.move` naming `A`'s unit by (0, 30), without `turn`, is applied, and
  `A` is at (0, 30) facing 0 in the game state

#### Scenario: [snap.release#turn] A snap that turns
- **GIVEN** the drag of `snap.contact#turn` before release
- **WHEN** the button is released
- **THEN** exactly one `units.move` naming `A`'s unit, with `turn.by` 30, is applied
- **AND** `A` faces 30 and is centred at (-1.0, 30.0) within 0.2 mm in the game state, not
  overlapping `B`

#### Scenario: [snap.release#group] The whole selection moves
- **GIVEN** the drag of `snap.choice#group` before release
- **WHEN** the button is released
- **THEN** exactly one `units.move` naming both selected units by (0, 30) is applied, and `A`
  is at (0, 30) and `E` at (-100, 30)

### Requirement: [snap.straight] With Shift, a drag snaps only along its line
With Shift held (`drag.straight`), a drag SHALL snap only to an edge that already exactly faces
a dragged edge and faces along the drag's line, forward or back. The units move along the line
to touch it, if they are at most 5 mm short, without turning or sliding along the edge.

#### Scenario: [snap.straight#column] Closing up behind a unit
- **GIVEN** the default view of a game with two one-stand units: `B`'s 40 × 20 mm rect stand at
  (0, 0) facing 0, and `A`'s 40 × 20 mm rect stand at (0, -100) facing 0
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm: its front edge on `B`'s rear edge

#### Scenario: [snap.straight#no-slide] No sideways slide
- **GIVEN** the game of `snap.straight#column`, but with `B` at (2, 0)
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -20) within 0.1 mm

#### Scenario: [snap.straight#no-turn] No turn
- **GIVEN** the game of `snap.straight#column`, but with `B` facing 30
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (3, -23) and the button is still held
- **THEN** `A` is drawn at (0, -23) within 0.1 mm, facing 0

### Requirement: [snap.skip] When a drag doesn't snap
A drag SHALL NOT snap while Ctrl or Cmd is held, read live as Shift is (`drag.straight`), or
while the "Snap" toggle is off (`snap.toggle`). Alt-drags of stands (`drag.alt`), swaps
(`drag.swap`), wheels and turns never snap.

#### Scenario: [snap.skip#keys] Ctrl or Cmd held mid-drag
- **GIVEN** the drag of `snap.contact#front` before release, with `A` drawn at (0, 30)
- **WHEN** Ctrl is pressed, then released, then Cmd is pressed, without the pointer moving,
  and the button is released with Cmd still held
- **THEN** `A` is drawn at (2, 27), then (0, 30), then (2, 27), each within 0.1 mm
- **AND** exactly one `units.move` by (2, 27) is applied

#### Scenario: [snap.skip#off] Snap toggled off
- **GIVEN** the game of `snap.contact#front`, with the "Snap" toggle off
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (2, 27) and
  released
- **THEN** `A` is at (2, 27) in the game state

#### Scenario: [snap.skip#alt] Alt-dragging a stand doesn't snap
- **GIVEN** the game of `snap.contact#front`
- **WHEN** `A` is left-dragged with Alt held from its centre to the screen point over table
  point (2, 27) and released
- **THEN** exactly one `stand.move` is applied and `A` is at (2, 27) in the game state

### Requirement: [snap.contact-line] A contact line shows the snap
While a drag is drawn snapped, a contact line SHALL be drawn on the table along the stretch where
the two touching edges meet. It disappears when the drag is no longer snapped, on release and on
Escape.

#### Scenario: [snap.contact-line#front] The shared front edge
- **GIVEN** the drag of `snap.contact#front` before release
- **WHEN** the pointer is still held over table point (2, 27)
- **THEN** a contact line runs from (-20, 40) to (20, 40), each end within 1 mm

#### Scenario: [snap.contact-line#corner] Only the shared stretch
- **GIVEN** the drag of `snap.align#corner` before release
- **WHEN** the pointer is still held over table point (-37, 23)
- **THEN** a contact line runs from (-60, 10) to (-20, 10), each end within 1 mm

#### Scenario: [snap.contact-line#gone] The line goes with the snap
- **GIVEN** the drag of `snap.contact#front` before release, and separately the same drag again
- **WHEN** the pointer moves on to table point (2, 24) and back to (2, 27), then the button is
  released; and the second time Escape is pressed
- **THEN** no contact line is shown at (2, 24), one is shown again at (2, 27), and none is shown
  after the release or after Escape

### Requirement: [snap.toggle] The "Snap" toggle
The toolbar's "Snap" button SHALL be a toggle, shown pressed while snapping is on. Clicking it
turns snapping off or on and applies no command. Snapping is on when no choice is saved
(`snap.storage`).

#### Scenario: [snap.toggle#click] Turning snapping off and on
- **GIVEN** no saved snap choice
- **WHEN** the app loads, and the "Snap" button is clicked twice
- **THEN** it is pressed on load, not pressed after the first click and pressed after the
  second, and no command has been applied

### Requirement: [snap.storage] The snap choice is remembered in this browser
The snap choice SHALL be stored in the browser's `localStorage` under the key `wargaming.snap`,
as JSON text of exactly `true` or `false`, and restored on the next load. A missing value, or
any other text, means on.

#### Scenario: [snap.storage#format] Stored text and reload
- **WHEN** the player turns snapping off, on and off again with the "Snap" button, and the page
  is reloaded
- **THEN** `localStorage["wargaming.snap"]` is exactly `false`, then `true`, then `false`
- **AND** after the reload the "Snap" button is not pressed

#### Scenario: [snap.storage#garbage] Unrecognised saved value
- **GIVEN** the saved snap text is `"false"` (with the quotes), and, separately, `0`
- **WHEN** the app loads
- **THEN** each time the "Snap" button is pressed

## MODIFIED Requirements

### Requirement: [drag.move] Left-dragging a stand moves it
Outside measure and terrain modes, pressing the left mouse button on a stand without Alt and
moving the pointer SHALL drag the selected units (with Alt, see `drag.alt`). If the stand's unit
was not selected, it first becomes the only selected unit or, with Shift held, is added to them.
The units slide as one group so the table point grabbed stays under the pointer. Releasing
applies exactly one `units.move` naming every selected unit, leaving them
where they are drawn (`snap.release`).

#### Scenario: [drag.move#centre] Drag from the centre
- **GIVEN** a new game and the default view
- **WHEN** the left button is pressed over the stand's centre, the pointer moves to the screen
  point over table point (300, 0) and the button is released
- **THEN** exactly one `units.move` command naming the game's unit is applied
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
- **THEN** exactly one `units.move` command is applied and the stand is centred in the game
  state at (150, 50) within 2 mm

#### Scenario: [drag.move#selects] Dragging an unselected stand selects only it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** only `A`'s unit is selected
- **AND** exactly one `units.move` command naming `A`'s unit is applied, `A` is centred at
  (100, 100) within 2 mm, and `B` is still at (-200, 0)

#### Scenario: [drag.move#group] Dragging the selection moves it as one group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), both units selected
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 100)
- **THEN** exactly one `units.move` command naming both units is applied
- **AND** `A` is centred at (100, 100) and `B` at (-100, 100), each within 2 mm, and both units
  stay selected

#### Scenario: [drag.move#shift-adds] Shift-dragging an unselected stand adds it
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) and `B` at
  (-200, 0), and `B`'s unit selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (0, 100)
- **THEN** both units are selected, and one `units.move` command naming both is applied
- **AND** `A` is centred at (0, 100) and `B` at (-200, 100), each within 2 mm

#### Scenario: [drag.move#regiment] Dragging any stand moves the whole regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is left-dragged from its centre to the screen point over table point
  (125, -25) and released
- **THEN** one `units.move` is applied and `S1` is at (100, 0) and `S7` at (100, -50), each
  within 2 mm

### Requirement: [drag.contact] A dragged stand passes over stands but never ends on one
While dragging, the selection SHALL be drawn where the move command from the drag's start to
the pointer's target would leave it: at the target if that is free, even past other stands;
otherwise at the free point on that line closest to the target, short of the stand there. From there, the drop may snap into contact (`snap.contact`).

#### Scenario: [drag.contact#rest] Short of the stand under the pointer
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0)
  and released there
- **THEN** while the button is held, `A` is drawn centred at (75, 0) within 1 mm, not
  overlapping `B`
- **AND** after release, one `units.move` command is applied and the game state has `A`
  centred at (75, 0) within 1 mm, not overlapping `B`

#### Scenario: [drag.contact#jump] Lifted over a stand to free table
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0),
  then on to the one over (200, 0), and released
- **THEN** `A` is drawn at (75, 0) within 1 mm while the pointer is over (100, 0), then at
  (200, 0) within 2 mm
- **AND** after release the game state has `A` centred at (200, 0) within 2 mm

#### Scenario: [drag.contact#through] Over one stand, short of the next
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and round
  stands 25 mm across, `B` at (100, 0) and `C` at (200, 0)
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (200, 0)
  and released
- **THEN** while the button is held `A` is drawn centred at (175, 0) within 1 mm
- **AND** after release the game state has `A` centred at (175, 0) within 1 mm, not
  overlapping `C`

### Requirement: [drag.straight] Shift keeps a drag on the facing line
While Shift is held during a drag that moves stands, the group SHALL move only along the line
through the grabbed stand's start centre in its unit's facing (`state.unit-centre`), or, for an
Alt-drag, the stand's own facing, forward or back: to the pointer's target projected onto that
line, shortened along it to keep every stand on the table, then stopped short of other stands
(`drag.contact`) and snapped along the line (`snap.straight`). Shift is read live. Release applies the drawn offset.

#### Scenario: [drag.straight#ahead] Straight ahead
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (40, 200)
- **THEN** before release the stand is drawn at x 0 and y 200 within 2 mm
- **AND** after release exactly one `units.move` is applied and the stand is at x 0 and y 200
  within 2 mm in the game state

#### Scenario: [drag.straight#back] Straight back
- **GIVEN** a new game and the default view
- **WHEN** the stand is left-dragged with Shift held from its centre to the screen point over
  table point (-30, -100) and the button is still held
- **THEN** the stand is drawn at x 0 and y -100 within 2 mm

#### Scenario: [drag.straight#turned] Along a turned facing
- **GIVEN** the default view of a game with one 25 × 25 mm rect stand at (0, 0) facing 450
- **WHEN** it is left-dragged with Shift held from its centre to the screen point over table
  point (100, 0) and the button is still held
- **THEN** the stand is drawn centred at (50, 50) within 2 mm, and its centre's x and y differ
  by at most 1 mm

#### Scenario: [drag.straight#live] Pressing and releasing Shift mid-drag
- **GIVEN** a new game in the default view, and the stand being dragged from its centre without
  Shift, with the pointer over table point (40, 200)
- **WHEN** Shift is pressed, and then released, without the pointer moving
- **THEN** the stand is drawn at (40, 200), then at (0, 200), then at (40, 200) again, each
  within 2 mm
- **AND** no command has been applied

#### Scenario: [drag.straight#edge] Stopping on the line at the table edge
- **GIVEN** the default view of a game with one round stand 25 mm across at (850, 0) facing 450
- **WHEN** it is left-dragged with Shift held from its centre to the screen point over table
  plane point (950, 100), beyond the table, and the button is still held
- **THEN** the stand is drawn centred at (902, 52) within 1 mm, not slid along the edge
- **AND** the move label in Inches reads `2.9"` (73.5 mm)

#### Scenario: [drag.straight#contact] Short of a stand on the line
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) facing 0 and
  a round stand `B` 25 mm across at (0, 100)
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (20, 100) and the button is still held
- **THEN** `A` is drawn centred at (0, 75) within 1 mm

#### Scenario: [drag.straight#group] The grabbed unit's facing moves the group
- **GIVEN** the default view of a game with 25 × 25 mm rect stands `A` at (0, 0) facing 0 and
  `B` at (-200, 0) facing 900, in two units, both selected
- **WHEN** `A` is left-dragged with Shift held from its centre to the screen point over table
  point (50, 100) and released
- **THEN** exactly one `units.move` naming both units is applied
- **AND** `A` is at (0, 100) and `B` at (-200, 100), each within 2 mm

#### Scenario: [drag.straight#unit-facing] A skirmish unit moves along its unit's facing
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  facing 0 (first in the unit) and `B` at (50, 0) facing 900
- **WHEN** `B` is left-dragged with Shift held from its centre to the screen point over table
  point (150, 30) and the button is still held
- **THEN** `A` is drawn at (0, 30) and `B` at (50, 30), each within 2 mm

#### Scenario: [drag.straight#stand] An Alt-dragged stand moves along its own facing
- **GIVEN** the unit of `drag.straight#unit-facing`, with nothing selected
- **WHEN** `B` is left-dragged with Alt and Shift held from its centre to the screen point over
  table point (150, 30) and released
- **THEN** exactly one `stand.move` for `B` is applied, `B` is at (150, 0) within 2 mm, and `A`
  is still at (0, 0)

### Requirement: [drag.distance] The distance moved is shown while dragging
While ghosts are shown (`drag.ghost`), a move line SHALL be drawn on the table from the grabbed
stand's ghost centre to its drawn centre, and a move label next to the grabbed stand, anchored
at its drawn centre, SHALL read the line's length in the chosen units (`measure.format`). The
length is how far the move command would move the grabbed stand's centre, so a move stopped short by the table edge or
by another stand reads short.

#### Scenario: [drag.distance#label] Distance in inches
- **GIVEN** a new game in the close view (focus (0, 0), distance 500 mm, yaw 0°, pitch 0°),
  units Inches
- **WHEN** the stand is left-dragged from its centre to the screen point over table point
  (60, 80) and the button is still held
- **THEN** the move line runs from (0, 0) to (60, 80), each end within 1 mm
- **AND** the move label reads `3.9"` and is anchored at (60, 80) within 1 mm

#### Scenario: [drag.distance#short] Stopped short of a stand, in centimetres
- **GIVEN** the default view of a game with a 25 × 25 mm rect stand `A` at (0, 0) and a round
  stand `B` 25 mm across at (100, 0), units Centimetres
- **WHEN** `A` is left-dragged from its centre to the screen point over table point (100, 0)
  and the button is still held
- **THEN** the move line runs from (0, 0) to (75, 0), each end within 1 mm, and the move label
  reads `7.5 cm`

#### Scenario: [drag.distance#edge] Stopped by the table edge
- **GIVEN** a new game and the default view, units Inches
- **WHEN** the stand is left-dragged from its centre to the screen point over table plane point
  (950, 0), beyond the table, and the button is still held
- **THEN** the move label reads `35.5"` (902 mm)
