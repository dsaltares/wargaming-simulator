import { itemAt } from "@wargaming/core/lists.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  MeshBasicMaterial,
  Shape,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// req: terrain-select.click
export const TERRAIN_PICK_PREFIX = "terrain-pick:";
const CAP_SEGMENTS = 24;
/** Drawn by nothing: proxies only take pointer hits. */
const UNSEEN = new MeshBasicMaterial({ visible: false });

/** A polygon on the table extruded upward, in Three's axes. */
function prism(points: readonly PlanePoint[], height: number): BufferGeometry {
  const shape = new Shape(points.map(({ x, y }) => new Vector2(x, y)));
  const geometry = new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  // Turns the extrusion's +z into Three's up, and the shape's y into core y (Three -z).
  return geometry.rotateX(-Math.PI / 2);
}

/** Every point within `halfWidth` of the line, extruded up: a box per segment, a post per point. */
function ribbon(line: readonly PlanePoint[], halfWidth: number, height: number): BufferGeometry {
  const posts = line.map(({ x, y }) =>
    new CylinderGeometry(halfWidth, halfWidth, height, CAP_SEGMENTS).translate(x, height / 2, -y),
  );
  const segments = line.slice(1).map((end, index) => {
    const start = itemAt(line, index);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return new BoxGeometry(Math.hypot(dx, dy), height, 2 * halfWidth)
      .rotateY(Math.atan2(dy, dx))
      .translate((start.x + end.x) / 2, height / 2, -(start.y + end.y) / 2);
  });
  const parts = [...posts, ...segments];
  const merged = mergeGeometries(parts);
  for (const part of parts) {
    part.dispose();
  }
  return merged;
}

function proxyGeometry(piece: TerrainPiece, height: number): BufferGeometry {
  const footprint = terrainFootprint(piece);
  return footprint.kind === "polygon"
    ? prism(footprint.points, height)
    : ribbon(footprint.line, footprint.halfWidth, height);
}

type PickProxyProps = {
  piece: TerrainPiece;
  /** The height the piece is drawn to, from where it stands. */
  height: number;
  /** Where it stands: the ground under a model's centre, else the table. */
  base: number;
};

// req: terrain-select.click
/** The piece's invisible `terrain-pick:<id>` mesh: its footprint extruded to its drawn height. */
export function PickProxy({ piece, height, base }: PickProxyProps) {
  const geometry = useMemo(() => proxyGeometry(piece, height), [piece, height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      name={`${TERRAIN_PICK_PREFIX}${piece.id}`}
      geometry={geometry}
      material={UNSEEN}
      position-y={base}
    />
  );
}
