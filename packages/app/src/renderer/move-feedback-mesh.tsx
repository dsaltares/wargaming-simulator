import type { GameStore } from "@wargaming/core/game-store.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import type { ComponentProps } from "react";
import { memo, useMemo, useSyncExternalStore } from "react";
import { useStore } from "zustand/react";
import { type Ghost, moveFeedback } from "#/logic/move-feedback.ts";
import { wheelArc } from "#/logic/wheel-feedback.ts";
import { MEASURE_COLOUR, STAND_COLOUR } from "./colours.ts";
import type { DragStore } from "./drag-store.ts";
import { useGame } from "./game-store-hooks.ts";
import { groundPose } from "./ground-pose.ts";
import { TableStrip } from "./measure-mesh.tsx";
import { OVERLAY_RENDER_ORDER } from "./overlay.ts";
import { type BaseLook, BaseShape } from "./stand-base.tsx";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";

// req: drag.ghost
export const GHOST_PREFIX = "stand-ghost:";
// req: drag.distance
export const MOVE_LINE_NAME = "move-line";
// req: snap.contact-line
export const CONTACT_LINE_NAME = "contact-line";
// req: wheel.feedback
export const WHEEL_ARC_NAME = "wheel-arc";
const GHOST_OPACITY = 0.35;

function ghostMaterial() {
  return (
    <meshStandardMaterial
      color={STAND_COLOUR}
      transparent
      opacity={GHOST_OPACITY}
      depthTest={false}
      depthWrite={false}
    />
  );
}

// req: drag.ghost
// The picker only looks at `stand:` objects; no hits keeps the ghost out of any other raycast.
const GHOST_LOOK: BaseLook = {
  material: ghostMaterial,
  frontName: "",
  raycast: () => undefined,
  renderOrder: OVERLAY_RENDER_ORDER,
};

type GhostProps = Ghost & { terrain: readonly TerrainPiece[] };

// req: drag.ghost, terrain.render, ground.stands
/** A dragged stand's footprint, faint, where it started, drawn over any hill. */
// Its props come from the game state, so a frame of the drag doesn't re-render it.
const GhostMesh = memo(function GhostView({
  standId,
  position,
  facing,
  base,
  terrain,
}: GhostProps) {
  const pose = groundPose(terrain, position, facing);
  return (
    <group
      name={`${GHOST_PREFIX}${standId}`}
      position={pose.position}
      quaternion={pose.quaternion}
      renderOrder={OVERLAY_RENDER_ORDER}
    >
      <BaseShape base={base} look={GHOST_LOOK} />
    </group>
  );
});

type GhostsProps = {
  ghosts: readonly Omit<ComponentProps<typeof GhostMesh>, "terrain">[];
  terrain: readonly TerrainPiece[];
};

// req: drag.ghost
function Ghosts({ ghosts, terrain }: GhostsProps) {
  return ghosts.map((ghost) => <GhostMesh key={ghost.standId} {...ghost} terrain={terrain} />);
}

type MoveFeedbackMeshProps = { drag: DragStore; store: GameStore };

// req: drag.ghost, drag.distance, snap.contact-line
/**
 * While a drag moves stands: a ghost of each at its start, the move line in measure colour and,
 * while snapped, the contact line along the touching stretch in the same colour.
 */
export function MoveFeedbackMesh({ drag, store }: MoveFeedbackMeshProps) {
  const state = useStore(drag, (view) => view.drag);
  const game = useGame(store);
  const feedback = useMemo(() => moveFeedback(state, game), [state, game]);
  const colour = MEASURE_COLOUR[useSyncExternalStore(subscribeToHtmlTheme, htmlTheme)];
  if (feedback === null) {
    return null;
  }
  return (
    <>
      <Ghosts ghosts={feedback.ghosts} terrain={game.terrain} />
      <group name={MOVE_LINE_NAME} renderOrder={OVERLAY_RENDER_ORDER}>
        <TableStrip from={feedback.from} to={feedback.to} colour={colour} />
      </group>
      {feedback.contact !== null && (
        <group name={CONTACT_LINE_NAME} renderOrder={OVERLAY_RENDER_ORDER}>
          <TableStrip from={feedback.contact.from} to={feedback.contact.to} colour={colour} />
        </group>
      )}
    </>
  );
}

// req: wheel.feedback, drag.ghost
/** While wheeling: a ghost of each wheeled stand at its start, and the arc in measure colour. */
export function WheelFeedbackMesh({ drag, store }: MoveFeedbackMeshProps) {
  const feedback = useStore(drag, (view) => view.wheel);
  const game = useGame(store);
  const arc = useMemo(() => (feedback === null ? [] : wheelArc(feedback)), [feedback]);
  const colour = MEASURE_COLOUR[useSyncExternalStore(subscribeToHtmlTheme, htmlTheme)];
  if (feedback === null) {
    return null;
  }
  return (
    <>
      <Ghosts ghosts={feedback.ghosts} terrain={game.terrain} />
      <group name={WHEEL_ARC_NAME} renderOrder={OVERLAY_RENDER_ORDER}>
        {arc.slice(1).map((to, index) => (
          <TableStrip key={`${to.x},${to.y}`} from={arc[index] ?? to} to={to} colour={colour} />
        ))}
      </group>
    </>
  );
}
