import { BaseSchema } from "@wargaming/core/model/base.ts";
import { DieKindSchema } from "@wargaming/core/model/dice.ts";
import { GAME_IDS } from "@wargaming/core/model/game-id.ts";
import { SeatSchema } from "@wargaming/core/model/seat.ts";
import { TerrainKindSchema } from "@wargaming/core/model/terrain-kinds.ts";
import { TokenKindSchema } from "@wargaming/core/model/tokens.ts";
import { MAP_GROUPS, SIZE_PRESETS, type SizePresetId } from "@wargaming/core/table-setup.ts";
import { CampSchema } from "@wargaming/core/triumph/camp.ts";
import { TroopTypeSchema } from "@wargaming/core/triumph/troop.ts";
import { z } from "zod";

type Ids<T extends string> = [T, ...T[]];

const SizePresetIdSchema = z.enum(SIZE_PRESETS.map(({ id }) => id) as Ids<SizePresetId>);
const MapGroupIdSchema = z.enum(MAP_GROUPS.map(({ id }) => id) as Ids<string>);
const MapIdSchema = z.enum(
  MAP_GROUPS.flatMap(({ maps }) => maps.map(({ id }) => id)) as Ids<string>,
);

const PackUnitsSchema = z.union([
  z.literal("choice"),
  z.strictObject({ name: z.string().min(1), mm: z.number().positive() }),
]);

const NewGameSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("sandbox") }),
  z.strictObject({ type: z.literal("empty"), size: SizePresetIdSchema, map: MapIdSchema }),
]);

const BasePresetSchema = z.strictObject({
  label: z.string().min(1),
  group: z.enum(["Square", "Rectangle", "Round", "Oval"]).optional(),
  base: BaseSchema,
});

// req: player.limits
const PlayerLimitsSchema = z
  .strictObject({ min: SeatSchema, max: SeatSchema })
  .refine(({ min, max }) => min <= max, { message: "min must be at most max", path: ["min"] });

// req: pack.data
export const PackSchema = z.strictObject({
  id: z.enum(GAME_IDS),
  name: z.string().min(1),
  units: PackUnitsSchema,
  formations: z.boolean(),
  factions: z.boolean(),
  newGame: NewGameSchema,
  sizes: z.array(SizePresetIdSchema),
  customSize: z.boolean(),
  mapGroups: z.array(MapGroupIdSchema),
  dice: z.array(DieKindSchema),
  terrain: z.array(TerrainKindSchema),
  // req: pack.tokens
  tokens: z.array(TokenKindSchema),
  wounds: z.boolean(),
  bases: z.array(BasePresetSchema),
  troops: z.array(TroopTypeSchema),
  camps: z.array(CampSchema),
  players: PlayerLimitsSchema,
  customBase: z.boolean(),
});

export type Pack = z.output<typeof PackSchema>;
export type BasePreset = Pack["bases"][number];
