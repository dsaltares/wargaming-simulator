import { useThree } from "@react-three/fiber";
import type { GameStore } from "@wargaming/core/game-store.ts";
import type { Table } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { memo, useEffect, useMemo } from "react";
import { type Material, Plane, Vector3 } from "three";
import { useTable, useTerrainIds, useTerrainPiece } from "#/renderer/game-store-hooks.ts";
import { useMatMaterial } from "#/renderer/table-mesh.tsx";
import { hillGeometry } from "./hill-geometry.ts";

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
type TerrainLook = { tableSize: TableSize; hillMaterial: Material };

// req: terrain.render
/** A hill: its heightfield in the table's mat. */
function HillMesh({ piece, look }: { piece: TerrainPiece; look: TerrainLook }) {
  const geometry = useMemo(() => hillGeometry(piece, look.tableSize), [piece, look.tableSize]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={look.hillMaterial} />;
}

type TerrainPieceMeshProps = { store: GameStore; id: EntityId; look: TerrainLook };

// req: terrain.render
/**
 * One piece: the `terrain:<id>` group, holding its look in table coordinates. It subscribes to
 * its own piece, so changing it re-renders only this. Kinds other than hills are drawn later.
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
  return (
    <group name={`${TERRAIN_PREFIX}${piece.id}`}>
      {piece.kind === "hill" && <HillMesh piece={piece} look={look} />}
    </group>
  );
});

// req: terrain.render, terrain.clip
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
    () => ({ tableSize: { width, depth }, hillMaterial }),
    [width, depth, hillMaterial],
  );
  return (
    <>
      {ids.map((id) => (
        <TerrainPieceMesh key={id} store={store} id={id} look={look} />
      ))}
    </>
  );
}
