import type { GameStore } from "@wargaming/core/game-store.ts";
import { type RefObject, useMemo, useSyncExternalStore } from "react";
import type { Camera } from "three";
import { moveFeedback } from "#/logic/move-feedback.ts";
import { formatDistance } from "#/logic/units.ts";
import type { DragStore } from "./drag-store.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { placeOver } from "./screen-label.ts";
import type { UnitsStore } from "./units-store.ts";
import { useUnits } from "./units-store-hooks.ts";

export type MoveLabelProps = {
  drag: DragStore;
  store: GameStore;
  units: UnitsStore;
  labelRef: RefObject<HTMLDivElement | null>;
};

// req: drag.distance
/**
 * The distance the drag would move, in the chosen units, over the canvas (design §4). It is
 * raised 24 px so it sits beside the grabbed stand; the label frame edge places and shows it.
 */
export function MoveLabel({ drag, store, units, labelRef }: MoveLabelProps) {
  const state = useSyncExternalStore(drag.subscribe, drag.getDrag);
  const game = useSyncExternalStore(store.subscribe, store.getState);
  const chosen = useUnits(units);
  const text = useMemo(() => {
    const feedback = moveFeedback(state, game);
    return feedback === null ? "" : formatDistance(feedback.length, chosen);
  }, [state, game, chosen]);
  return (
    <div
      ref={labelRef}
      data-testid="move-label"
      hidden
      className="pointer-events-none absolute top-0 left-0 -mt-6 rounded bg-background/85 px-1.5 py-0.5 font-medium text-foreground text-sm shadow-sm"
    >
      {text}
    </div>
  );
}

export type MoveLabelEdgeOptions = {
  canvas: HTMLCanvasElement;
  camera: Camera;
  drag: DragStore;
  store: GameStore;
  label: () => HTMLElement | null;
};

// req: drag.distance, drag.ghost
/** Each frame, puts the label over the grabbed stand's drawn centre, or hides it with no move. */
export function attachMoveLabel(options: MoveLabelEdgeOptions): FrameEdge {
  const { canvas, camera, drag, store, label } = options;
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const feedback = moveFeedback(drag.getDrag(), store.getState());
      element.hidden = feedback === null;
      if (feedback === null) {
        return;
      }
      placeOver(element, feedback.to, canvas, camera);
    },
  };
}
