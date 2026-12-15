import { z } from "zod";
import { BaseSchema, FacingSchema } from "./base.ts";
import { PointSchema, SizeSchema } from "./geometry.ts";
import { EntityIdSchema } from "./ids.ts";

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
  })
  .superRefine(({ stands }, ctx) => {
    const seen = new Set<string>();
    stands.forEach(({ id }, index) => {
      if (seen.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["stands", index, "id"],
          message: `Stand ID ${id} is used twice`,
        });
      }
      seen.add(id);
    });
  });
export type Stand = z.infer<typeof StandSchema>;
export type Table = z.infer<typeof TableSchema>;
export type GameState = z.infer<typeof GameStateSchema>;
