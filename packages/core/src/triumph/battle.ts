import { z } from "zod";
import { AnsweredArmiesSchema } from "#/triumph/setup.ts";

// req: battle.state
export const SIDES = ["a", "b"] as const;
export const SideSchema = z.enum(SIDES);
export type Side = z.infer<typeof SideSchema>;

// req: battle.state
export const SideListSchema = z
  .array(SideSchema)
  .refine((sides) => sides.join() === SIDES.filter((side) => sides.includes(side)).join(), {
    message: 'A list of sides is [], ["a"], ["b"] or ["a","b"]',
  });

// req: battle.steps
export const BATTLE_STEPS = [
  "first-camp",
  "second-camp",
  "centre",
  "army",
  "rest",
  "late-first-camp",
  "late-second-camp",
  "first-turn",
] as const;
export const BattleStepSchema = z.enum([...BATTLE_STEPS, "done"]);
export type BattleStep = z.infer<typeof BattleStepSchema>;

// req: battle.state
export const BattleSchema = z
  .strictObject({
    advantage: SideSchema,
    armies: AnsweredArmiesSchema.optional(),
    flankMarches: SideListSchema,
    lateCamps: SideListSchema,
    step: BattleStepSchema,
  })
  .superRefine((battle, ctx) => {
    if (battle.step !== "done" && !battleSteps(battle).includes(battle.step)) {
      ctx.addIssue({
        code: "custom",
        path: ["step"],
        message: `The deployment has no step ${battle.step}`,
      });
    }
  });
export type Battle = z.infer<typeof BattleSchema>;

type Order = Pick<Battle, "advantage" | "lateCamps">;

const DISADVANTAGED_STEPS: ReadonlySet<BattleStep> = new Set([
  "first-camp",
  "centre",
  "rest",
  "late-first-camp",
]);

export function otherSide(side: Side): Side {
  return side === "a" ? "b" : "a";
}

// req: battle.steps
export function battleSteps({ advantage, lateCamps }: Order): BattleStep[] {
  const firstLate = lateCamps.includes(otherSide(advantage));
  const secondLate = lateCamps.includes(advantage);
  return BATTLE_STEPS.filter((step) => {
    switch (step) {
      case "first-camp":
        return !firstLate;
      case "second-camp":
        return !secondLate;
      case "late-first-camp":
        return firstLate;
      case "late-second-camp":
        return secondLate;
      default:
        return true;
    }
  });
}

// req: battle.steps
export function nextStep(battle: Battle): BattleStep {
  const steps = battleSteps(battle);
  const index = steps.indexOf(battle.step);
  return index === -1 ? "done" : (steps[index + 1] ?? "done");
}

// req: battle.steps
export function stepSide({ advantage, step }: Pick<Battle, "advantage" | "step">): Side {
  return DISADVANTAGED_STEPS.has(step) ? otherSide(advantage) : advantage;
}

// req: battle.steps
/** The step's player places their camp after `rest`; the step that followed this one comes next. */
export function withLateCamp(battle: Battle): Battle {
  if (battle.step !== "first-camp" && battle.step !== "second-camp") {
    return battle;
  }
  const late = new Set([...battle.lateCamps, stepSide(battle)]);
  return {
    ...battle,
    lateCamps: SIDES.filter((side) => late.has(side)),
    step: nextStep(battle),
  };
}
