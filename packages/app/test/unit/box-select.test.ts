import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  NEW_GAME_UNIT_ID,
  newGame,
  REGIMENT_STAND_IDS,
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitId,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  type BoxEvent,
  type BoxState,
  boxRect,
  caughtStandIds,
  IDLE_BOX,
  type Projection,
  reduceBox,
} from "#/logic/box-select.ts";
import type { TablePoint } from "#/logic/camera-input.ts";
import {
  NOTHING_SELECTED,
  reduceSelection,
  type Selection,
  type SelectionEvent,
} from "#/logic/selection.ts";

const SQUARE_25 = { shape: "rect", width: 25, depth: 25 } as const;
const [S1 = "", , , , S5 = "", S6 = "", S7 = ""] = REGIMENT_STAND_IDS;

/** A top-down view of a 1280 × 720 px canvas, 2 mm a pixel, the table origin at its centre. */
const topDown: Projection = ({ x, y }) => ({ x: 640 + x / 2, y: 360 - y / 2 });

/** The top-down view turned by yaw 45°. */
const turned45: Projection = ({ x, y }) =>
  topDown({ x: (x - y) * Math.SQRT1_2, y: (x + y) * Math.SQRT1_2 });

/** Never sees anything: every point is behind the camera. */
const blind: Projection = () => null;

/** `A`, `B` and `C` at (0, 0), (-200, 0) and (200, 0), each alone in its unit, in that order. */
const threeStands = tableWith(
  standAt("A", SQUARE_25, 0),
  standAt("B", SQUARE_25, -200),
  standAt("C", SQUARE_25, 200),
);
const [UNIT_A, UNIT_B, UNIT_C] = [0, 1, 2].map(unitId);

const units = (...ids: (string | undefined)[]): Selection => ({
  kind: "units",
  ids: ids.map(String),
});
const stands = (...ids: string[]): Selection => ({ kind: "stands", ids });

type Keys = { shift?: boolean; alt?: boolean };

/** The selection change a box from one table point's screen point to another's dispatches. */
function dragBox(
  game: GameState,
  from: TablePoint,
  to: TablePoint,
  keys: Keys = {},
  project: Projection = topDown,
): SelectionEvent | undefined {
  const at = project(from) ?? { x: 0, y: 0 };
  const events: BoxEvent[] = [
    { type: "press", anchor: from, at, shift: keys.shift ?? false, alt: keys.alt ?? false },
    { type: "move", point: project(to) },
    { type: "release" },
  ];
  return run(game, events, project).select;
}

function run(game: GameState, events: BoxEvent[], project: Projection = topDown) {
  let state: BoxState = IDLE_BOX;
  let select: SelectionEvent | undefined;
  for (const event of events) {
    ({ state, select } = reduceBox(state, event, game, project));
  }
  return { state, select };
}

function boxSelect(selection: Selection, event: SelectionEvent | undefined): Selection {
  if (event === undefined) {
    throw new Error("the box dispatched nothing");
  }
  return reduceSelection(selection, event);
}

describe("box selection", () => {
  it("[select.box-catch#units] a box selects the units it catches, in game order", () => {
    const event = dragBox(threeStands, { x: -300, y: 100 }, { x: 50, y: -100 });
    expect(boxSelect(units(UNIT_C), event)).toEqual(units(UNIT_A, UNIT_B));
  });

  it("[select.box-catch#regiment] one caught stand selects its whole regiment", () => {
    const event = dragBox(regimentOfSeven(), { x: -20, y: -40 }, { x: 10, y: -70 });
    expect(event).toMatchObject({ hits: [{ standId: S7 }] });
    expect(boxSelect(NOTHING_SELECTED, event)).toEqual(units(REGIMENT_UNIT_ID));
  });

  it("[select.box-catch#alt] Alt boxes stands", () => {
    const event = dragBox(regimentOfSeven(), { x: 70, y: -20 }, { x: 20, y: -45 }, { alt: true });
    expect(boxSelect(units(REGIMENT_UNIT_ID), event)).toEqual(stands(S5, S6));
  });

  it("[select.box-catch#empty] a box over nothing clears the selection", () => {
    const event = dragBox(newGame(), { x: -500, y: 300 }, { x: -300, y: 100 });
    expect(boxSelect(units(NEW_GAME_UNIT_ID), event).ids).toEqual([]);
  });

  it("[select.box-catch#shift] Shift adds after the selection", () => {
    const event = dragBox(threeStands, { x: -300, y: 100 }, { x: 50, y: -100 }, { shift: true });
    expect(boxSelect(units(UNIT_C, UNIT_A), event)).toEqual(units(UNIT_C, UNIT_A, UNIT_B));
  });

  it("[select.box-catch#shift-kind] Shift with units replaces a stand selection", () => {
    const regiment = regimentOfSeven();
    const unitB = unitOf("UnitB", ["B"]);
    const game = tableWithUnits(
      { unit: regiment.units[0] ?? unitB, stands: regiment.stands },
      { unit: unitB, stands: [standAt("B", SQUARE_25, 200)] },
    );
    const event = dragBox(game, { x: 150, y: 50 }, { x: 250, y: -50 }, { shift: true });
    expect(boxSelect(stands(S1), event)).toEqual(units("UnitB"));
  });

  it("[select.box-catch#screen] the box is a rectangle on screen", () => {
    const game = tableWith(standAt("A", SQUARE_25, 0, 80), standAt("B", SQUARE_25, 70, 70));
    const event = dragBox(game, { x: -100, y: 0 }, { x: 100, y: 0 }, {}, turned45);
    expect(boxSelect(NOTHING_SELECTED, event)).toEqual(units(unitId(0)));
  });

  it("[select.box-catch#shift] [select.click#empty-drag] Shift with an empty box keeps the selection", () => {
    const selection = units(UNIT_C);
    const event = dragBox(threeStands, { x: -500, y: 300 }, { x: -300, y: 100 }, { shift: true });
    expect(boxSelect(selection, event)).toBe(selection);
  });
});

describe("caughtStandIds", () => {
  it("[select.box-catch#units] catches centres on the border", () => {
    const rect = boxRect({ x: 640, y: 360 }, { x: 700, y: 300 });
    expect(caughtStandIds(threeStands, rect, topDown).map(({ standId }) => standId)).toEqual(["A"]);
  });

  it("[select.box-catch#units] never catches a stand behind the camera", () => {
    const rect = { minX: -1e9, minY: -1e9, maxX: 1e9, maxY: 1e9 };
    expect(caughtStandIds(threeStands, rect, blind)).toEqual([]);
  });
});

describe("reduceBox", () => {
  const press: BoxEvent = {
    type: "press",
    anchor: { x: -100, y: 100 },
    at: { x: 590, y: 310 },
    shift: false,
    alt: false,
  };

  it("[select.click#empty] a press and release on one pixel dispatches nothing", () => {
    const { state, select } = run(threeStands, [
      press,
      { type: "move", point: { x: 590, y: 310 } },
      { type: "release" },
    ]);
    expect(state).toEqual(IDLE_BOX);
    expect(select).toBeUndefined();
  });

  it("[select.box#escape] Escape ends the box and dispatches nothing", () => {
    const { state, select } = run(threeStands, [
      press,
      { type: "move", point: { x: 700, y: 400 } },
      { type: "escape" },
      { type: "release" },
    ]);
    expect(state).toEqual(IDLE_BOX);
    expect(select).toBeUndefined();
  });

  it("[select.box#release-outside] a move outside the view keeps the last pointer", () => {
    const { state } = run(threeStands, [
      press,
      { type: "move", point: { x: 700, y: 400 } },
      { type: "move", point: null },
    ]);
    expect(state).toMatchObject({ kind: "boxing", pointer: { x: 700, y: 400 }, moved: true });
    const { select } = run(threeStands, [
      press,
      { type: "move", point: { x: 700, y: 400 } },
      { type: "move", point: null },
      { type: "release" },
    ]);
    expect(select).toEqual({
      type: "boxed",
      hits: [{ standId: "A", unitId: UNIT_A }],
      shift: false,
      alt: false,
    });
  });

  it("[select.box#drawn] the pressed corner follows the anchor's projection", () => {
    const panned: Projection = (point) => {
      const seen = topDown(point);
      return seen && { x: seen.x - 100, y: seen.y };
    };
    const { select } = run(
      threeStands,
      [press, { type: "move", point: { x: 600, y: 400 } }, { type: "release" }],
      panned,
    );
    expect(select).toMatchObject({ hits: [{ standId: "A" }] });
  });

  it("[select.box#drawn] a move while idle stays idle", () => {
    expect(run(threeStands, [{ type: "move", point: { x: 1, y: 1 } }]).state).toEqual(IDLE_BOX);
  });
});
