import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { type Category, TERRAIN_KINDS } from "@wargaming/core/model/terrain-kinds.ts";
import { memo, useEffect, useMemo } from "react";
import { type Material, Mesh, MeshStandardMaterial, type Object3D, type Plane } from "three";
import { PACK_TERRAIN } from "#/logic/packs/terrain.ts";
import { CATEGORIES_INFO } from "#/logic/terrain-catalog.ts";
import { TERRAIN_BASE_COLOURS } from "#/renderer/colours.ts";
import { useEdgePlanes, useLocalClipping } from "#/renderer/edge-planes.ts";
import { useHills, useTable, useTerrainIds, useTerrainPiece } from "#/renderer/game-store-hooks.ts";
import { usePack } from "#/renderer/pack-hooks.ts";
import { useMatMaterial } from "#/renderer/table-mesh.tsx";
import type { TerrainStore } from "#/renderer/terrain-store.ts";
import { useIsPieceSelected } from "#/renderer/terrain-store-hooks.ts";
import { facingToRotationY, toThree } from "#/renderer/three-mapping.ts";
import { HillCrestLine } from "#/renderer/triumph/hill-crest.tsx";
import { DRAWING_ORDER_STEP, FlatPiece, ScatterItems } from "./flat-piece.tsx";
import { hillGeometry } from "./hill-geometry.ts";
import { useTerrainModel } from "./model-cache-context.tsx";
import { type Footprint, fitToFootprint } from "./model-fit.ts";
import { PickProxy } from "./pick-proxy.tsx";
import { TerrainHighlight } from "./terrain-highlight.tsx";

// req: terrain.render
export const TERRAIN_PREFIX = "terrain:";

type TableSize = Pick<Table, "width" | "depth">;
type TerrainLook = {
  tableSize: TableSize;
  hillMaterial: Material;
  edgePlanes: Plane[];
  crestLines: boolean;
};

// req: terrain.render
export const HILL_NAME = "terrain-hill";
// req: terrain.models
export const PLACEHOLDER_HEIGHT = 30;
export const PLACEHOLDER_NAME = "placeholder";
// req: terrain-select.click
/** How tall a flat piece's pick proxy is, and the lift per place in `terrain`, as drawn. */
const FLAT_PICK_HEIGHT = 5;

// req: terrain.looks, terrain.clip, light.shadow-clip
/** Bare rock for a steep hill's sides, cut at the table's edges. */
function useRockMaterial(planes: Plane[]): Material {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: TERRAIN_BASE_COLOURS.bareRock,
        roughness: 0.95,
        clippingPlanes: planes,
        clipShadows: true,
      }),
    [planes],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

type HillMeshProps = { store: GameStore; piece: TerrainPiece; index: number; look: TerrainLook };

// req: terrain.render, terrain.looks, light.casters
/**
 * A hill: its heightfield in the table's mat, a steep hill's sides in bare rock, and its
 * scattered items standing on it.
 */
function HillMesh({ store, piece, index, look }: HillMeshProps) {
  const hills = useHills(store);
  const geometry = useMemo(() => hillGeometry(piece, look.tableSize), [piece, look.tableSize]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const rock = useRockMaterial(look.edgePlanes);
  const material = piece.kind === "steep-hill" ? [look.hillMaterial, rock] : look.hillMaterial;
  return (
    <>
      <mesh name={HILL_NAME} geometry={geometry} material={material} castShadow receiveShadow />
      <ScatterItems piece={piece} index={index} hills={hills} planes={look.edgePlanes} />
    </>
  );
}

type ModelKind = { category: Category; size: { width: number; depth: number } };

// req: terrain.models, light.shadow-follow, light.casters, light.shadow-clip
/** A box over the model's footprint, standing on the ground. */
function Placeholder({ kind, look }: { kind: ModelKind; look: TerrainLook }) {
  const { category, size } = kind;
  return (
    <mesh
      name={PLACEHOLDER_NAME}
      position={[0, PLACEHOLDER_HEIGHT / 2, 0]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[size.width, PLACEHOLDER_HEIGHT, size.depth]} />
      <meshStandardMaterial
        color={CATEGORIES_INFO[category].colour}
        clippingPlanes={look.edgePlanes}
        clipShadows
      />
    </mesh>
  );
}

// req: terrain.clip, light.shadow-follow, light.casters, light.shadow-clip
/**
 * The piece's own copy of a cached model, its materials copied too and cut at the planes, and
 * its meshes casting and receiving shadows.
 */
function clippedClone(
  model: Object3D,
  planes: Plane[],
): { object: Object3D; materials: Material[] } {
  const object = model.clone();
  const materials: Material[] = [];
  const clip = (material: Material) => {
    const copy = material.clone();
    copy.clippingPlanes = planes;
    copy.clipShadows = true;
    materials.push(copy);
    return copy;
  };
  object.traverse((child) => {
    if (child instanceof Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.material = Array.isArray(child.material)
        ? child.material.map(clip)
        : clip(child.material);
    }
  });
  return { object, materials };
}

type LoadedModelProps = { model: Object3D; footprint: Footprint; look: TerrainLook };

// req: terrain.models, terrain.clip, terrain.render
/** The loaded model, fitted to the footprint and cut at the table's edges. */
function LoadedModel({ model, footprint, look }: LoadedModelProps) {
  // One memo, so each copy is fitted in its own group (StrictMode runs memos twice).
  const clone = useMemo(() => {
    const { object, materials } = clippedClone(model, look.edgePlanes);
    return { fitted: fitToFootprint(object, footprint), materials };
  }, [model, footprint, look.edgePlanes]);
  useEffect(
    () => () => {
      for (const material of clone.materials) {
        material.dispose();
      }
    },
    [clone],
  );
  return <primitive object={clone.fitted} />;
}

type ModelMeshProps = { store: GameStore; piece: TerrainPiece; kind: ModelKind; look: TerrainLook };

// req: terrain.models
/** A model piece: its model once loaded, the placeholder box until then or if it fails. */
function ModelMesh({ store, piece, kind, look }: ModelMeshProps) {
  const { model } = useTerrainModel(piece.kind);
  const hills = useHills(store);
  return (
    <group
      position={toThree(piece.position, groundHeight(hills, piece.position))}
      rotation={[0, facingToRotationY(piece.facing), 0]}
    >
      {model === undefined ? (
        <Placeholder kind={kind} look={look} />
      ) : (
        <LoadedModel model={model} footprint={kind.size} look={look} />
      )}
    </group>
  );
}

// req: terrain-select.click
/**
 * The height a piece is drawn to: a hill's own, a model's placeholder box, or a flat piece's
 * 5 mm lifted by its place in `terrain`, so the one drawn on top is nearer the camera.
 */
export function pickHeight(piece: TerrainPiece, index: number): number {
  const { size } = piece;
  if (size.type === "model") {
    return PLACEHOLDER_HEIGHT;
  }
  if (size.type === "area" && size.height !== undefined) {
    return size.height;
  }
  return FLAT_PICK_HEIGHT + DRAWING_ORDER_STEP * index;
}

type FlatPieceMeshProps = {
  store: GameStore;
  piece: TerrainPiece;
  index: number;
  look: TerrainLook;
};

// req: terrain.drape
/** A flat area or a path, following the hills under it. */
function FlatPieceMesh({ store, piece, index, look }: FlatPieceMeshProps) {
  const hills = useHills(store);
  return <FlatPiece piece={piece} index={index} hills={hills} planes={look.edgePlanes} />;
}

type PiecePickProps = { store: GameStore; piece: TerrainPiece; index: number };

// req: terrain-select.click
/** The piece's pick proxy, a model's standing on the ground under its centre as the model does. */
function PiecePick({ store, piece, index }: PiecePickProps) {
  const hills = useHills(store);
  const base = piece.size.type === "model" ? groundHeight(hills, piece.position) : 0;
  return <PickProxy piece={piece} height={pickHeight(piece, index)} base={base} />;
}

type TerrainPieceMeshProps = {
  store: GameStore;
  terrain: TerrainStore;
  id: EntityId;
  index: number;
  look: TerrainLook;
};

// req: terrain.render, terrain.drape, terrain-select.click, terrain-select.highlight, pack.crest
/**
 * One piece: the `terrain:<id>` group, holding its look, a hill's crest line and its pick proxy
 * in table coordinates, and its outline while selected as a sibling, so the group's bounds stay
 * the piece's. It subscribes to its own piece, so changing it re-renders only this.
 */
const TerrainPieceMesh = memo(function TerrainPieceView({
  store,
  terrain,
  id,
  index,
  look,
}: TerrainPieceMeshProps) {
  const piece = useTerrainPiece(store, id);
  const selected = useIsPieceSelected(terrain, id);
  if (piece === undefined) {
    return null;
  }
  const kind = TERRAIN_KINDS[piece.kind];
  const isHill = kind.category === "hill";
  return (
    <>
      <group name={`${TERRAIN_PREFIX}${piece.id}`}>
        {isHill && <HillMesh store={store} piece={piece} index={index} look={look} />}
        {isHill && look.crestLines && <HillCrestLine piece={piece} planes={look.edgePlanes} />}
        {kind.type === "model" && <ModelMesh store={store} piece={piece} kind={kind} look={look} />}
        {kind.type !== "model" && !isHill && (
          <FlatPieceMesh store={store} piece={piece} index={index} look={look} />
        )}
        <PiecePick store={store} piece={piece} index={index} />
      </group>
      {selected && <TerrainHighlight store={store} piece={piece} planes={look.edgePlanes} />}
    </>
  );
});

// req: terrain.render, terrain.clip, terrain.models, terrain-select.highlight, pack.crest, light.shadow-clip
/** The game's terrain, in `terrain` order, cut at the table's edges. */
export function TerrainLayer({ store, terrain }: { store: GameStore; terrain: TerrainStore }) {
  const table = useTable(store);
  const ids = useTerrainIds(store);
  const planes = useEdgePlanes(table);
  const hillMaterial = useMatMaterial(table);
  const crestLines = PACK_TERRAIN[usePack(store).id].crestLines;
  useLocalClipping();
  useMemo(() => {
    hillMaterial.clippingPlanes = planes;
    hillMaterial.clipShadows = true;
  }, [hillMaterial, planes]);
  const { width, depth } = table;
  const look = useMemo(
    () => ({ tableSize: { width, depth }, hillMaterial, edgePlanes: planes, crestLines }),
    [width, depth, hillMaterial, planes, crestLines],
  );
  return (
    <>
      {ids.map((id, index) => (
        <TerrainPieceMesh
          key={id}
          store={store}
          terrain={terrain}
          id={id}
          index={index}
          look={look}
        />
      ))}
    </>
  );
}
