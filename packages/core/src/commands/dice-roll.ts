import { z } from "zod";
import { DieSchema, TargetSchema } from "#/model/dice.ts";
import type { GameState } from "#/model/game-state.ts";
import type { CommandResult } from "./command-result.ts";

export const SeedSchema = z.int().min(0).max(4294967295);

// req: dice.commands
/** Roll dice: the dice with their drawn faces, the target, and the seed shaping the tumble. */
export const DiceRollSchema = z.strictObject({
  type: z.literal("dice.roll"),
  args: z.strictObject({
    dice: z.array(DieSchema).min(1).max(50),
    target: TargetSchema,
    seed: SeedSchema,
  }),
});
export type DiceRoll = z.infer<typeof DiceRollSchema>;

// req: dice.roll
export function apply(state: GameState, args: DiceRoll["args"]): CommandResult {
  const { dice, target } = args;
  return { ok: true, state: { ...state, rolls: [...state.rolls, { dice, target, reroll: null }] } };
}
