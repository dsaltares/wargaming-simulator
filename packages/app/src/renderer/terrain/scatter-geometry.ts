import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { cosF, sinF } from "@wargaming/core/model/trig.ts";
import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Euler,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  PROCEDURAL_ITEMS,
  ROCK_MASSES,
  type ScatterItem,
  type ScatterItemId,
  STONES,
} from "#/logic/terrain-scatter.ts";
import { TERRAIN_STRUCTURE_COLOURS } from "#/renderer/colours.ts";
import { facingToRotationY } from "#/renderer/three-mapping.ts";

/** One item model as one geometry, a group per material, standing on 0 at its plan centre. */
export type ItemShape = { geometry: BufferGeometry; materials: Material[] };

export type ProceduralItem = (typeof PROCEDURAL_ITEMS)[number];

// req: terrain.looks
/** Items that run from one centre-line point to the next: their `scale` is their length. */
const SEGMENTS: ReadonlySet<ScatterItemId> = new Set([
  "fence-rails",
  "hedge",
  "stone-wall",
  "pipeline-pipes",
]);
const STONE_ITEMS: ReadonlySet<ScatterItemId> = new Set(STONES);
// The kit's large rocks are low slabs four times wider than tall; sized by height alone they
// would spread far past the outline, so a rock mass is squeezed to be no wider than it is tall.
const ROCK_MASS_ITEMS: ReadonlySet<ScatterItemId> = new Set(ROCK_MASSES);

/** The model's sizes that its `scale` sets: a stone's width; else its height, and a rock mass's width too. */
function measured(item: ScatterItemId, size: Vector3): Vector3 {
  const across = Math.max(size.x, size.z);
  if (STONE_ITEMS.has(item)) {
    return new Vector3(across, across, across);
  }
  return ROCK_MASS_ITEMS.has(item)
    ? new Vector3(Math.max(size.x, size.y), size.y, Math.max(size.z, size.y))
    : new Vector3(size.y, size.y, size.y);
}

export function isProcedural(item: ScatterItemId): item is ProceduralItem {
  return (PROCEDURAL_ITEMS as readonly string[]).includes(item);
}

function meshesOf(model: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  model.updateWorldMatrix(true, true);
  model.traverse((child) => {
    if (child instanceof Mesh) {
      meshes.push(child);
    }
  });
  return meshes;
}

/** Each mesh's geometry in the model's own axes, with only the attributes they all have. */
function bakedGeometries(model: Object3D, meshes: readonly Mesh[]): BufferGeometry[] {
  const toModel = model.matrixWorld.clone().invert();
  const baked = meshes.map((mesh) =>
    (mesh.geometry as BufferGeometry)
      .clone()
      .applyMatrix4(toModel.clone().multiply(mesh.matrixWorld)),
  );
  const shared = Object.keys(baked[0]?.attributes ?? {}).filter((name) =>
    baked.every((geometry) => geometry.hasAttribute(name)),
  );
  const indexed = baked.every((geometry) => geometry.index !== null);
  return baked.map((geometry) => {
    const plain = indexed ? geometry : geometry.toNonIndexed();
    for (const name of Object.keys(plain.attributes)) {
      if (!shared.includes(name)) {
        plain.deleteAttribute(name);
      }
    }
    return plain;
  });
}

// req: terrain.drape, terrain.looks
/**
 * The model's meshes merged, centred in plan with its base on 0, and scaled so its measured
 * size is 1 mm, so an instance's `scale` is the item's size.
 */
export function itemShape(model: Object3D, item: ScatterItemId): ItemShape | null {
  const meshes = meshesOf(model);
  const parts = bakedGeometries(model, meshes);
  // mergeGeometries returns null when the parts can't be merged, which its types leave out.
  const geometry =
    parts.length === 0 ? null : (mergeGeometries(parts, true) as BufferGeometry | null);
  for (const part of parts) {
    part.dispose();
  }
  if (geometry === null) {
    return null;
  }
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = box?.getSize(new Vector3()) ?? new Vector3(1, 1, 1);
  const centre = box?.getCenter(new Vector3()) ?? new Vector3();
  const measure = measured(item, size);
  geometry.translate(-centre.x, -(box?.min.y ?? 0), -centre.z);
  geometry.scale(1 / measure.x, 1 / measure.y, 1 / measure.z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const materials = meshes.map((mesh) =>
    Array.isArray(mesh.material) ? (mesh.material[0] as Material) : mesh.material,
  );
  return { geometry, materials };
}

function pipes(): BufferGeometry {
  const pipe = (x: number) =>
    new CylinderGeometry(4, 4, 1, 12).rotateX(Math.PI / 2).translate(x, 24, 0);
  return mergeGeometries([pipe(-6), pipe(6)]);
}

function rails(): BufferGeometry {
  const rail = (y: number) => new BoxGeometry(1.5, 2, 1).translate(0, y, 0);
  return mergeGeometries([rail(10), rail(20)]);
}

// req: terrain.looks
/**
 * A built item: a post 1 mm tall (scaled to its height), or a segment 1 mm long along the
 * facing (scaled to its length) as wide as the path for a hedge or a wall.
 */
export function proceduralGeometry(item: ProceduralItem, width: number): BufferGeometry {
  switch (item) {
    case "fence-post":
      return new BoxGeometry(3 / 25, 1, 3 / 25).translate(0, 0.5, 0);
    case "fence-rails":
      return rails();
    case "hedge":
      return new BoxGeometry(width, 30, 1).translate(0, 15, 0);
    case "stone-wall":
      return new BoxGeometry(width, 20, 1).translate(0, 10, 0);
    case "pipeline-pipes":
      return pipes();
  }
}

export function proceduralColour(item: ProceduralItem): string {
  return TERRAIN_STRUCTURE_COLOURS[item];
}

/** An item's offset at facing 0 as a table point, turned with the piece as a stand's base is. */
function placed({ position, facing }: TerrainPiece, { x, y }: PlanePoint): PlanePoint {
  const cos = cosF(facing);
  const sin = sinF(facing);
  return { x: position.x + x * cos + y * sin, y: position.y - x * sin + y * cos };
}

// req: terrain.drape
/** Each item upright at the ground height under its centre, turned and sized. */
export function instanceMatrices(
  piece: TerrainPiece,
  items: readonly ScatterItem[],
  hills: readonly TerrainPiece[],
): Matrix4[] {
  return items.map((item) => {
    const point = placed(piece, item);
    const position = new Vector3(point.x, groundHeight(hills, point), -point.y);
    const turn = new Quaternion().setFromEuler(
      new Euler(0, facingToRotationY(piece.facing + item.turn), 0),
    );
    const scale = SEGMENTS.has(item.item)
      ? new Vector3(1, 1, item.scale)
      : new Vector3(item.scale, item.scale, item.scale);
    return new Matrix4().compose(position, turn, scale);
  });
}
