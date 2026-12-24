import type { GameStore } from "@wargaming/core/game-store.ts";
import { type DieKind, type Roll, rerollIndices } from "@wargaming/core/model/dice.ts";
import { useSyncExternalStore } from "react";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DIE_SIZE } from "#/logic/dice-tray.ts";
import { dieMaterials } from "./die-face-art.ts";
import { useGame } from "./game-store-hooks.ts";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";

// req: dice.tray
export const DICE_GROUP_NAME = "dice";
export const DIE_PREFIX = "die:";
const DIE_GEOMETRY = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 2, 2);
/** Dice are never picked. */
const NO_RAYCAST = () => undefined;

function useLatestRoll(store: GameStore): Roll | undefined {
  return useGame(store, ({ rolls }) => rolls.at(-1));
}

type DrawnDie = { name: string; kind: DieKind; failed: boolean };

// req: dice.tray-failed
function drawnDice(roll: Roll | undefined): DrawnDie[] {
  if (roll === undefined) {
    return [];
  }
  const failed = new Set(rerollIndices(roll, "failed"));
  return roll.dice.map((die, i) => ({
    name: `${DIE_PREFIX}${i}`,
    kind: die.kind,
    failed: failed.has(i),
  }));
}

type DiceMeshesProps = { store: GameStore };

// req: dice.tray, dice.tray-failed
/**
 * One `die:<i>` per die of the latest roll, with shared geometry and materials. The dice pose
 * edge places them every frame; failed D6s get the see-through materials.
 */
export function DiceMeshes({ store }: DiceMeshesProps) {
  const roll = useLatestRoll(store);
  const theme = useSyncExternalStore(subscribeToHtmlTheme, htmlTheme);
  const dice = drawnDice(roll);
  return (
    <group name={DICE_GROUP_NAME}>
      {dice.map(({ name, kind, failed }) => (
        <mesh
          key={name}
          name={name}
          geometry={DIE_GEOMETRY}
          material={dieMaterials(kind, theme, failed)}
          raycast={NO_RAYCAST}
        />
      ))}
    </group>
  );
}
