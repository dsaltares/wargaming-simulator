# Proposal

## Why

At a shared table the roller's browser draws the dice and tells the server what they show, so a modified page could
send any faces it likes. Two people who don't know each other have to be able to trust the dice.

## What Changes

- **The server draws every roll and reroll at a shared table**: those of the Dice panel, the "Terrain card" dialog and
  the "Set up battle" wizard. The browser only asks, for example, for "3 D6 against 4+" or "reroll the failed ones".
- **Faces chosen by a browser are refused.**
- **The same request is never drawn twice**, so a lost connection can't be used to get another result.
- **Rolls wait for the server**, unlike every other change. Until the dice arrive, the buttons that roll, "Undo" and
  "Redo" are off; after a second it reads "Rolling…". Everything else at the table still works.
- **A reroll is of the roll one saw.** If someone else rolled first, nothing is rerolled, and a message says so.

Solo play at `/play` still draws in the browser, and needs no server. Games from before this change go on as they are.

## Out of scope

- Random choices that aren't dice: "Pick for me" and the terrain layout are still drawn in the browser.
- Showing who rolled. The server stores it already.
- Proof of fairness for the players, such as published seeds. They trust the server.
- Limiting who may undo a roll: anyone can undo anything, dice included (`docs/roadmap.md`, "Decided").
- Sharing the wizard between both players: `shared-setup`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `shared-table`: the server draws the dice, what the table does meanwhile, and rerolls of a roll that has changed. One's
  own changes still show at once, except rolls.
- `dice`: where results are drawn from.

## Impact

- `packages/core`: what a browser may send becomes its own type, and drawing dice moves here from `app`.
- `packages/server`: draws the dice and refuses dice commands. No migration and no new dependency.
- `packages/app`: rolling goes through the game store, which answers later at a shared table.
