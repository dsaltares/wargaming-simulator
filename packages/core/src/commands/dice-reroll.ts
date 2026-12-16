import { z } from "zod";
import { type Die, FaceSchema, RerollWhichSchema, rerollIndices } from "#/model/dice.ts";
import type { GameState } from "#/model/game-state.ts";
import { type CommandResult, commandError } from "./command-result.ts";
import { SeedSchema } from "./dice-roll.ts";

// req: dice.commands
/** Reroll the latest roll's failed or successful D6s: their new faces in ascending position. */
export const DiceRerollSchema = z.strictObject({
  type: z.literal("dice.reroll"),
  args: z.strictObject({
    which: RerollWhichSchema,
    faces: z.array(FaceSchema),
    seed: SeedSchema,
  }),
});
export type DiceReroll = z.infer<typeof DiceRerollSchema>;

// req: dice.reroll
export function apply(state: GameState, args: DiceReroll["args"]): CommandResult {
  const { which, faces } = args;
  const latest = state.rolls.at(-1);
  if (latest === undefined) {
    return commandError("no-roll", "There is no roll to reroll");
  }
  if (latest.target === null) {
    return commandError("no-target", "The latest roll has no target");
  }
  const indices = rerollIndices(latest, which);
  if (indices.length === 0) {
    return commandError("nothing-to-reroll", `The latest roll has no ${which} D6s`);
  }
  if (faces.length !== indices.length) {
    return commandError(
      "reroll-mismatch",
      `${indices.length} dice to reroll but ${faces.length} faces`,
    );
  }
  const dice = latest.dice.map((die, index): Die => {
    const face = faces[indices.indexOf(index)];
    return face === undefined ? die : { ...die, face };
  });
  const roll = { dice, target: latest.target, reroll: { which, indices } };
  return { ok: true, state: { ...state, rolls: [...state.rolls, roll] } };
}
