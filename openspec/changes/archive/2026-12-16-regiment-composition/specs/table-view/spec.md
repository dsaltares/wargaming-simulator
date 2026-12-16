## ADDED Requirements

### Requirement: [drag.swap] Alt-dragging a regiment's stand onto another swaps them
When the only stand being Alt-dragged (`drag.alt`) is held in close order, it SHALL be drawn
under the pointer, keeping the grabbed point, and any other stand of its unit under the pointer
is drawn with a swap-target outline. Releasing over such a stand applies exactly one
`unit.swap` of the two (`state.swap`). Releasing anywhere else, or Escape, applies no command
and the stand is drawn in its slot again. The selection stays the dragged stand.

#### Scenario: [drag.swap#swap] Swap two stands of a regiment
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over table
  point (25, -25) (the centre of `S5`)
- **THEN** before release `S1` is drawn at (25, -25) within 2 mm and `S5` has a swap-target
  outline, and no other stand has one
- **AND** after release exactly one `unit.swap` of `S1` and `S5` is applied, `S1` is at
  (25, -25), `S5` at (0, 0), no stand has a swap-target outline, and the selection is the stand
  `S1`

#### Scenario: [drag.swap#escape] Escape cancels a swap
- **GIVEN** the drag of `drag.swap#swap` before release
- **WHEN** Escape is pressed, then the button is released
- **THEN** no command is applied, `S1` is drawn at (0, 0) and no stand has a swap-target
  outline

#### Scenario: [drag.swap#other-unit] Dropping on another unit's stand
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout` and a
  one-stand unit whose 25 × 25 mm rect stand `B` is at (200, 0)
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over (200, 0)
  and released
- **THEN** `B` has no swap-target outline during the drag, and no command is applied

## MODIFIED Requirements

### Requirement: [drag.alt] Alt-dragging moves single stands
With Alt held, left-dragging a stand SHALL drag the selected stands: if the stand was not
selected, it first becomes the only selected stand or, with Shift held, is added to them. If
any selected stand is held in close order (`state.close-order`), no stand moves: one such stand
alone may swap places (`drag.swap`), and otherwise no command is applied. Else releasing
applies exactly one command: `stand.move` with the final position for one stand, else
`stands.move` with every selected stand.

#### Scenario: [drag.alt#stand] Alt-dragging moves one skirmish stand
- **GIVEN** the default view of a game with a skirmish unit of round 25 mm stands `A` at (0, 0)
  and `B` at (50, 0), with the unit selected
- **WHEN** `A` is left-dragged with Alt held from its centre to the screen point over table
  point (0, 100) and released
- **THEN** exactly one `stand.move` command for `A` is applied, `A` is at (0, 100) within 2 mm
  and `B` is still at (50, 0)
- **AND** the selection is the stand `A`

#### Scenario: [drag.alt#close-order] Alt-dragging a regiment's stand moves nothing
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`
- **WHEN** `S5` is left-dragged with Alt held from its centre to the screen point over table
  point (300, 0) and released
- **THEN** no command is applied, `S5` is drawn in its slot after release, and the selection is
  the stand `S5`

#### Scenario: [drag.alt#close-order-several] Several regiment stands don't swap
- **GIVEN** the default view of the 7-stand regiment of `state.close-order#layout`, with the
  stands `S1` and `S2` selected
- **WHEN** `S1` is left-dragged with Alt held from its centre to the screen point over the
  centre of `S5` and released
- **THEN** no stand is drawn away from its slot during the drag, no stand has a swap-target
  outline, and no command is applied
