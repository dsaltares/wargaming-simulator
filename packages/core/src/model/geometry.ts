import { z } from "zod";

// req: state.coords
// Millimetres, origin at the table centre, x east, y north.
export const Mm = z.number().int(); // whole millimetres (state.integers)
export const PointSchema = z.strictObject({ x: Mm, y: Mm });
// req: state.integers
/** Millimetres on the 0.1 mm grid: numbers v equal to Math.round(v × 10) / 10. */
export const PositionMm = z
  .number()
  .refine((value) => Math.round(value * 10) / 10 === value, "Not a multiple of 0.1 mm");
export const PositionSchema = z.strictObject({ x: PositionMm, y: PositionMm });
// Tenths of a degree, positive clockwise.
export const TurnSchema = z.number().int().min(-1800).max(1800);
export const SizeSchema = z.strictObject({ width: Mm.positive(), depth: Mm.positive() });
export type Point = z.infer<typeof PointSchema>;
export type Size = z.infer<typeof SizeSchema>;

/** A point on the table plane that may fall on a half millimetre (an edge or a corner). */
export type PlanePoint = { x: number; y: number };

// req: state.coords
/** The corners of a table centred on the origin: south-west, south-east, north-east, north-west. */
export function tableCorners(table: Size): PlanePoint[] {
  const east = table.width / 2;
  const north = table.depth / 2;
  return [
    { x: -east, y: -north },
    { x: east, y: -north },
    { x: east, y: north },
    { x: -east, y: north },
  ];
}
