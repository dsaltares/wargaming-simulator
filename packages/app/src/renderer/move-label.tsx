import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { type RefObject, useMemo } from "react";
import type { Camera } from "three";
import { useStore } from "zustand/react";
import { moveFeedback } from "#/logic/move-feedback.ts";
import { formatDistance } from "#/logic/units.ts";
import type { DragStore } from "./drag-store.ts";
import type { FrameEdge } from "./frame-loop.tsx";
import { useGame } from "./game-store-hooks.ts";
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
  const state = useStore(drag, (view) => view.drag);
  const game = useGame(store);
  const chosen = useUnits(units);
  const text = useMemo(() => {
    const feedback = moveFeedback(state, game);
    return feedback === null ? "" : formatDistance(feedback.length, chosen);
  }, [state, game, chosen]);
  return <DistanceLabel labelRef={labelRef} testId="move-label" text={text} />;
}

export type WheelLabelProps = Omit<MoveLabelProps, "store">;

// req: wheel.feedback
/** The arc length the wheel would cover, in the chosen units, beside its travelling corner. */
export function WheelLabel({ drag, units, labelRef }: WheelLabelProps) {
  const feedback = useStore(drag, (view) => view.wheel);
  const chosen = useUnits(units);
  const text = feedback === null ? "" : formatDistance(feedback.distanceMm, chosen);
  return <DistanceLabel labelRef={labelRef} testId="wheel-label" text={text} />;
}

type DistanceLabelProps = {
  labelRef: RefObject<HTMLDivElement | null>;
  testId: string;
  text: string;
};

// req: drag.distance, wheel.feedback
function DistanceLabel({ labelRef, testId, text }: DistanceLabelProps) {
  return (
    <div
      ref={labelRef}
      data-testid={testId}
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
  const { drag, store } = options;
  return attachDistanceLabel(
    options,
    () => moveFeedback(drag.getState().drag, store.getState())?.to,
  );
}

export type WheelLabelEdgeOptions = Omit<MoveLabelEdgeOptions, "store">;

// req: wheel.feedback
/** Each frame, puts the label over the travelling front corner's drawn place, or hides it. */
export function attachWheelLabel(options: WheelLabelEdgeOptions): FrameEdge {
  return attachDistanceLabel(options, () => options.drag.getState().wheel?.to);
}

function attachDistanceLabel(
  { canvas, camera, label }: WheelLabelEdgeOptions,
  anchor: () => PlanePoint | undefined,
): FrameEdge {
  return {
    update() {
      const element = label();
      if (element === null) {
        return;
      }
      const at = anchor();
      element.hidden = at === undefined;
      if (at !== undefined) {
        placeOver(element, at, canvas, camera);
      }
    },
  };
}
