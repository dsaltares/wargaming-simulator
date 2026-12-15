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
export const GameStateSchema = z.strictObject({
  table: TableSchema,
  stands: z.array(StandSchema),
});
export type Stand = z.infer<typeof StandSchema>;
export type Table = z.infer<typeof TableSchema>;
export type GameState = z.infer<typeof GameStateSchema>;
