import type { GameStore } from "@wargaming/core/game-store.ts";
import { memo, useMemo, useSyncExternalStore } from "react";
import { type Ghost, moveFeedback } from "#/logic/move-feedback.ts";
import { MEASURE_COLOUR, STAND_COLOUR } from "./colours.ts";
import type { DragStore } from "./drag-store.ts";
import { TableStrip } from "./measure-mesh.tsx";
import { type BaseLook, BaseShape } from "./stand-base.tsx";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { facingToRotationY, toThree } from "./three-mapping.ts";

// req: drag.ghost
export const GHOST_PREFIX = "stand-ghost:";
// req: drag.distance
export const MOVE_LINE_NAME = "move-line";
const GHOST_OPACITY = 0.35;

function ghostMaterial() {
  return (
    <meshStandardMaterial
      color={STAND_COLOUR}
      transparent
      opacity={GHOST_OPACITY}
      depthWrite={false}
    />
  );
}

// req: drag.ghost
// The picker only looks at `stand:` objects; no hits keeps the ghost out of any other raycast.
const GHOST_LOOK: BaseLook = { material: ghostMaterial, frontName: "", raycast: () => undefined };

// req: drag.ghost
/** A dragged stand's footprint, faint, where it started. */
// Its props come from the game state, so a frame of the drag doesn't re-render it.
const GhostMesh = memo(function GhostView({ standId, position, facing, base }: Ghost) {
  return (
    <group
      name={`${GHOST_PREFIX}${standId}`}
      position={toThree(position)}
      rotation={[0, facingToRotationY(facing), 0]}
    >
      <BaseShape base={base} look={GHOST_LOOK} />
    </group>
  );
});

type MoveFeedbackMeshProps = { drag: DragStore; store: GameStore };

// req: drag.ghost, drag.distance
/** While a drag moves stands: a ghost of each at its start, and the move line in measure colour. */
export function MoveFeedbackMesh({ drag, store }: MoveFeedbackMeshProps) {
  const state = useSyncExternalStore(drag.subscribe, drag.getDrag);
  const game = useSyncExternalStore(store.subscribe, store.getState);
  const feedback = useMemo(() => moveFeedback(state, game), [state, game]);
  const colour = MEASURE_COLOUR[useSyncExternalStore(subscribeToHtmlTheme, htmlTheme)];
  if (feedback === null) {
    return null;
  }
  return (
    <>
      {feedback.ghosts.map((ghost) => (
        <GhostMesh key={ghost.standId} {...ghost} />
      ))}
      <group name={MOVE_LINE_NAME}>
        <TableStrip from={feedback.from} to={feedback.to} colour={colour} />
      </group>
    </>
  );
}
