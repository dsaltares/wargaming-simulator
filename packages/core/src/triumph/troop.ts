import { z } from "zod";
import type { Stand } from "#/model/game-state.ts";

// req: troop.types
export const TROOP_TYPE_IDS = [
  "archers",
  "bow-levy",
  "light-foot",
  "light-spear",
  "rabble",
  "raiders",
  "skirmishers",
  "warband",
  "artillery",
  "elite-foot",
  "heavy-foot",
  "horde",
  "pavisiers",
  "pike",
  "spear",
  "war-wagons",
  "warriors",
  "bad-horse",
  "battle-taxi",
  "chariots",
  "elite-cavalry",
  "horse-bow",
  "javelin-cavalry",
  "knights",
  "cataphracts",
  "elephants",
] as const;
export const TroopTypeSchema = z.enum(TROOP_TYPE_IDS);
export type TroopTypeId = z.infer<typeof TroopTypeSchema>;

// req: army.points
export const TROOP_COSTS: Readonly<Record<TroopTypeId, 2 | 3 | 4>> = {
  archers: 4,
  "bow-levy": 2,
  "light-foot": 3,
  "light-spear": 3,
  rabble: 2,
  raiders: 4,
  skirmishers: 3,
  warband: 3,
  artillery: 3,
  "elite-foot": 4,
  "heavy-foot": 3,
  horde: 2,
  pavisiers: 4,
  pike: 3,
  spear: 4,
  "war-wagons": 3,
  warriors: 3,
  "bad-horse": 3,
  "battle-taxi": 3,
  chariots: 4,
  "elite-cavalry": 4,
  "horse-bow": 4,
  "javelin-cavalry": 4,
  knights: 4,
  cataphracts: 4,
  elephants: 4,
};

// req: troop.listed
export const BATTLE_LINES = ["all", "half"] as const;

// req: troop.state
// req: troop.listed
export const TroopSchema = z
  .strictObject({
    type: TroopTypeSchema,
    general: z.literal(true).optional(),
    halfPoints: z.int().min(1).max(20).optional(),
    ally: z.literal(true).optional(),
    battleLine: z.enum(BATTLE_LINES).optional(),
    note: z
      .string()
      .min(1)
      .max(120)
      .refine((note) => note.trim() === note, "A note can't start or end with whitespace")
      .optional(),
  })
  .refine(({ type, halfPoints }) => halfPoints !== TROOP_COSTS[type] * 2, {
    path: ["halfPoints"],
    message: "A stand worth its type's cost has no halfPoints",
  });
export type Troop = z.infer<typeof TroopSchema>;

// req: troop.set-general
export function withGeneral(stand: Stand & { troop: Troop }, general: boolean): Stand {
  const { general: _old, ...type } = stand.troop;
  return { ...stand, troop: general ? { ...type, general } : type };
}
