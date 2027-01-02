import { z } from "zod";
import { FacingSchema } from "./base.ts";
import { Mm, type Point, PointSchema } from "./geometry.ts";
import { EntityIdSchema } from "./ids.ts";
import { categoryOf, OUTLINES, TERRAIN_KINDS, TerrainKindSchema } from "./terrain-kinds.ts";

// req: terrain.size
export const AreaSizeSchema = z.strictObject({
  type: z.literal("area"),
  outline: z.enum(OUTLINES),
  width: Mm.min(20).max(3600),
  depth: Mm.min(20).max(3600),
  height: Mm.min(10).max(152).optional(),
});
// Points are offsets from the piece's position at facing 0.
export const PathSizeSchema = z.strictObject({
  type: z.literal("path"),
  width: Mm.min(10).max(305),
  points: z.array(PointSchema).min(2).max(100),
});
export const ModelSizeSchema = z.strictObject({ type: z.literal("model") });
export const TerrainSizeSchema = z.discriminatedUnion("type", [
  AreaSizeSchema,
  PathSizeSchema,
  ModelSizeSchema,
]);

const pieceFields = {
  kind: TerrainKindSchema,
  position: PointSchema,
  facing: FacingSchema,
  size: TerrainSizeSchema,
};

function checkSize(
  { kind, size }: { kind: TerrainPiece["kind"]; size: TerrainSize },
  ctx: z.RefinementCtx,
): void {
  for (const issue of sizeIssues(kind, size)) {
    ctx.addIssue({ code: "custom", ...issue });
  }
}

// req: terrain.piece
export const TerrainPieceSchema = z
  .strictObject({ id: EntityIdSchema, ...pieceFields })
  .superRefine(checkSize);

// req: prep.fields
export const LaidOutPieceSchema = z.strictObject(pieceFields).superRefine(checkSize);
export type AreaSize = z.infer<typeof AreaSizeSchema>;
export type PathSize = z.infer<typeof PathSizeSchema>;
export type TerrainSize = z.infer<typeof TerrainSizeSchema>;
export type TerrainPiece = z.infer<typeof TerrainPieceSchema>;
export type LaidOutPiece = z.infer<typeof LaidOutPieceSchema>;

type Issue = { path: (string | number)[]; message: string };

// req: terrain.size
function sizeIssues(kind: TerrainPiece["kind"], size: TerrainSize): Issue[] {
  const { type } = TERRAIN_KINDS[kind];
  if (size.type !== type) {
    return [{ path: ["size", "type"], message: `A ${kind} needs a size of type ${type}` }];
  }
  if (size.type === "area") {
    return [...outlineIssues(kind, size), ...heightIssues(kind, size)];
  }
  return size.type === "path" ? repeatedPointIssues(size.points) : [];
}

// req: terrain.flat-side
function outlineIssues(kind: TerrainPiece["kind"], { outline }: AreaSize): Issue[] {
  const isCoast = kind === "coast";
  if (isCoast === (outline === "shore")) {
    return [];
  }
  const message = isCoast ? "A coast needs the outline shore" : `A ${kind} can't be a shore`;
  return [{ path: ["size", "outline"], message }];
}

function heightIssues(kind: TerrainPiece["kind"], { height }: AreaSize): Issue[] {
  const isHill = categoryOf(kind) === "hill";
  if (isHill === (height !== undefined)) {
    return [];
  }
  const message = isHill ? "A hill needs a height" : `A ${kind} has no height`;
  return [{ path: ["size", "height"], message }];
}

function repeatedPointIssues(points: readonly Point[]): Issue[] {
  return points.flatMap((point, index) => {
    const previous = points[index - 1];
    const repeated = previous !== undefined && previous.x === point.x && previous.y === point.y;
    return repeated
      ? [{ path: ["size", "points", index], message: "A point repeats the one before" }]
      : [];
  });
}
