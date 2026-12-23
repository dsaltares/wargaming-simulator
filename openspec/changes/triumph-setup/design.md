# Design

## Context

Builds on `docs/architecture.md` (players as seats, optional fields **absent, never `undefined`**, the
`triumph/` folders, the dice tray) and on `triumph-terrain-wizard`, whose wizard is a reducer in
`logic/triumph/terrain-wizard.ts` that takes ratings and topographies as plain data. What shapes this
change:

- Units can only be placed on a table that isn't behind a dialog, so deployment can't be a wizard step.
- Every stand is on the table, by core's rules. Troops held back don't exist until they are placed.
- `findFreeOffset` moves a new unit to the nearest free place, which may be outside its player's zone.

## Goals / Non-Goals

**Goals:**
- The deployment order as pure data, tested without the app.
- The game remembers who has the advantage, for turn tracking later.

**Non-Goals:**
- Any check of what is on the table.

## Decisions

### 1. The progress is one field and one command (`battle.state`, `battle.command`, `battle.steps`)

- `core/src/triumph/battle.ts`: `BattleSchema`, `battleSteps(battle)`, `nextStep(battle)`,
  `stepSide(battle)` and `withLateCamp(battle)`. The schema's `superRefine` checks `step` against
  `battleSteps`. `core/src/triumph/battle-set.ts` is the command. `GameStateSchema` gets `battle` between
  `players` and `game`.
- It names sides (`a` far, `b` near, as deployment zones do) and not seats, so `players.set` can never
  leave it pointing at nobody.
- Every step is a command, so undo is the way back and the card needs no "Back". `done` keeps the
  advantage in the state.
- *Alternatives:* view state (rejected by the user: a reload would lose it); a command per action, such as
  `battle.next` (rejected: four commands for one small value); the step as a number (rejected: its meaning
  would change with `lateCamps`).

### 2. The wizard is extended, not copied (`tgen.*`, `pack.table-menu`)

- `terrain-wizard.ts` gets the two players' names and factions as its input. A new
  `logic/triumph/army-fields.ts` turns an army list into its three fields: fixed, a choice, or typed.
  `shell/triumph/faction-field.tsx` is reused as it is.
- `terrain-wizard-dialog.tsx` keeps its file name and only changes its title.
- A list with several entries starts at "Choose…" and not at its first entry: 112 lists have one, and a
  preselected rating is easily missed.
- "Place terrain" applies `battle.set` before `terrain.set`, so one undo takes back the terrain, as
  `tgen.place#one-step` says. *Alternative:* one command for both (rejected: `terrain.set` is general).
- Terrain mode is off afterwards, because the next thing to do is to place units.

### 3. The card (`battle.card`, `battle.text`, `battle.advance`, `battle.add`)

- `logic/triumph/deployment-text.ts` gives the heading and lines for a state. `shell/triumph/`
  `deployment-card.tsx` draws them in a `<section aria-label="Deployment">` at the top left of the 3D
  view's `relative` box, below the panels' column in stacking order. It isn't a panel: it takes no part in
  `panel-width-rule.ts` or in the space "Look at dice" leaves free.
- Both read the pack flag that shows the wizard's menu items, never `"triumph"`.
- "Add camp…" and "Add troops…" open the existing "Add unit" dialog with starting values.
- The texts are our own words for articles 27, 28 and 40, not the rulebook's.
- *Alternatives:* a fourth right-hand panel (rejected: at 480 px only one fits, and the card should stay
  up beside Dice); toasts (rejected: they go away).

### 4. Placing during deployment (`battle.place-troops`, `battle.place-camp`, `battle.place-aside`)

- `logic/triumph/deployment-place.ts` turns `troopRow` or `campRow` by 1800 for the far player and gives
  the target point and a predicate for "still in its place". `findFreeOffset` gets that predicate as an
  optional argument, tried first with it and then without. `add-troops.ts` chooses between this and the
  camera's focus.
- It follows the player chosen in the dialog, so that adding a unit for the other player also works.

### 5. The dice tray goes west (`dice.tray`, `camera.pan-bounds`)

- `trayRect` returns the centre (−W/2 − 180, 0), with the same 300 × 200 mm and the same 30 mm gap.
  `clampFocus` extends its west limit by 330 mm instead of its south one. The dice's cells, tumbling and
  "Look at dice" are relative to the tray and don't change.
- West and not east: panels cover the right of the view.
- *Alternatives:* turning the tray to 200 × 300 mm (rejected: smaller in "Look at dice", and every cell
  would change); following the camera (rejected by the user).

### 6. Order of work

The tray, the core field and command, and the new wizard step are independent. The card needs the core
part, placing needs it too, and the "New game" checkbox needs the wizard.

## Risks / Trade-offs

- **`triumph-terrain-wizard` isn't archived yet.** → This change modifies six of its requirements, so
  the spec gate passes, and this PR can merge, only after its archive. If that change's specs are edited
  while it is being built, the copies here must be brought up to date.
- **The "Set up the battle" checkbox starts checked.** Tests that create a Triumph! game through the
  dialog would get the wizard. → Their shared helper unchecks it.
- **The zones stay red and blue** whatever colours the players choose, so a green army may deploy in the
  red zone. → The card says "far" and "near". Zones in the players' colours can be a later change.
- **A guide without checks can be ignored.** → The user's choice: players know their rules, and house rules
  stay possible.
- **Players could go past a step by mistake.** → Undo goes back.

## Sources

Triumph! rules 4.4 (base edges), 16 (camp sizes), 20 to 22 (sequence and dice), 27 and 28 (centre
deployment, order and placing), 40 (flank march) and Appendix G (Pack Trains and Herds).

## How to run it

```sh
corepack enable && yarn install && yarn dev     # http://localhost:5173
```

Choose Game › New game, pick "Triumph!", leave "Set up the battle" checked and click "Create". Set
Player 1's Faction to "Alexandrian Macedonian", choose one of its invasion ratings, choose "Dry" for
Player 2, and roll through to "Card". Draw a card and click "Place terrain". The "Deployment" card names
the player who places a camp first: click "Add camp…", then "Add", and see it on that player's edge. Click
"Done", and go on with "Add troops…" until the card says who takes the first turn. Reload the page half
way: the card is still there.
