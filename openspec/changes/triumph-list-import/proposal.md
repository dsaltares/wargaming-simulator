# Proposal

## Why

A Triumph! player builds their army in [Triumph! Army Builder](https://github.com/dsaltares/triumph-army-builder),
which can now copy a list as JSON for this simulator. Today they would still have to add the same army
again by hand, stand by stand, and nothing remembers the stands that aren't on the table. This change
takes the list from the builder to the table: import it, deploy from it, and keep track of every stand.

## What Changes

- **"Import list…" next to Faction,** in the "Set up battle" wizard and in the "Players" dialog. The
  player pastes the builder's JSON. It sets their faction and gives them the whole army in reserve.
  Choosing only a faction still works, and so does adding units by hand.
- **Importing again replaces the army.** The dialog first says what it replaces, stands on the table
  included. One undo brings them back.
- **An "Armies" panel** lists each player's stands that are off the table: in reserve, set aside, or
  garrisoning a camp, with their points.
- **Deploying from the reserve.** Choose how many stands of each kind and click "Place". They land in a
  row in the player's zone, as "Add unit" places them. The "Deployment" card gets "Place troops…".
- **"Place as…"** deploys stands as another troop type, for Deployment Dismounting. The stand is worth
  the dearer of the two.
- **Flank marches** are the stands left in reserve. They can be placed at any time.
- **Setting aside** a stand takes it out of the battle without losing it, for Supporting Bowmen.
- **Garrisons.** A stand from the reserve can garrison the player's camp, which then shows a
  "Garrisoned" token.
- **Taking stands off the table again.** While the "Deployment" card shows, Delete puts an imported
  army's stands back in reserve. "Take off the table" in the "Edit" menu does so at any time.
- **The camp follows the list:** "Add camp…" starts at the kind the list has, and the card says when it
  has No Camp, a Standard Wagon or a pack train.
- **Triumph! gets its own tokens:** Supported, Screened, Garrisoned and Moved, instead of the twelve
  generic ones and Wounds. Games that already have those still show them.

## Out of scope

- **Casualties, lost points and victory.** They are the next change, `triumph-casualties`: Delete after
  the deployment will count a stand as lost, the panel will show each player's lost points out of 16,
  and it will say when a player meets the victory condition. Until then Delete works as it does today.
- Changing a stand's type on the table: Mid-Battle Dismounting, Mobile Infantry, masquerade stands.
- Checking a list, a placement, a garrison or a battle card against the rules.
- Bases that battle cards make square.
- Fantasy Triumph! lists, files and links. The builder copies text, so the simulator takes text.
- Choosing a rating by the list's year. A faction with several ratings still asks.
- Hiding a reserve from the other player.

## Capabilities

### New Capabilities

- `triumph-armies`: a player's army as imported from a list, the stands that are off the table and why,
  the commands that move them, the import dialog and the "Armies" panel.

### Modified Capabilities

- `triumph-troops`: what a stand's troop remembers of its list.
- `triumph-setup`: what "Add camp…" starts at.
- `game-state`: the armies and their commands.
- `game-packs`: each pack's tokens, and the Triumph! menus.
- `tokens`: four new kinds, and which ones the panel shows.

## Impact

- `packages/core`: one optional state field, five commands and four token kinds. Files from before this
  change load unchanged.
- `packages/app`: a dialog, a panel, and buttons in the wizard, the "Players" dialog and the
  "Deployment" card. No new libraries.
- Builds on `triumph-setup`, which is being built. This change is broken down after that one is archived.
