import { useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import { groundHeight } from "@wargaming/core/model/ground.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { type Category, TERRAIN_KINDS } from "@wargaming/core/model/terrain-kinds.ts";
import { memo, useEffect, useMemo } from "react";
import { type Material, Mesh, type Object3D, Plane, Vector3 } from "three";
import { CATEGORIES_INFO } from "#/logic/terrain-catalog.ts";
import { useHills, useTable, useTerrainIds, useTerrainPiece } from "#/renderer/game-store-hooks.ts";
import { useMatMaterial } from "#/renderer/table-mesh.tsx";
import { facingToRotationY, toThree } from "#/renderer/three-mapping.ts";
import { hillGeometry } from "./hill-geometry.ts";
import { useTerrainModel } from "./model-cache-context.tsx";

// req: terrain.render
export const TERRAIN_PREFIX = "terrain:";

// req: terrain.clip
/** One plane per table edge, each keeping the table's side; moved in place when the table changes. */
function useEdgePlanes(table: Table): Plane[] {
  const planes = useMemo(
    () => [
      new Plane(new Vector3(-1, 0, 0)),
      new Plane(new Vector3(1, 0, 0)),
      new Plane(new Vector3(0, 0, -1)),
      new Plane(new Vector3(0, 0, 1)),
    ],
    [],
  );
  useMemo(() => {
    const [east, west, south, north] = planes;
    east?.set(east.normal, table.width / 2);
    west?.set(west.normal, table.width / 2);
    south?.set(south.normal, table.depth / 2);
    north?.set(north.normal, table.depth / 2);
  }, [planes, table.width, table.depth]);
  return planes;
}

// req: terrain.clip
function useLocalClipping(): void {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    gl.localClippingEnabled = true;
  }, [gl]);
}

type TableSize = Pick<Table, "width" | "depth">;
type TerrainLook = {
  tableSize: TableSize;
  hillMaterial: Material;
  edgePlanes: Plane[];
};

// req: terrain.models
export const PLACEHOLDER_HEIGHT = 30;
export const PLACEHOLDER_NAME = "placeholder";

// req: terrain.render
/** A hill: its heightfield in the table's mat. */
function HillMesh({ piece, look }: { piece: TerrainPiece; look: TerrainLook }) {
  const geometry = useMemo(() => hillGeometry(piece, look.tableSize), [piece, look.tableSize]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={look.hillMaterial} />;
}

type ModelKind = { category: Category; size: { width: number; depth: number } };

// req: terrain.models
/** A box over the model's footprint, standing on the ground. */
function Placeholder({ kind, look }: { kind: ModelKind; look: TerrainLook }) {
  const { category, size } = kind;
  return (
    <mesh name={PLACEHOLDER_NAME} position={[0, PLACEHOLDER_HEIGHT / 2, 0]}>
      <boxGeometry args={[size.width, PLACEHOLDER_HEIGHT, size.depth]} />
      <meshStandardMaterial
        color={CATEGORIES_INFO[category].colour}
        clippingPlanes={look.edgePlanes}
      />
    </mesh>
  );
}

// req: terrain.clip
/** The piece's own copy of a cached model, its materials copied too and cut at the planes. */
function clippedClone(
  model: Object3D,
  planes: Plane[],
): { object: Object3D; materials: Material[] } {
  const object = model.clone();
  const materials: Material[] = [];
  const clip = (material: Material) => {
    const copy = material.clone();
    copy.clippingPlanes = planes;
    materials.push(copy);
    return copy;
  };
  object.traverse((child) => {
    if (child instanceof Mesh) {
      child.material = Array.isArray(child.material)
        ? child.material.map(clip)
        : clip(child.material);
    }
  });
  return { object, materials };
}

// req: terrain.models, terrain.clip
/** The loaded model, cut at the table's edges. */
function LoadedModel({ model, look }: { model: Object3D; look: TerrainLook }) {
  const clone = useMemo(() => clippedClone(model, look.edgePlanes), [model, look.edgePlanes]);
  useEffect(
    () => () => {
      for (const material of clone.materials) {
        material.dispose();
      }
    },
    [clone],
  );
  return <primitive object={clone.object} />;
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
        <LoadedModel model={model} look={look} />
      )}
    </group>
  );
}

type TerrainPieceMeshProps = { store: GameStore; id: EntityId; look: TerrainLook };

// req: terrain.render
/**
 * One piece: the `terrain:<id>` group, holding its look in table coordinates. It subscribes to
 * its own piece, so changing it re-renders only this. Flat areas and paths are drawn later.
 */
const TerrainPieceMesh = memo(function TerrainPieceView({
  store,
  id,
  look,
}: TerrainPieceMeshProps) {
  const piece = useTerrainPiece(store, id);
  if (piece === undefined) {
    return null;
  }
  const kind = TERRAIN_KINDS[piece.kind];
  return (
    <group name={`${TERRAIN_PREFIX}${piece.id}`}>
      {piece.kind === "hill" && <HillMesh piece={piece} look={look} />}
      {kind.type === "model" && <ModelMesh store={store} piece={piece} kind={kind} look={look} />}
    </group>
  );
});

// req: terrain.render, terrain.clip, terrain.models
/** The game's terrain, in `terrain` order, cut at the table's edges. */
export function TerrainLayer({ store }: { store: GameStore }) {
  const table = useTable(store);
  const ids = useTerrainIds(store);
  const planes = useEdgePlanes(table);
  const hillMaterial = useMatMaterial(table);
  useLocalClipping();
  useMemo(() => {
    hillMaterial.clippingPlanes = planes;
  }, [hillMaterial, planes]);
  const { width, depth } = table;
  const look = useMemo(
    () => ({ tableSize: { width, depth }, hillMaterial, edgePlanes: planes }),
    [width, depth, hillMaterial, planes],
  );
  return (
    <>
      {ids.map((id) => (
        <TerrainPieceMesh key={id} store={store} id={id} look={look} />
      ))}
    </>
  );
}
