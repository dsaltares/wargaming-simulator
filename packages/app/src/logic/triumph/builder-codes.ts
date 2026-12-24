import type { TroopTypeId } from "@wargaming/core/triumph/troop.ts";

// req: army.read-stands
export const BUILDER_TROOP_CODES = [
  { code: "ARC", type: "archers" },
  { code: "ART", type: "artillery" },
  { code: "BAD", type: "bad-horse" },
  { code: "BLV", type: "bow-levy" },
  { code: "BTX", type: "battle-taxi" },
  { code: "CAT", type: "cataphracts" },
  { code: "CHT", type: "chariots" },
  { code: "ECV", type: "elite-cavalry" },
  { code: "EFT", type: "elite-foot" },
  { code: "ELE", type: "elephants" },
  { code: "HBW", type: "horse-bow" },
  { code: "HFT", type: "heavy-foot" },
  { code: "HRD", type: "horde" },
  { code: "JCV", type: "javelin-cavalry" },
  { code: "KNT", type: "knights" },
  { code: "LFT", type: "light-foot" },
  { code: "LSP", type: "light-spear" },
  { code: "PAV", type: "pavisiers" },
  { code: "PIK", type: "pike" },
  { code: "RBL", type: "rabble" },
  { code: "RDR", type: "raiders" },
  { code: "SKM", type: "skirmishers" },
  { code: "SPR", type: "spear" },
  { code: "WBD", type: "warband" },
  { code: "WRR", type: "warriors" },
  { code: "WWG", type: "war-wagons" },
] as const satisfies readonly { code: string; type: TroopTypeId }[];
export type BuilderTroopCode = (typeof BUILDER_TROOP_CODES)[number]["code"];

// req: army.read-stands
export const BUILDER_TROOP_CODE_IDS = BUILDER_TROOP_CODES.map(({ code }) => code);

// req: army.read-stands
export const TROOP_TYPE_OF_CODE = Object.fromEntries(
  BUILDER_TROOP_CODES.map(({ code, type }) => [code, type]),
) as Readonly<Record<BuilderTroopCode, TroopTypeId>>;
