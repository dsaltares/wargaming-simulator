import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { BufferGeometry, CircleGeometry, Float32BufferAttribute, PlaneGeometry } from "three";
import type { RangeRing, RulerEnds } from "#/logic/measure.ts";
import { MEASURE_COLOUR } from "./colours.ts";
import type { MeasureStore } from "./measure-store.ts";
import { useRange, useRuler } from "./measure-store-hooks.ts";
import { OVERLAY_RENDER_ORDER } from "./overlay.ts";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { toThree } from "./three-mapping.ts";

// req: measure.ruler
export const MEASURE_RULER_NAME = "measure-ruler";
// req: measure.range
export const MEASURE_RING_NAME = "measure-ring";
/** How high above the table the ruler lies, in mm. */
const RULER_HEIGHT = 0.5;
const STRIP_WIDTH = 1.5;
const DOT_DIAMETER = 3;
const UNIT_SQUARE = new PlaneGeometry(1, 1);
const DOT = new CircleGeometry(DOT_DIAMETER / 2, 32);
/** A zero-length strip would have a singular matrix. */
const MIN_LENGTH = 1e-3;
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];
/** Measurements never take pointer hits: they belong to the stands and the table. */
const NO_RAYCAST = () => undefined;

// req: terrain.render
/** Drawn over the table and any hill: overlays skip the depth test. */
function MeasureMaterial({ colour }: { colour: string }) {
  return <meshBasicMaterial color={colour} depthTest={false} depthWrite={false} />;
}

function Dot({ at, colour }: { at: PlanePoint; colour: string }) {
  return (
    <mesh
      geometry={DOT}
      position={toThree(at, RULER_HEIGHT)}
      rotation={FLAT}
      raycast={NO_RAYCAST}
      renderOrder={OVERLAY_RENDER_ORDER}
    >
      <MeasureMaterial colour={colour} />
    </mesh>
  );
}

type TableStripProps = { from: PlanePoint; to: PlanePoint; colour: string };

// req: measure.ruler, drag.distance
/** A flat strip on the table from end to end, just above it. */
export function TableStrip({ from, to, colour }: TableStripProps) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  // Turning about Three's up axis by the table angle takes Three's +x to that table direction.
  const angle = Math.atan2(dy, dx);
  return (
    <group
      position={toThree(middle, RULER_HEIGHT)}
      rotation={[0, angle, 0]}
      renderOrder={OVERLAY_RENDER_ORDER}
    >
      <mesh
        geometry={UNIT_SQUARE}
        rotation={FLAT}
        scale={[Math.max(Math.hypot(dx, dy), MIN_LENGTH), STRIP_WIDTH, 1]}
        raycast={NO_RAYCAST}
      >
        <MeasureMaterial colour={colour} />
      </mesh>
    </group>
  );
}

// req: measure.ruler
/** A flat strip from end to end with a dot on each end. */
function Ruler({ ends: { from, to }, colour }: { ends: RulerEnds; colour: string }) {
  return (
    <group name={MEASURE_RULER_NAME} renderOrder={OVERLAY_RENDER_ORDER}>
      <TableStrip from={from} to={to} colour={colour} />
      <Dot at={from} colour={colour} />
      <Dot at={to} colour={colour} />
    </group>
  );
}

// req: measure.range
/** A closed line through the ring's points, drawn whole even beyond the table. */
function Ring({ ring: { points }, colour }: { ring: RangeRing; colour: string }) {
  const geometry = useMemo(() => {
    const positions = points.flatMap((point) => toThree(point, RULER_HEIGHT));
    return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(positions, 3));
  }, [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineLoop
      name={MEASURE_RING_NAME}
      geometry={geometry}
      raycast={NO_RAYCAST}
      renderOrder={OVERLAY_RENDER_ORDER}
    >
      <lineBasicMaterial color={colour} depthTest={false} />
    </lineLoop>
  );
}

type MeasureMeshProps = { measure: MeasureStore; store: GameStore };

// req: measure.ruler, measure.range
/** The shown measurement, or the live one while dragging, in the theme's measure colour. */
export function MeasureMesh({ measure, store }: MeasureMeshProps) {
  const ruler = useRuler(measure, store);
  const range = useRange(measure, store);
  const colour = MEASURE_COLOUR[useSyncExternalStore(subscribeToHtmlTheme, htmlTheme)];
  if (ruler !== null) {
    return <Ruler ends={ruler} colour={colour} />;
  }
  return range === null ? null : <Ring ring={range} colour={colour} />;
}
