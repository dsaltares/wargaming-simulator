import type { Table } from "@wargaming/core/model/game-state.ts";
import { TABLE_COLOUR } from "./colours.ts";

/** How far the table board reaches below its top face, in mm. */
const TABLE_THICKNESS = 18;

type TableMeshProps = { table: Table };

// req: table.render
/** The table: a board whose top face is the state's width × depth at height 0. */
export function TableMesh({ table }: TableMeshProps) {
  return (
    <mesh name="table" position={[0, -TABLE_THICKNESS / 2, 0]}>
      <boxGeometry args={[table.width, TABLE_THICKNESS, table.depth]} />
      <meshStandardMaterial color={TABLE_COLOUR} />
    </mesh>
  );
}
