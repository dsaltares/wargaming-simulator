import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { type HillCrest, hillCrest } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { useEffect, useMemo } from "react";
import { BufferGeometry, Float32BufferAttribute, MeshStandardMaterial, type Plane } from "three";
import { CREST_COLOUR } from "#/renderer/colours.ts";

// req: pack.crest
export const CREST_PREFIX = "terrain-crest:";
const CREST_WIDTH = 2;
/** Over the hill's top by less than the depth buffer resolves from afar; the offset does the rest. */
const CREST_LIFT = 0.05;

// req: pack.crest
/**
 * A strip 2 mm wide on the hill's top: centred on the crest, or, along a flat side, all of it on
 * the hill's side so the table edge doesn't clip half of it. Null for a crest of no length.
 */
export function crestGeometry(crest: HillCrest): BufferGeometry | null {
  const { from, to } = crest;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length === 0) {
    return null;
  }
  const left = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
  const [near, far] = crest.flatSide ? [0, CREST_WIDTH] : [-CREST_WIDTH / 2, CREST_WIDTH / 2];
  const shift = ({ x, y }: PlanePoint, by: number) => [x + left.x * by, y + left.y * by];
  const corners = [shift(from, near), shift(to, near), shift(to, far), shift(from, far)];
  const height = crest.height + CREST_LIFT;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(
      corners.flatMap(([x = 0, y = 0]) => [x, height, -y]),
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return geometry;
}

type HillCrestProps = { piece: TerrainPiece; planes: Plane[] };

// req: pack.crest, terrain.clip
/** The hill's crest line, `terrain-crest:<id>`: depth-tested, so stands cover it. */
export function HillCrestLine({ piece, planes }: HillCrestProps) {
  const geometry = useMemo(() => {
    const crest = hillCrest(piece);
    return crest === null ? null : crestGeometry(crest);
  }, [piece]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: CREST_COLOUR,
        roughness: 0.9,
        clippingPlanes: planes,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    [planes],
  );
  useEffect(() => () => material.dispose(), [material]);
  if (geometry === null) {
    return null;
  }
  return <mesh name={`${CREST_PREFIX}${piece.id}`} geometry={geometry} material={material} />;
}
