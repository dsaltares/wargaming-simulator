import { z } from "zod";
import type { GameState } from "#/model/game-state.ts";
import { MatSchema } from "#/model/mat.ts";
import type { CommandResult } from "./command-result.ts";

// req: state.set-mat
export const TableSetMatSchema = z.strictObject({
  type: z.literal("table.set-mat"),
  args: z.strictObject({ mat: MatSchema }),
});
export type TableSetMat = z.infer<typeof TableSetMatSchema>;

// req: state.set-mat
export function apply(state: GameState, { mat }: TableSetMat["args"]): CommandResult {
  return { ok: true, state: { ...state, table: { ...state.table, mat } } };
}
