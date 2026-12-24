import type { Command } from "./commands/command.ts";
import type { CommandResult } from "./commands/command-result.ts";
import * as diceReroll from "./commands/dice-reroll.ts";
import * as diceRoll from "./commands/dice-roll.ts";
import * as looseAdd from "./commands/loose-add.ts";
import * as looseMove from "./commands/loose-move.ts";
import * as looseRemove from "./commands/loose-remove.ts";
import * as looseSetNumber from "./commands/loose-set-number.ts";
import * as playersSet from "./commands/players-set.ts";
import * as standMove from "./commands/stand-move.ts";
import * as standRotate from "./commands/stand-rotate.ts";
import * as standSetWounds from "./commands/stand-set-wounds.ts";
import * as standsMove from "./commands/stands-move.ts";
import * as standsRemove from "./commands/stands-remove.ts";
import * as tablePaste from "./commands/table-paste.ts";
import * as tableSetMat from "./commands/table-set-mat.ts";
import * as tableSetup from "./commands/table-setup.ts";
import * as terrainAdd from "./commands/terrain-add.ts";
import * as terrainMove from "./commands/terrain-move.ts";
import * as terrainRemove from "./commands/terrain-remove.ts";
import * as terrainResize from "./commands/terrain-resize.ts";
import * as terrainRotate from "./commands/terrain-rotate.ts";
import * as terrainSet from "./commands/terrain-set.ts";
import * as tokensClear from "./commands/tokens-clear.ts";
import * as unitAdd from "./commands/unit-add.ts";
import * as unitFormation from "./commands/unit-formation.ts";
import * as unitGroup from "./commands/unit-group.ts";
import * as unitReform from "./commands/unit-reform.ts";
import * as unitRename from "./commands/unit-rename.ts";
import * as unitRotate from "./commands/unit-rotate.ts";
import * as unitSetToken from "./commands/unit-set-token.ts";
import * as unitSwap from "./commands/unit-swap.ts";
import * as unitUngroup from "./commands/unit-ungroup.ts";
import * as unitsMove from "./commands/units-move.ts";
import * as unitsRemove from "./commands/units-remove.ts";
import * as unitsSetPlayer from "./commands/units-set-player.ts";
import * as unitsTurn from "./commands/units-turn.ts";
import * as unitsWheel from "./commands/units-wheel.ts";
import type { GameState } from "./model/game-state.ts";
import * as armyDiscard from "./triumph/army-discard.ts";
import * as armyImport from "./triumph/army-import.ts";
import * as armyPlace from "./triumph/army-place.ts";
import * as armySetPlace from "./triumph/army-set-place.ts";
import * as armyTakeOff from "./triumph/army-take-off.ts";
import * as battleSet from "./triumph/battle-set.ts";
import { withGarrisonsFollowing } from "./triumph/garrison-follow.ts";
import * as standSetGeneral from "./triumph/stand-set-general.ts";

type UnitCommand = Extract<Command, { type: `unit.${string}` | `units.${string}` }>;
type ArmyCommand = Extract<Command, { type: `army.${string}` }>;

// req: army.garrison-follow
const CAMP_TAKERS = new Set<Command["type"]>([
  "units.remove",
  "stands.remove",
  "units.set-player",
  "army.take-off",
  "army.import",
]);

// req: state.commands
/**
 * Applies a command to a state. Pure: it never modifies `state`, returns new objects that share
 * unchanged parts, and never generates IDs or randomness, so every peer computes the same result.
 */
export function applyCommand(state: GameState, command: Command): CommandResult {
  const result = applyAnyCommand(state, command);
  return result.ok && CAMP_TAKERS.has(command.type)
    ? { ok: true, state: withGarrisonsFollowing(result.state) }
    : result;
}

function applyAnyCommand(state: GameState, command: Command): CommandResult {
  switch (command.type) {
    case "stand.move":
      return standMove.apply(state, command.args);
    case "stand.rotate":
      return standRotate.apply(state, command.args);
    case "stands.move":
      return standsMove.apply(state, command.args);
    case "stands.remove":
      return standsRemove.apply(state, command.args);
    case "dice.roll":
      return diceRoll.apply(state, command.args);
    case "dice.reroll":
      return diceReroll.apply(state, command.args);
    case "table.set-mat":
      return tableSetMat.apply(state, command.args);
    case "table.setup":
      return tableSetup.apply(state, command.args);
    case "table.paste":
      return tablePaste.apply(state, command.args);
    case "terrain.add":
      return terrainAdd.apply(state, command.args);
    case "terrain.move":
      return terrainMove.apply(state, command.args);
    case "terrain.rotate":
      return terrainRotate.apply(state, command.args);
    case "terrain.resize":
      return terrainResize.apply(state, command.args);
    case "terrain.remove":
      return terrainRemove.apply(state, command.args);
    case "terrain.set":
      return terrainSet.apply(state, command.args);
    case "stand.set-wounds":
      return standSetWounds.apply(state, command.args);
    case "tokens.clear":
      return tokensClear.apply(state, command.args);
    case "loose.add":
      return looseAdd.apply(state, command.args);
    case "loose.move":
      return looseMove.apply(state, command.args);
    case "loose.set-number":
      return looseSetNumber.apply(state, command.args);
    case "loose.remove":
      return looseRemove.apply(state, command.args);
    case "stand.set-general":
      return standSetGeneral.apply(state, command.args);
    case "players.set":
      return playersSet.apply(state, command.args);
    case "battle.set":
      return battleSet.apply(state, command.args);
    case "army.import":
    case "army.place":
    case "army.take-off":
    case "army.set-place":
    case "army.discard":
      return applyArmyCommand(state, command);
    default:
      return applyUnitCommand(state, command);
  }
}

function applyArmyCommand(state: GameState, command: ArmyCommand): CommandResult {
  switch (command.type) {
    case "army.import":
      return armyImport.apply(state, command.args);
    case "army.place":
      return armyPlace.apply(state, command.args);
    case "army.take-off":
      return armyTakeOff.apply(state, command.args);
    case "army.set-place":
      return armySetPlace.apply(state, command.args);
    case "army.discard":
      return armyDiscard.apply(state, command.args);
  }
}

function applyUnitCommand(state: GameState, command: UnitCommand): CommandResult {
  switch (command.type) {
    case "unit.add":
      return unitAdd.apply(state, command.args);
    case "units.remove":
      return unitsRemove.apply(state, command.args);
    case "unit.rename":
      return unitRename.apply(state, command.args);
    case "unit.ungroup":
      return unitUngroup.apply(state, command.args);
    case "units.move":
      return unitsMove.apply(state, command.args);
    case "unit.rotate":
      return unitRotate.apply(state, command.args);
    case "units.wheel":
      return unitsWheel.apply(state, command.args);
    case "units.turn":
      return unitsTurn.apply(state, command.args);
    case "unit.group":
      return unitGroup.apply(state, command.args);
    case "unit.formation":
      return unitFormation.apply(state, command.args);
    case "unit.reform":
      return unitReform.apply(state, command.args);
    case "unit.swap":
      return unitSwap.apply(state, command.args);
    case "unit.set-token":
      return unitSetToken.apply(state, command.args);
    case "units.set-player":
      return unitsSetPlayer.apply(state, command.args);
  }
}
