import { z } from "zod";
import { type Face, FaceSchema } from "#/model/dice.ts";
import { LaidOutPieceSchema } from "#/model/terrain.ts";
import { TerrainKindSchema } from "#/model/terrain-kinds.ts";
import { TopographySchema } from "#/triumph/army-lists.ts";
import type { Side } from "#/triumph/battle.ts";

const RatingSchema = z.int().min(0).max(4);
const HomeSchema = z.array(TopographySchema).min(1);

// req: prep.fields
export const SetupArmySchema = z.strictObject({
  invasion: RatingSchema.optional(),
  maneuver: RatingSchema.optional(),
  topographies: HomeSchema.optional(),
});
export type SetupArmy = z.infer<typeof SetupArmySchema>;

// req: battle.state
export const AnsweredArmySchema = z.strictObject({
  invasion: RatingSchema,
  maneuver: RatingSchema,
  topographies: HomeSchema,
});
export type AnsweredArmy = z.infer<typeof AnsweredArmySchema>;

// req: prep.fields
export const SetupArmiesSchema = z.strictObject({ a: SetupArmySchema, b: SetupArmySchema });
export type SetupArmies = z.infer<typeof SetupArmiesSchema>;

// req: battle.state
export const AnsweredArmiesSchema = z.strictObject({
  a: AnsweredArmySchema,
  b: AnsweredArmySchema,
});
export type AnsweredArmies = z.infer<typeof AnsweredArmiesSchema>;

// req: prep.fields
/** Two D6: the first the far player's, the second the near player's. */
export const DiceSchema = z.tuple([FaceSchema, FaceSchema]);
export type Dice = readonly [Face, Face];

// req: prep.state
export const SETUP_STEPS = ["topography", "advantage", "score", "pieces", "card"] as const;
export const SetupStepSchema = z.enum(SETUP_STEPS);
export type SetupStep = z.infer<typeof SetupStepSchema>;

export const LOWEST_SCORE = 2;
export const HIGHEST_SCORE = 12;
const TERRAIN_CARDS_COUNT = 36;

// req: prep.fields
const PiecesSchema = z.strictObject({
  kinds: z.array(TerrainKindSchema.nullable()),
  large: z.int().min(0),
  water: z.enum(["stream", "coast"]).nullable(),
});

// req: prep.fields
const CardSchema = z.strictObject({
  number: z.int().min(1).max(TERRAIN_CARDS_COUNT),
  turned: z.boolean(),
  layout: z.array(LaidOutPieceSchema).nullable(),
});

// req: prep.state, prep.fields
export const SetupSchema = z
  .strictObject({
    step: SetupStepSchema,
    armies: SetupArmiesSchema,
    topography: z.strictObject({
      rolls: z.array(DiceSchema),
      battlefield: TopographySchema.optional(),
    }),
    advantage: z.strictObject({ rolls: z.array(DiceSchema) }),
    score: z
      .strictObject({
        roll: DiceSchema,
        chosen: z.int().min(LOWEST_SCORE).max(HIGHEST_SCORE).optional(),
      })
      .optional(),
    pieces: PiecesSchema.optional(),
    card: CardSchema.optional(),
  })
  .superRefine((setup, ctx) => {
    const missing = missingForStep(setup);
    if (missing !== null) {
      ctx.addIssue({
        code: "custom",
        path: ["step"],
        message: `The step ${setup.step} ${missing}`,
      });
    }
  });
export type Setup = z.infer<typeof SetupSchema>;

/** One roll of the two players' dice, each die plus a rating. */
export type Contest = { dice: Dice; scores: Record<Side, number> };

// req: tgen.topography, tgen.advantage
export function contest(dice: Dice, ratings: Record<Side, number>): Contest {
  return { dice, scores: { a: dice[0] + ratings.a, b: dice[1] + ratings.b } };
}

// req: tgen.topography, tgen.advantage
/** The side with the higher score, or null for a tie. */
export function higher(roll: Contest): Side | null {
  if (roll.scores.a === roll.scores.b) {
    return null;
  }
  return roll.scores.a > roll.scores.b ? "a" : "b";
}

/** The step's last roll when it wasn't a tie. */
export function decided(rolls: readonly Contest[]): Contest | null {
  const last = rolls.at(-1);
  return last !== undefined && higher(last) !== null ? last : null;
}

/** Both armies when every field is answered. */
export function answeredArmies({ a, b }: SetupArmies): AnsweredArmies | null {
  const answered = (army: SetupArmy): army is AnsweredArmy =>
    army.invasion !== undefined && army.maneuver !== undefined && army.topographies !== undefined;
  return answered(a) && answered(b) ? { a, b } : null;
}

function isDecided(
  rolls: readonly Dice[],
  armies: AnsweredArmies,
  rating: "invasion" | "maneuver",
) {
  const ratings = { a: armies.a[rating], b: armies.b[rating] };
  return decided(rolls.map((dice) => contest(dice, ratings))) !== null;
}

// req: prep.steps
/** What the setup lacks for its step, or null when it has all it needs. */
function missingForStep(setup: Setup): string | null {
  const index = SETUP_STEPS.indexOf(setup.step);
  if (index === 0) {
    return null;
  }
  const armies = answeredArmies(setup.armies);
  if (armies === null) {
    return "needs every field of both armies";
  }
  if (!isDecided(setup.topography.rolls, armies, "invasion")) {
    return "needs a topography roll that isn't a tie";
  }
  if (index >= 2 && !isDecided(setup.advantage.rolls, armies, "maneuver")) {
    return "needs an advantage roll that isn't a tie";
  }
  if (index >= 3 && (setup.score === undefined || setup.pieces === undefined)) {
    return "needs a score and pieces";
  }
  return null;
}
