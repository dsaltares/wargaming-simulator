# Proposal

## Why

The dice tray lies with its short side against the table's west edge, so it reaches 330 mm away from
the table. Its far end, where the first dice land, is too far from the game.

## What Changes

- **The tray turns 90°.** Its long side runs along the west edge: 200 mm wide and 300 mm deep. It keeps
  its 30 mm gap and stays centred on the edge, so it reaches 230 mm away from the table.
- **The dice fill it in rows of 5**, not 10, still from the north-west corner, 28 mm apart.
- **What depends on the tray follows it**: the west limit of the camera's focus and "Look at dice".

## Out of scope

- The tray's size, gap, look and side of the table.
- How dice tumble, their size, and the direction a Scatter arrow points.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dice`: the tray's orientation, the cells the dice rest in, and the centre "Look at dice" frames.
- `camera`: the west limit of the focus.
- `table-setup`: where the tray is after the table's size changes.

## Impact

- `packages/app`: `logic/dice-tray.ts` and its tests. Nothing in `packages/core`, no new libraries, and
  saved games are unaffected.
