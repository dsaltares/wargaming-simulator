import { z } from "zod";
import { FacingSchema } from "./base.ts";

// req: dice.kinds
export const DieKindSchema = z.enum(["d6", "d3", "artillery", "scatter"]);
export type DieKind = z.infer<typeof DieKindSchema>;

export const FaceSchema = z.int().min(1).max(6);
export type Face = z.infer<typeof FaceSchema>;

type FaceLabels = readonly [string, string, string, string, string, string];
export type DieDefinition = {
  name: string;
  labels: FaceLabels;
  value: (face: Face) => number | undefined;
};

// req: dice.kinds
export const DICE: Readonly<Record<DieKind, DieDefinition>> = {
  d6: { name: "D6", labels: ["1", "2", "3", "4", "5", "6"], value: (face) => face },
  d3: { name: "D3", labels: ["1", "1", "2", "2", "3", "3"], value: (face) => Math.ceil(face / 2) },
  artillery: {
    name: "Artillery",
    labels: ["2", "4", "6", "8", "10", "Misfire"],
    value: () => undefined,
  },
  scatter: {
    name: "Scatter",
    labels: ["Hit!", "Arrow", "Arrow", "Arrow", "Arrow", "Hit!"],
    value: () => undefined,
  },
};

// req: dice.roll-shape
export const DieSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("scatter"), face: FaceSchema, heading: FacingSchema }),
  z.strictObject({ kind: z.enum(["d6", "d3", "artillery"]), face: FaceSchema }),
]);
export type Die = z.infer<typeof DieSchema>;

export const RerollWhichSchema = z.enum(["failed", "successes"]);
export type RerollWhich = z.infer<typeof RerollWhichSchema>;

export const RerollSchema = z.strictObject({
  which: RerollWhichSchema,
  indices: z.array(z.int().min(0)),
});
export type Reroll = z.infer<typeof RerollSchema>;

export const TargetSchema = z.int().min(2).max(6).nullable();

// req: dice.roll-shape
export const RollSchema = z
  .strictObject({
    dice: z.array(DieSchema).min(1).max(50),
    target: TargetSchema,
    reroll: RerollSchema.nullable(),
  })
  .superRefine(({ dice, reroll }, ctx) => {
    reroll?.indices.forEach((index, i) => {
      const previous = reroll.indices[i - 1];
      const ascending = previous === undefined || index > previous;
      if (!ascending || dice[index]?.kind !== "d6") {
        ctx.addIssue({
          code: "custom",
          path: ["reroll", "indices", i],
          message: "Rerolled indices ascend and point at D6s",
        });
      }
    });
  });
export type Roll = z.infer<typeof RollSchema>;

// req: dice.reroll
/** The positions of the roll's D6s below (`failed`) or at least (`successes`) its target. */
export function rerollIndices(roll: Roll, which: RerollWhich): number[] {
  const { target } = roll;
  if (target === null) {
    return [];
  }
  return roll.dice.flatMap((die, index) =>
    die.kind === "d6" && die.face < target === (which === "failed") ? [index] : [],
  );
}
