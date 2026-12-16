import { z } from "zod";
import { BaseSchema, FacingSchema } from "./base.ts";
import { PointSchema, SizeSchema } from "./geometry.ts";
import { EntityIdSchema } from "./ids.ts";
import { type Unit, UnitSchema } from "./unit.ts";

// req: state.model
export const StandSchema = z.strictObject({
  id: EntityIdSchema,
  base: BaseSchema,
  position: PointSchema, // centre of the base
  facing: FacingSchema,
});
export const TableSchema = SizeSchema; // width along x, depth along y
export const GameStateSchema = z
  .strictObject({
    table: TableSchema,
    stands: z.array(StandSchema),
    units: z.array(UnitSchema),
  })
  .superRefine(({ stands, units }, ctx) => {
    for (const issue of [...repeatedIds(stands, units), ...membershipIssues(stands, units)]) {
      ctx.addIssue({ code: "custom", ...issue });
    }
  });
export type Stand = z.infer<typeof StandSchema>;
export type Table = z.infer<typeof TableSchema>;
export type GameState = z.infer<typeof GameStateSchema>;

type Issue = { path: (string | number)[]; message: string };

// req: state.membership
function repeatedIds(stands: readonly Stand[], units: readonly Unit[]): Issue[] {
  const seen = new Set<string>();
  const entities = [
    ...stands.map(({ id }, index) => ({ id, path: ["stands", index, "id"] })),
    ...units.map(({ id }, index) => ({ id, path: ["units", index, "id"] })),
  ];
  return entities.flatMap(({ id, path }) => {
    const repeated = seen.has(id);
    seen.add(id);
    return repeated ? [{ path, message: `ID ${id} is used twice` }] : [];
  });
}

// req: state.membership
function membershipIssues(stands: readonly Stand[], units: readonly Unit[]): Issue[] {
  const standIds = new Set(stands.map(({ id }) => id));
  const claimed = new Set<string>();
  const issues: Issue[] = [];
  units.forEach((unit, i) => {
    unit.standIds.forEach((id, j) => {
      if (!standIds.has(id) || claimed.has(id)) {
        issues.push({
          path: ["units", i, "standIds", j],
          message: `Stand ${id} is unknown or already in a unit`,
        });
      }
      claimed.add(id);
    });
  });
  stands.forEach(({ id }, k) => {
    if (!claimed.has(id)) {
      issues.push({ path: ["stands", k, "id"], message: `Stand ${id} is in no unit` });
    }
  });
  return issues;
}
