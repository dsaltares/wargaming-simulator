import type { GameStore } from "@wargaming/core/game-store.ts";
import type { PlanePoint } from "@wargaming/core/model/geometry.ts";
import { useSyncExternalStore } from "react";
import { CircleGeometry, PlaneGeometry } from "three";
import type { RulerEnds } from "../logic/measure.ts";
import { MEASURE_COLOUR } from "./colours.ts";
import type { MeasureStore } from "./measure-store.ts";
import { useRuler } from "./measure-store-hooks.ts";
import { htmlTheme, subscribeToHtmlTheme } from "./theme-class.ts";
import { toThree } from "./three-mapping.ts";

// req: measure.ruler
export const MEASURE_RULER_NAME = "measure-ruler";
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

function MeasureMaterial({ colour }: { colour: string }) {
  // Just above the table: the offset keeps it drawn over the table at any distance.
  return (
    <meshBasicMaterial
      color={colour}
      polygonOffset
      polygonOffsetFactor={-2}
      polygonOffsetUnits={-2}
    />
  );
}

function Dot({ at, colour }: { at: PlanePoint; colour: string }) {
  return (
    <mesh geometry={DOT} position={toThree(at, RULER_HEIGHT)} rotation={FLAT} raycast={NO_RAYCAST}>
      <MeasureMaterial colour={colour} />
    </mesh>
  );
}

// req: measure.ruler
/** A flat strip from end to end with a dot on each end. */
function Ruler({ ends: { from, to }, colour }: { ends: RulerEnds; colour: string }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  // Turning about Three's up axis by the table angle takes Three's +x to that table direction.
  const angle = Math.atan2(dy, dx);
  return (
    <group name={MEASURE_RULER_NAME}>
      <group position={toThree(middle, RULER_HEIGHT)} rotation={[0, angle, 0]}>
        <mesh
          geometry={UNIT_SQUARE}
          rotation={FLAT}
          scale={[Math.max(Math.hypot(dx, dy), MIN_LENGTH), STRIP_WIDTH, 1]}
          raycast={NO_RAYCAST}
        >
          <MeasureMaterial colour={colour} />
        </mesh>
      </group>
      <Dot at={from} colour={colour} />
      <Dot at={to} colour={colour} />
    </group>
  );
}

type MeasureMeshProps = { measure: MeasureStore; store: GameStore };

// req: measure.ruler
/** The shown measurement, or the live one while dragging, in the theme's measure colour. */
export function MeasureMesh({ measure, store }: MeasureMeshProps) {
  const ruler = useRuler(measure, store);
  const theme = useSyncExternalStore(subscribeToHtmlTheme, htmlTheme);
  return ruler === null ? null : <Ruler ends={ruler} colour={MEASURE_COLOUR[theme]} />;
}
