import { z } from "zod";
import { ArmyDiscardSchema } from "#/triumph/army-discard.ts";
import { ArmyImportSchema } from "#/triumph/army-import.ts";
import { ArmyPlaceSchema } from "#/triumph/army-place.ts";
import { ArmySetPlaceSchema } from "#/triumph/army-set-place.ts";
import { ArmyTakeOffSchema } from "#/triumph/army-take-off.ts";
import { BattleSetSchema } from "#/triumph/battle-set.ts";
import { StandSetGeneralSchema } from "#/triumph/stand-set-general.ts";
import { DiceRerollSchema } from "./dice-reroll.ts";
import { DiceRollSchema } from "./dice-roll.ts";
import { LooseAddSchema } from "./loose-add.ts";
import { LooseMoveSchema } from "./loose-move.ts";
import { LooseRemoveSchema } from "./loose-remove.ts";
import { LooseSetNumberSchema } from "./loose-set-number.ts";
import { PlayersSetSchema } from "./players-set.ts";
import { StandMoveSchema } from "./stand-move.ts";
import { StandRotateSchema } from "./stand-rotate.ts";
import { StandSetWoundsSchema } from "./stand-set-wounds.ts";
import { StandsMoveSchema } from "./stands-move.ts";
import { StandsRemoveSchema } from "./stands-remove.ts";
import { TablePasteSchema } from "./table-paste.ts";
import { TableSetMatSchema } from "./table-set-mat.ts";
import { TableSetupSchema } from "./table-setup.ts";
import { TerrainAddSchema } from "./terrain-add.ts";
import { TerrainMoveSchema } from "./terrain-move.ts";
import { TerrainRemoveSchema } from "./terrain-remove.ts";
import { TerrainResizeSchema } from "./terrain-resize.ts";
import { TerrainRotateSchema } from "./terrain-rotate.ts";
import { TerrainSetSchema } from "./terrain-set.ts";
import { TokensClearSchema } from "./tokens-clear.ts";
import { UnitAddSchema } from "./unit-add.ts";
import { UnitFormationSchema } from "./unit-formation.ts";
import { UnitGroupSchema } from "./unit-group.ts";
import { UnitReformSchema } from "./unit-reform.ts";
import { UnitRenameSchema } from "./unit-rename.ts";
import { UnitRotateSchema } from "./unit-rotate.ts";
import { UnitSetTokenSchema } from "./unit-set-token.ts";
import { UnitSwapSchema } from "./unit-swap.ts";
import { UnitUngroupSchema } from "./unit-ungroup.ts";
import { UnitsMoveSchema } from "./units-move.ts";
import { UnitsRemoveSchema } from "./units-remove.ts";
import { UnitsSetPlayerSchema } from "./units-set-player.ts";
import { UnitsTurnSchema } from "./units-turn.ts";
import { UnitsWheelSchema } from "./units-wheel.ts";

// req: state.command-model
// One entry per command type, tagged by `type` (`<entity>.<verb>`).
export const CommandSchema = z.discriminatedUnion("type", [
  StandMoveSchema,
  StandRotateSchema,
  StandsMoveSchema,
  StandsRemoveSchema,
  UnitAddSchema,
  UnitsRemoveSchema,
  UnitRenameSchema,
  UnitUngroupSchema,
  UnitsMoveSchema,
  UnitRotateSchema,
  UnitsWheelSchema,
  UnitsTurnSchema,
  UnitGroupSchema,
  UnitFormationSchema,
  UnitReformSchema,
  UnitSwapSchema,
  DiceRollSchema,
  DiceRerollSchema,
  TableSetMatSchema,
  TableSetupSchema,
  TablePasteSchema,
  TerrainAddSchema,
  TerrainMoveSchema,
  TerrainRotateSchema,
  TerrainResizeSchema,
  TerrainRemoveSchema,
  TerrainSetSchema,
  UnitSetTokenSchema,
  StandSetWoundsSchema,
  TokensClearSchema,
  LooseAddSchema,
  LooseMoveSchema,
  LooseSetNumberSchema,
  LooseRemoveSchema,
  StandSetGeneralSchema,
  PlayersSetSchema,
  UnitsSetPlayerSchema,
  BattleSetSchema,
  ArmyImportSchema,
  ArmyPlaceSchema,
  ArmyTakeOffSchema,
  ArmySetPlaceSchema,
  ArmyDiscardSchema,
]);
export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command["type"];
export type CommandArgs<T extends CommandType> = Extract<Command, { type: T }>["args"];
