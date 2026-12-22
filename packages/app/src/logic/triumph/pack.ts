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
  bases: [
    { label: "40 × 15 mm", base: { shape: "rect", width: 40, depth: 15 } },
    { label: "40 × 20 mm", base: { shape: "rect", width: 40, depth: 20 } },
    { label: "40 × 30 mm", base: { shape: "rect", width: 40, depth: 30 } },
    { label: "40 × 40 mm", base: { shape: "rect", width: 40, depth: 40 } },
  ],
  customBase: false,
  troops: [...TROOP_TYPE_IDS],
};
