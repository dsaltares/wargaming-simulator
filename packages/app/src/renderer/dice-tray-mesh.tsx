import type { Table } from "@wargaming/core/model/game-state.ts";
import { TRAY_FLOOR, trayRect } from "#/logic/dice-tray.ts";
import { TRAY_FELT_COLOUR, TRAY_RIM_COLOUR } from "./colours.ts";
import { toThree } from "./three-mapping.ts";

export const DICE_TRAY_NAME = "dice-tray";
const FLOOR_THICKNESS = 4;
const RIM = 10;

type Wall = { x: number; y: number; width: number; depth: number };

/** The rim's four walls, inside the tray's footprint, relative to its centre. */
function walls(width: number, depth: number): Wall[] {
  const inner = depth - 2 * RIM;
  return [
    { x: 0, y: (depth - RIM) / 2, width, depth: RIM },
    { x: 0, y: -(depth - RIM) / 2, width, depth: RIM },
    { x: (width - RIM) / 2, y: 0, width: RIM, depth: inner },
    { x: -(width - RIM) / 2, y: 0, width: RIM, depth: inner },
  ];
}

type DiceTrayMeshProps = { table: Table };

// req: dice.tray
/** The dice tray west of the table: a felt floor at the tray's height and a 10 mm rim. */
export function DiceTrayMesh({ table }: DiceTrayMeshProps) {
  const { centre, width, depth } = trayRect(table);
  return (
    <group name={DICE_TRAY_NAME} position={toThree(centre, TRAY_FLOOR)}>
      <mesh position={[0, -FLOOR_THICKNESS / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, FLOOR_THICKNESS, depth]} />
        <meshStandardMaterial color={TRAY_FELT_COLOUR} />
      </mesh>
      {walls(width, depth).map((wall) => (
        <mesh
          key={`${wall.x},${wall.y}`}
          position={toThree(wall, RIM / 2)}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[wall.width, RIM, wall.depth]} />
          <meshStandardMaterial color={TRAY_RIM_COLOUR} />
        </mesh>
      ))}
    </group>
  );
}
