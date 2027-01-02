import { z } from "zod";
import { drawReroll, drawRoll, type RandomSource } from "#/dice-draw.ts";
import { DieKindSchema, RerollWhichSchema, rerollIndices, TargetSchema } from "#/model/dice.ts";
import type { GameState } from "#/model/game-state.ts";
import {
  type Change,
  ChangeIdSchema,
  CommandChangeSchema,
  RedoChangeSchema,
  UndoChangeSchema,
} from "./change.ts";
import type { Refusal } from "./shared-history.ts";
import { hashRolls, StateHashSchema } from "./state-hash.ts";

const DRAWN_COMMANDS: readonly string[] = ["dice.roll", "dice.reroll"];

// req: online.draw
const CommandRequestSchema = CommandChangeSchema.refine(
  ({ command }) => !DRAWN_COMMANDS.includes(command.type),
  { message: "Dice are drawn by the server", path: ["command", "type"] },
);

// req: online.draw
const RollRequestSchema = z.strictObject({
  id: ChangeIdSchema,
  type: z.literal("roll"),
  dice: z.array(DieKindSchema).min(1).max(50),
  target: TargetSchema,
});

// req: online.reroll
const RerollRequestSchema = z.strictObject({
  id: ChangeIdSchema,
  type: z.literal("reroll"),
  which: RerollWhichSchema,
  replaces: StateHashSchema,
});

// req: online.draw
export const ChangeRequestSchema = z.discriminatedUnion("type", [
  CommandRequestSchema,
  UndoChangeSchema,
  RedoChangeSchema,
  RollRequestSchema,
  RerollRequestSchema,
]);
export type ChangeRequest = z.infer<typeof ChangeRequestSchema>;
export type RollRequest = z.infer<typeof RollRequestSchema>;
export type RerollRequest = z.infer<typeof RerollRequestSchema>;

export type ChangeOfResult = { ok: true; change: Change } | { ok: false; refusal: Refusal };

// req: online.draw
/** The change a request makes on `state`, with its dice drawn from `random`, or why it is refused. */
export function changeOf(
  state: GameState,
  request: ChangeRequest,
  random: RandomSource,
): ChangeOfResult {
  switch (request.type) {
    case "roll":
      return rolled(request, random);
    case "reroll":
      return rerolled(state, request, random);
    default:
      return { ok: true, change: request };
  }
}

function rolled({ id, dice, target }: RollRequest, random: RandomSource): ChangeOfResult {
  const args = drawRoll(dice, target, random);
  return { ok: true, change: { id, type: "command", command: { type: "dice.roll", args } } };
}

// req: online.reroll
function rerolled(
  { rolls }: GameState,
  { id, which, replaces }: RerollRequest,
  random: RandomSource,
): ChangeOfResult {
  if (replaces !== hashRolls(rolls)) {
    return { ok: false, refusal: "rolls-changed" };
  }
  const latest = rolls.at(-1);
  if (latest === undefined) {
    return { ok: false, refusal: "no-roll" };
  }
  if (rerollIndices(latest, which).length === 0) {
    return { ok: false, refusal: latest.target === null ? "no-target" : "nothing-to-reroll" };
  }
  const args = drawReroll(latest, which, random);
  return { ok: true, change: { id, type: "command", command: { type: "dice.reroll", args } } };
}
