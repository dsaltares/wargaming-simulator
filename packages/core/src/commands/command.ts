import { z } from "zod";
import { StandMoveSchema } from "./stand-move.ts";
import { StandRotateSchema } from "./stand-rotate.ts";
import { StandsMoveSchema } from "./stands-move.ts";
import { StandsRemoveSchema } from "./stands-remove.ts";
import { UnitAddSchema } from "./unit-add.ts";

// req: state.command-model
// One entry per command type, tagged by `type` (`<entity>.<verb>`).
export const CommandSchema = z.discriminatedUnion("type", [
  StandMoveSchema,
  StandRotateSchema,
  StandsMoveSchema,
  StandsRemoveSchema,
  UnitAddSchema,
]);
export type Command = z.infer<typeof CommandSchema>;
export type CommandType = Command["type"];
export type CommandArgs<T extends CommandType> = Extract<Command, { type: T }>["args"];
