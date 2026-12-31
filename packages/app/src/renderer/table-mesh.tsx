import { useThree } from "@react-three/fiber";
import type { Table } from "@wargaming/core/model/game-state.ts";
import { useEffect, useMemo } from "react";
import { MeshStandardMaterial, type Texture } from "three";
import { MATS } from "#/logic/mats.ts";
import { TABLE_EDGE_COLOUR, UNTINTED } from "./colours.ts";
import { useMatTexture } from "./mat-texture-context.tsx";

/** How far the table board reaches below its top face, in mm. */
const TABLE_THICKNESS = 18;

/** One copy of the mat's texture covers this many mm across and deep. */
const MAT_TILE_SIZE = 300;

/** In Three's box face order (+x, -x, +y, -y, +z, -z), the top face is the third. */
export const TOP_FACE = 2;

type TableMeshProps = { table: Table };

// req: mat.render
/** Repeats the texture every 300 mm from the south-west corner, sharp at grazing angles. */
function tile(texture: Texture, table: Table, anisotropy: number): void {
  texture.repeat.set(table.width / MAT_TILE_SIZE, table.depth / MAT_TILE_SIZE);
  if (texture.anisotropy !== anisotropy) {
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
  }
}

// req: mat.render, mat.fallback, terrain.render
/**
 * The mat's matte material: its texture once loaded, its base colour until then or if it failed.
 * The texture repeats every 300 mm across UVs that run 0 to 1 over the table, from its south-west.
 */
export function useMatMaterial(table: Table): MeshStandardMaterial {
  const { texture } = useMatTexture(table.mat);
  const anisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const colour = MATS[table.mat].colour;
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: texture === undefined ? colour : UNTINTED,
        map: texture ?? null,
        roughness: 1,
        metalness: 0,
      }),
    [texture, colour],
  );
  useMemo(() => texture && tile(texture, table, anisotropy), [texture, table, anisotropy]);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

function useEdgeMaterial(): MeshStandardMaterial {
  const material = useMemo(() => new MeshStandardMaterial({ color: TABLE_EDGE_COLOUR }), []);
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

// req: table.render, mat.render
/** The table: a board whose top face is the state's width × depth at height 0, showing its mat. */
export function TableMesh({ table }: TableMeshProps) {
  const top = useMatMaterial(table);
  const edge = useEdgeMaterial();
  const materials = useMemo(
    () => Array.from({ length: 6 }, (_, face) => (face === TOP_FACE ? top : edge)),
    [top, edge],
  );
  return (
    <mesh
      name="table"
      position={[0, -TABLE_THICKNESS / 2, 0]}
      material={materials}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[table.width, TABLE_THICKNESS, table.depth]} />
    </mesh>
  );
}
