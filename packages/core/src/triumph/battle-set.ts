import { z } from "zod";
import type { CommandResult } from "#/commands/command-result.ts";
import type { GameState } from "#/model/game-state.ts";
import { BattleSchema } from "#/triumph/battle.ts";

// req: battle.command
export const BattleSetSchema = z.strictObject({
  type: z.literal("battle.set"),
  args: z.strictObject({ battle: BattleSchema }),
});
export type BattleSet = z.infer<typeof BattleSetSchema>;

// req: battle.command
export function apply(state: GameState, { battle }: BattleSet["args"]): CommandResult {
  return { ok: true, state: { ...state, battle } };
}
