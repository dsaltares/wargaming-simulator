import { Canvas } from "@react-three/fiber";
import { useRef, useState } from "react";
import { FIELD_OF_VIEW } from "#/logic/camera.ts";
import { browserPrefersReducedMotion } from "./dice-animation-edge.ts";
import { DrawHint } from "./draw-hint.tsx";
import { browserPlatform, type ShellShortcuts } from "./game-keys-edge.ts";
import { GameScene } from "./game-scene.tsx";
import { createHoverStore } from "./hover-store.ts";
import { VIEW_SHADOWS, VIEW_TONE_MAPPING } from "./lighting/scene-lighting.tsx";
import { LooseLabel } from "./loose-label.tsx";
import { MeasureLabel } from "./measure-label.tsx";
import { MoveLabel, WheelLabel } from "./move-label.tsx";
import { createOverlayElements, type SceneProps } from "./scene-props.ts";
import { SelectionBox } from "./selection-box.tsx";
import { TerrainLabel } from "./terrain-label.tsx";
import { UnitLabel } from "./unit-label.tsx";

/** R3F's own pointer events stay off: input comes from DOM events on the canvas (design §3). */
const noEvents = () => ({ enabled: false, priority: 0, compute: () => undefined });

type TableViewProps = Omit<SceneProps, "hover" | "elements" | "keys" | "prefersReducedMotion"> &
  ShellShortcuts & {
    /** Whether the player prefers reduced motion; the browser's setting when omitted. Tests pass one. */
    prefersReducedMotion?: () => boolean;
    /** The platform name; the browser's own when omitted. Tests pass one. */
    platform?: string;
  };

// req: table.render, measure.ruler, unit.label, drag.distance, path-draw.points
/** The 3D view of the game. Needs WebGL 2: the app checks for it before mounting this. */
export function TableView({
  platform,
  onSave,
  onLoad,
  onSelectAll,
  onCut,
  onCopy,
  onPaste,
  prefersReducedMotion,
  ...props
}: TableViewProps) {
  const [elements] = useState(createOverlayElements);
  const actions = useRef<ShellShortcuts>({});
  actions.current = { onSave, onLoad, onSelectAll, onCut, onCopy, onPaste };
  const [keys] = useState(() => ({ platform: platform ?? browserPlatform(), actions }));
  const [hover] = useState(createHoverStore);
  const [reducedMotion] = useState(() => prefersReducedMotion ?? browserPrefersReducedMotion);
  // Frames are drawn on demand: R3F draws after every scene change, and an edge with work in
  // progress (held keys, a drag) calls `invalidate()` to keep frames coming. A still scene then
  // costs nothing, which matters under software WebGL and on battery.
  return (
    <>
      <Canvas
        camera={{ fov: FIELD_OF_VIEW, near: 1, far: 20000 }}
        frameloop="demand"
        gl={VIEW_TONE_MAPPING}
        shadows={props.shadowMapSize === undefined ? false : VIEW_SHADOWS}
        events={noEvents}
      >
        <GameScene
          {...props}
          keys={keys}
          prefersReducedMotion={reducedMotion}
          hover={hover}
          elements={elements}
        />
      </Canvas>
      <SelectionBox boxRef={elements.selectionBox} />
      <UnitLabel labelRef={elements.unit} />
      <LooseLabel labelRef={elements.loose} />
      <TerrainLabel labelRef={elements.terrain} />
      <DrawHint terrain={props.terrain} />
      <MeasureLabel
        measure={props.measure}
        store={props.store}
        units={props.units}
        labelRef={elements.measure}
      />
      <MoveLabel
        drag={props.drag}
        store={props.store}
        units={props.units}
        labelRef={elements.move}
      />
      <WheelLabel drag={props.drag} units={props.units} labelRef={elements.wheel} />
    </>
  );
}
