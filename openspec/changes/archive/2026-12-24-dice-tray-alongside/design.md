# Design

## Context

Builds on `dice` and `triumph-setup`, which put the tray west of the table, both archived. `trayRect` and
the cell constants in `logic/dice-tray.ts` are the only source of the tray's place: the mesh, the resting
and tumbling dice, `lookAtTray` and `clampFocus` all follow from them.

## Goals / Non-Goals

**Goals:**
- Bring the dice closer to the table.

**Non-Goals:**
- Moving the tray to another edge, or making it follow the camera.

## Decisions

### 1. Swap width and depth, and lay the cells out again (`dice.tray`)

- The tray is 200 × 300 mm and its centre 30 + 100 = 130 mm from the edge. It is shorter than the smallest
  table's west edge (610 mm), so it never sticks out past a corner.
- 5 columns × 10 rows of 28 mm cells still hold the 50 dice a roll can have, with the same margins to the
  rim as before.
- Dice still tumble in from the south rim, which now is the short side.
- *Alternatives:* rotating the whole group, dice included (rejected: Scatter arrows must keep their table
  heading, and rows would no longer read west to east from the south); a smaller gap (rejected: the
  orientation alone fixes the distance).

This replaces the tray's size in `docs/architecture.md`.

## Risks / Trade-offs

- **"Look at dice" now fits the tray's depth to the view's height**, so dice look a little smaller there.

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Roll 12 dice: the tray's long side runs along the table's west edge, and the dice rest in rows of 5, 5 and 2.
