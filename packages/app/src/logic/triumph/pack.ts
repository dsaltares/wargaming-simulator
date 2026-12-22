import { CAMP_KIND_IDS } from "@wargaming/core/triumph/camp.ts";
import { TROOP_TYPE_IDS } from "@wargaming/core/triumph/troop.ts";
import type { z } from "zod";
import type { PackSchema } from "#/logic/packs/pack.ts";

// req: pack.data
export const TRIUMPH_PACK: z.input<typeof PackSchema> = {
  id: "triumph",
  name: "Triumph!",
  units: { name: "MU", mm: 20 },
  formations: false,
  newGame: { type: "empty", size: "triumph", map: "triumph-zones" },
  sizes: ["triumph"],
  customSize: true,
  mapGroups: ["triumph"],
  dice: ["d6"],
  terrain: ["hill", "wood", "field", "rough", "river", "road"],
  bases: [],
  customBase: false,
  troops: [...TROOP_TYPE_IDS],
  camps: [...CAMP_KIND_IDS],
};
