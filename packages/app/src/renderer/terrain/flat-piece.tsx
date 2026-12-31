import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { areaPolygon, placer, terrainFootprint } from "@wargaming/core/model/terrain-footprint.ts";
import type { TerrainKind } from "@wargaming/core/model/terrain-kinds.ts";
import { useEffect, useMemo } from "react";
import {
  type BufferGeometry,
  InstancedMesh,
  type Material,
  type Matrix4,
  MeshStandardMaterial,
  type Object3D,
  type Plane,
} from "three";
import { type ScatterItem, type ScatterItemId, scatter } from "#/logic/terrain-scatter.ts";
import { BANK, coastWater, oasisPool } from "#/logic/terrain-water.ts";
import { TERRAIN_BASE_COLOURS } from "#/renderer/colours.ts";
import { drapedGeometry, type PlanMesh, pathMesh, polygonMesh, refine } from "./drape-geometry.ts";
import { useTerrainModel } from "./model-cache-context.tsx";
import {
  type ItemShape,
  instanceMatrices,
  isProcedural,
  itemShape,
  type ProceduralItem,
  proceduralColour,
  proceduralGeometry,
} from "./scatter-geometry.ts";

// req: terrain.drape
export const SURFACE_NAME = "terrain-surface";
export const WATER_NAME = "terrain-water";
export const SCATTER_PREFIX = "scatter:";
/** How far a flat piece floats over the ground, and the extra lift per place in `terrain`. */
export const SURFACE_LIFT = 0.5;
export const DRAWING_ORDER_STEP = 0.05;
/** Water lies over its own banks but under the next piece's surface. */
const WATER_LIFT = DRAWING_ORDER_STEP / 2;

type BaseLook = { colour: string; water?: boolean };

// req: terrain.looks
const BASE_LOOKS: Partial<Record<TerrainKind, BaseLook>> = {
  wood: { colour: TERRAIN_BASE_COLOURS.forestFloor },
  field: { colour: TERRAIN_BASE_COLOURS.soil },
  rough: { colour: TERRAIN_BASE_COLOURS.darkEarth },
  marsh: { colour: TERRAIN_BASE_COLOURS.marshMud },
  dunes: { colour: TERRAIN_BASE_COLOURS.sand },
  oasis: { colour: TERRAIN_BASE_COLOURS.sand, water: true },
  village: { colour: TERRAIN_BASE_COLOURS.packedEarth },
  rocks: { colour: TERRAIN_BASE_COLOURS.darkEarth },
  pond: { colour: TERRAIN_BASE_COLOURS.bank, water: true },
  coast: { colour: TERRAIN_BASE_COLOURS.sand, water: true },
  "mushroom-grove": { colour: TERRAIN_BASE_COLOURS.moss },
  river: { colour: TERRAIN_BASE_COLOURS.bank, water: true },
  road: { colour: TERRAIN_BASE_COLOURS.packedEarth },
};

/** `order` counts up the layers of all pieces in drawing order. */
type Layer = { name: string; colour: string; order: number; geometry: BufferGeometry };

/** The piece's footprint as a plan mesh, `inset` mm inside its edge. */
function footprintMesh(piece: TerrainPiece, inset: number): PlanMesh {
  const { size } = piece;
  if (size.type === "path") {
    const footprint = terrainFootprint(piece);
    const line = footprint.kind === "path" ? footprint.line : [];
    return pathMesh(line, size.width / 2 - inset);
  }
  if (size.type === "area") {
    const width = size.width - 2 * inset;
    return polygonMesh(areaPolygon(piece, { ...size, width, depth: size.depth - 2 * inset }));
  }
  return { points: [], triangles: [] };
}

// req: terrain.looks
/** Where the piece's water lies: an oasis's pool, a coast up to its flat side, else `BANK` inside. */
function waterMesh(piece: TerrainPiece): PlanMesh {
  const { size } = piece;
  if (size.type === "area" && piece.kind === "oasis") {
    return polygonMesh(oasisPool(size).map(placer(piece)));
  }
  if (size.type === "area" && piece.kind === "coast") {
    return polygonMesh(coastWater(size).map(placer(piece)));
  }
  return footprintMesh(piece, BANK);
}

// req: terrain.drape
/** The base, and the water over it, each point lifted over the ground by drawing order. */
function surfaceLayers(piece: TerrainPiece, index: number, hills: readonly TerrainPiece[]) {
  const look = BASE_LOOKS[piece.kind];
  if (look === undefined) {
    return [];
  }
  const lift = SURFACE_LIFT + DRAWING_ORDER_STEP * index;
  const draped = (mesh: PlanMesh, extra: number) =>
    drapedGeometry(refine(mesh), (point: PlanePoint) => groundHeight(hills, point) + lift + extra);
  const base = { name: SURFACE_NAME, colour: look.colour, order: 2 * index };
  const layers: Layer[] = [{ ...base, geometry: draped(footprintMesh(piece, 0), 0) }];
  if (look.water === true) {
    const water = { name: WATER_NAME, colour: TERRAIN_BASE_COLOURS.water, order: 2 * index + 1 };
    layers.push({ ...water, geometry: draped(waterMesh(piece), WATER_LIFT) });
  }
  return layers;
}

// req: terrain.clip, light.shadow-clip
function useClipped(templates: readonly Material[], planes: Plane[]): Material[] {
  const materials = useMemo(
    () =>
      templates.map((template) => {
        const material = template.clone();
        material.clippingPlanes = planes;
        material.clipShadows = true;
        return material;
      }),
    [templates, planes],
  );
  useEffect(
    () => () => {
      for (const material of materials) {
        material.dispose();
      }
    },
    [materials],
  );
  return materials;
}

// req: light.casters
function SurfaceMesh({ layer, planes }: { layer: Layer; planes: Plane[] }) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: layer.colour,
        roughness: 0.9,
        clippingPlanes: planes,
        // Hundredths of a mm are below the depth buffer's step from afar, so each later layer
        // is also offset in depth.
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2 * (layer.order + 1),
      }),
    [layer.colour, layer.order, planes],
  );
  useEffect(() => () => material.dispose(), [material]);
  return <mesh name={layer.name} geometry={layer.geometry} material={material} receiveShadow />;
}

type FlatProps = { piece: TerrainPiece; index: number; hills: readonly TerrainPiece[] };

// req: terrain.drape, terrain.clip
function DrapedSurface({ piece, index, hills, planes }: FlatProps & { planes: Plane[] }) {
  const layers = useMemo(() => surfaceLayers(piece, index, hills), [piece, index, hills]);
  useEffect(
    () => () => {
      for (const layer of layers) {
        layer.geometry.dispose();
      }
    },
    [layers],
  );
  return layers.map((layer) => <SurfaceMesh key={layer.name} layer={layer} planes={planes} />);
}

type InstancesProps = {
  item: ScatterItemId;
  geometry: BufferGeometry;
  templates: readonly Material[];
  matrices: readonly Matrix4[];
  planes: Plane[];
};

// req: terrain.drape, terrain.clip, light.casters
/** One item model's copies over the piece, as one `InstancedMesh`. */
function Instances({ item, geometry, templates, matrices, planes }: InstancesProps) {
  const materials = useClipped(templates, planes);
  const mesh = useMemo(() => {
    // With an array, three.js draws only the geometry's groups, and built shapes have none.
    const material = materials.length === 1 ? materials[0] : materials;
    const instanced = new InstancedMesh(geometry, material, matrices.length);
    instanced.name = `${SCATTER_PREFIX}${item}`;
    instanced.castShadow = true;
    instanced.receiveShadow = true;
    matrices.forEach((matrix, i) => {
      instanced.setMatrixAt(i, matrix);
    });
    instanced.computeBoundingBox();
    instanced.computeBoundingSphere();
    return instanced;
  }, [item, geometry, materials, matrices]);
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

type ItemsProps = {
  piece: TerrainPiece;
  items: readonly ScatterItem[];
  hills: readonly TerrainPiece[];
  planes: Plane[];
  index: number;
};

const shapes = new WeakMap<Object3D, Map<ScatterItemId, ItemShape | null>>();

/** The model's item shape, made once per model and item for the page's life, like the model. */
function shapeOf(model: Object3D, item: ScatterItemId): ItemShape | null {
  const known = shapes.get(model) ?? new Map<ScatterItemId, ItemShape | null>();
  shapes.set(model, known);
  if (!known.has(item)) {
    known.set(item, itemShape(model, item));
  }
  return known.get(item) ?? null;
}

/** Where the piece's water lies over the ground, for a pool and its lilies. */
function waterLift(index: number): number {
  return SURFACE_LIFT + DRAWING_ORDER_STEP * index + WATER_LIFT;
}

function useMatrices(
  piece: TerrainPiece,
  items: readonly ScatterItem[],
  hills: readonly TerrainPiece[],
  index: number,
): Matrix4[] {
  return useMemo(
    () => instanceMatrices(piece, items, hills, waterLift(index)),
    [piece, items, hills, index],
  );
}

type ModelItemsProps = ItemsProps & { item: ScatterItemId };

// req: terrain.drape, terrain.models
/** Items of a loaded model, drawn once it has loaded. */
function ModelItems({ item, piece, items, hills, planes, index }: ModelItemsProps) {
  const { model } = useTerrainModel(item);
  const shape = useMemo(() => (model === undefined ? null : shapeOf(model, item)), [model, item]);
  const matrices = useMatrices(piece, items, hills, index);
  if (shape === null) {
    return null;
  }
  const { geometry, materials } = shape;
  return <Instances {...{ item, geometry, matrices, planes }} templates={materials} />;
}

const builtMaterials = new Map<string, Material[]>();

// req: terrain.looks
/** A built item's material; a pool's is offset in depth as its piece's water is. */
function builtMaterial(item: ProceduralItem, index: number): Material[] {
  const order = 2 * index + 1;
  const key = item === "marsh-pool" ? `${item}:${order}` : item;
  const offset =
    item === "marsh-pool"
      ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 * (order + 1) }
      : {};
  const known = builtMaterials.get(key) ?? [
    new MeshStandardMaterial({ color: proceduralColour(item), roughness: 0.85, ...offset }),
  ];
  builtMaterials.set(key, known);
  return known;
}

type BuiltItemsProps = ItemsProps & { item: ProceduralItem };

// req: terrain.drape, terrain.looks
/** Items built from shapes: fence posts and rails, hedges, walls, pipes, pools and dunes. */
function BuiltItems({ item, piece, items, hills, planes, index }: BuiltItemsProps) {
  const width = piece.size.type === "path" ? piece.size.width : 0;
  const geometry = useMemo(() => proceduralGeometry(item, width), [item, width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const matrices = useMatrices(piece, items, hills, index);
  const templates = builtMaterial(item, index);
  return <Instances {...{ item, geometry, matrices, planes, templates }} />;
}

function byItem(items: readonly ScatterItem[]): [ScatterItemId, ScatterItem[]][] {
  const groups = new Map<ScatterItemId, ScatterItem[]>();
  for (const item of items) {
    groups.set(item.item, [...(groups.get(item.item) ?? []), item]);
  }
  return [...groups];
}

// req: terrain.drape, terrain.looks, terrain.clip
/** The piece's scattered items, each standing on the ground under it. */
export function ScatterItems({ piece, index, hills, planes }: FlatProps & { planes: Plane[] }) {
  const groups = useMemo(() => byItem(scatter(piece)), [piece]);
  return groups.map(([item, items]) =>
    isProcedural(item) ? (
      <BuiltItems key={item} {...{ item, piece, items, hills, planes, index }} />
    ) : (
      <ModelItems key={item} {...{ item, piece, items, hills, planes, index }} />
    ),
  );
}

// req: terrain.drape, terrain.looks, terrain.clip
/** A flat area or a path: its base draped over the ground and its items standing on it. */
export function FlatPiece({ piece, index, hills, planes }: FlatProps & { planes: Plane[] }) {
  return (
    <>
      <DrapedSurface piece={piece} index={index} hills={hills} planes={planes} />
      <ScatterItems piece={piece} index={index} hills={hills} planes={planes} />
    </>
  );
}
