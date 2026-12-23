import { z } from "zod";
import armyListsData from "./army-lists.json" with { type: "json" };

// req: faction.lists
export const TOPOGRAPHIES = [
  "arable",
  "forest",
  "hilly",
  "steppe",
  "dry",
  "marsh",
  "delta",
] as const;
export const TopographySchema = z.enum(TOPOGRAPHIES);
export type Topography = z.infer<typeof TopographySchema>;

const TextSchema = z
  .string()
  .min(1)
  .refine((text) => text.trim() === text, { message: "Starts or ends with a space" });

const RatingSchema = z.strictObject({
  rating: z.int().min(0).max(4),
  note: TextSchema.optional(),
});
export type Rating = z.infer<typeof RatingSchema>;

const HomeSchema = z.strictObject({
  topographies: z.array(TopographySchema).min(1),
  note: TextSchema.optional(),
});
export type Home = z.infer<typeof HomeSchema>;

// req: faction.lists
export const ArmyListSchema = z
  .strictObject({
    id: z.string().regex(/^\d+(\.\d+)?[a-z]$/),
    name: TextSchema,
    from: z.int(),
    to: z.int(),
    invasion: z.array(RatingSchema).min(1),
    maneuver: z.array(RatingSchema).min(1),
    home: z.array(HomeSchema).min(1),
  })
  .refine((list) => list.from <= list.to, { message: "Its first year is after its last" });
export type ArmyList = z.infer<typeof ArmyListSchema>;

const UNIQUE_FIELDS = ["id", "name"] as const;

// req: faction.lists
export const ArmyListsSchema = z
  .array(ArmyListSchema)
  .length(656)
  .superRefine((lists, ctx) => {
    for (const field of UNIQUE_FIELDS) {
      const seen = new Set<string>();
      lists.forEach((list, index) => {
        if (seen.has(list[field])) {
          ctx.addIssue({ code: "custom", path: [index, field], message: `Repeated ${field}` });
        }
        seen.add(list[field]);
      });
    }
  });

// req: faction.lists
export const ARMY_LISTS: readonly ArmyList[] = ArmyListsSchema.parse(armyListsData);

const ARMY_LISTS_BY_ID: ReadonlyMap<string, ArmyList> = new Map(
  ARMY_LISTS.map((list) => [list.id, list]),
);

// req: faction.lists
export function armyList(id: string): ArmyList | undefined {
  return ARMY_LISTS_BY_ID.get(id);
}

// req: faction.state
export const FactionSchema = z
  .string()
  .refine((id) => ARMY_LISTS_BY_ID.has(id), { message: "No such army list" });
export type Faction = z.infer<typeof FactionSchema>;
