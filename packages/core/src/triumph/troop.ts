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

// req: troop.state
export const TroopSchema = z.strictObject({
  type: TroopTypeSchema,
  general: z.literal(true).optional(),
});
export type Troop = z.infer<typeof TroopSchema>;

// req: troop.set-general
export function withGeneral(stand: Stand & { troop: Troop }, general: boolean): Stand {
  const { general: _old, ...type } = stand.troop;
  return { ...stand, troop: general ? { ...type, general } : type };
}
