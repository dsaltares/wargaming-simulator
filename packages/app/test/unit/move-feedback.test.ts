import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import {
  LONE_SKIRMISH,
  NEW_GAME_STAND_ID,
  newGame,
  REGIMENT_STAND_IDS,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { type DragEvent, type DragState, drawnStand, IDLE_DRAG, reduceDrag } from "#/logic/drag.ts";
import { moveFeedback } from "#/logic/move-feedback.ts";
import { NOTHING_SELECTED, reduceSelection, type Selection } from "#/logic/selection.ts";
import { formatDistance } from "#/logic/units.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const D = "stand-D-0000000000000";
const SKIRMISH_ID = "skirmish-unit-000000";
const [S1 = "", S2 = "", S5 = ""] = [0, 1, 4].map((i) => REGIMENT_STAND_IDS[i]);

/** The drag state after feeding the events through reduceDrag, applying its selections. */
function dragAfter(game: GameState, selection: Selection, events: DragEvent[]): DragState {
  let state: DragState = IDLE_DRAG;
  let selected = selection;
  for (const event of events) {
    const result = reduceDrag(state, event, game, selected);
    state = result.state;
    if (result.select !== undefined) {
      selected = reduceSelection(selected, result.select);
    }
  }
  return state;
}

function press(standId: string, x: number, y: number, alt = false): DragEvent {
  return { type: "press", standId, point: { x, y }, shift: false, alt };
}

function move(x: number, y: number, hoverStandId?: string): DragEvent {
  return { type: "move", point: { x, y }, shift: false, snap: false, hoverStandId };
}

describe("move feedback", () => {
  it("[drag.ghost#shown] a ghost of the stand stays at its start while it is drawn moved", () => {
    const game = newGame();
    const drag = dragAfter(game, NOTHING_SELECTED, [press(NEW_GAME_STAND_ID, 0, 0), move(150, 50)]);

    expect(moveFeedback(drag, game)).toEqual({
      ghosts: [
        { standId: NEW_GAME_STAND_ID, position: { x: 0, y: 0 }, facing: 0, base: SQUARE_25 },
      ],
      from: { x: 0, y: 0 },
      to: { x: 150, y: 50 },
      length: Math.hypot(150, 50),
      contact: null,
    });
  });

  it("[drag.ghost#group] one ghost per dragged stand and one line from the grabbed stand", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200));
    const both: Selection = { kind: "units", ids: game.units.map(({ id }) => id) };
    const feedback = moveFeedback(dragAfter(game, both, [press(A, 0, 0), move(100, 100)]), game);

    expect(feedback?.ghosts.map(({ standId, position }) => ({ standId, position }))).toEqual([
      { standId: A, position: { x: 0, y: 0 } },
      { standId: B, position: { x: -200, y: 0 } },
    ]);
    expect(feedback?.from).toEqual({ x: 0, y: 0 });
    expect(feedback?.to).toEqual({ x: 100, y: 100 });
  });

  it("[drag.ghost#alt] Alt-dragging one skirmish stand ghosts only it, round", () => {
    const game = tableWithUnits({
      unit: unitOf(SKIRMISH_ID, [A, B], LONE_SKIRMISH),
      stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 50)],
    });
    const drag = dragAfter(game, NOTHING_SELECTED, [press(A, 0, 0, true), move(0, 100)]);

    expect(moveFeedback(drag, game)?.ghosts).toEqual([
      { standId: A, position: { x: 0, y: 0 }, facing: 0, base: ROUND_25 },
    ]);
  });

  it("[drag.distance#label] the line runs from the start to the drawn centre, 100 mm long", () => {
    const game = newGame();
    const drag = dragAfter(game, NOTHING_SELECTED, [press(NEW_GAME_STAND_ID, 0, 0), move(60, 80)]);
    const feedback = moveFeedback(drag, game);

    expect(feedback).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 60, y: 80 }, length: 100 });
    expect(formatDistance(feedback?.length ?? 0, "in")).toBe('3.9"');
  });

  it("[drag.distance#edge] a move stopped by the table edge reads 902 mm", () => {
    const game = newGame();
    const drag = dragAfter(game, NOTHING_SELECTED, [press(NEW_GAME_STAND_ID, 0, 0), move(950, 0)]);
    const feedback = moveFeedback(drag, game);

    expect(feedback).toMatchObject({ to: { x: 902, y: 0 }, length: 902 });
    expect(formatDistance(feedback?.length ?? 0, "in")).toBe('35.5"');
    expect(formatDistance(feedback?.length ?? 0, "cm")).toBe("90.2 cm");
  });

  it('[drag.straight#edge] a straight move stopped by the table edge reads 2.9"', () => {
    const game = tableWith(standAt(A, ROUND_25, 850, 0, 450));
    const drag = dragAfter(game, NOTHING_SELECTED, [
      press(A, 850, 0),
      { type: "move", point: { x: 950, y: 100 }, shift: true, snap: false },
    ]);
    const feedback = moveFeedback(drag, game);

    expect(feedback?.to).toEqual({ x: 902, y: 52 });
    expect(formatDistance(feedback?.length ?? 0, "in")).toBe('2.9"');
  });

  it("[drag.distance#short] the length is the offset the move would apply, short of a stand", () => {
    const game = tableWith(standAt(A, SQUARE_25, 0), standAt(B, ROUND_25, 100));
    const drag = dragAfter(game, NOTHING_SELECTED, [press(A, 0, 0), move(100, 0)]);

    const feedback = moveFeedback(drag, game);

    expect(feedback).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 75, y: 0 }, length: 75 });
    expect(formatDistance(feedback?.length ?? 0, "cm")).toBe("7.5 cm");
  });

  it("[drag.ghost#ends] release and Escape each leave nothing shown", () => {
    const game = newGame();
    const dragged = [press(NEW_GAME_STAND_ID, 0, 0), move(150, 50)];

    expect(moveFeedback(dragAfter(game, NOTHING_SELECTED, dragged), game)).not.toBeNull();
    for (const type of ["release", "cancel"] as const) {
      const ended = dragAfter(game, NOTHING_SELECTED, [...dragged, { type }]);
      expect(moveFeedback(ended, game)).toBeNull();
    }
  });

  it("[drag.ghost#none] idle shows nothing", () => {
    expect(moveFeedback(IDLE_DRAG, newGame())).toBeNull();
  });

  it("[drag.ghost#none] a press before the pointer moves shows nothing", () => {
    const game = newGame();
    const drag = dragAfter(game, NOTHING_SELECTED, [press(NEW_GAME_STAND_ID, 0, 0)]);

    expect(drag.kind).toBe("dragging");
    expect(moveFeedback(drag, game)).toBeNull();
  });

  it("[drag.ghost#none] a swap drag shows nothing", () => {
    const game = regimentOfSeven();
    const drag = dragAfter(game, NOTHING_SELECTED, [press(S1, 0, 0, true), move(25, -25, S5)]);

    expect(drag.kind === "dragging" && drag.swap).toBeTruthy();
    expect(moveFeedback(drag, game)).toBeNull();
  });

  it("[drag.ghost#none] a drag that may not move its stands shows nothing", () => {
    const game = regimentOfSeven();
    const selected: Selection = { kind: "stands", ids: [S1, S2] };
    const drag = dragAfter(game, selected, [press(S1, 0, 0, true), move(25, -25, S5)]);

    expect(drag.kind === "dragging" && drag.held).toBe(true);
    expect(moveFeedback(drag, game)).toBeNull();
  });
});

describe("move feedback while snapped", () => {
  const Rect40: Base = { shape: "rect", width: 40, depth: 20 };

  /** `snap.contact#front`: `A` at (0, 0) facing 0, `B` at (0, 50) facing 1800 (front edge on y 40). */
  const frontToFront = () => tableWith(standAt(A, Rect40, 0, 0), standAt(B, Rect40, 0, 50, 1800));

  function snapMove(x: number, y: number): DragEvent {
    return { type: "move", point: { x, y }, shift: false, snap: true };
  }

  /** The contact line's ends, west end first and to 0.001 mm; null when none is shown. */
  function contactAfter(game: GameState, ...events: DragEvent[]) {
    const contact = moveFeedback(dragAfter(game, NOTHING_SELECTED, events), game)?.contact ?? null;
    return (
      contact &&
      [contact.from, contact.to]
        .sort((p, q) => p.x - q.x)
        .map(({ x, y }) => ({ x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) }))
    );
  }

  const FrontLine = [
    { x: -20, y: 40 },
    { x: 20, y: 40 },
  ];

  it("[snap.contact-line#front] the contact line runs from (-20, 40) to (20, 40)", () => {
    expect(contactAfter(frontToFront(), press(A, 0, 0), snapMove(2, 27))).toEqual(FrontLine);
  });

  it("[snap.contact-line#corner] only the shared stretch, from (-60, 10) to (-20, 10)", () => {
    const game = tableWithUnits(
      {
        unit: unitOf("line-unit-0000000000", [B, C, D], { type: "close-order", files: 3 }),
        stands: [standAt(B, Rect40, -40), standAt(C, Rect40, 0), standAt(D, Rect40, 40)],
      },
      { unit: unitOf("lone-unit-0000000000", [A]), stands: [standAt(A, Rect40, 0, 200, 1800)] },
    );

    expect(contactAfter(game, press(A, 0, 200), snapMove(-37, 23))).toEqual([
      { x: -60, y: 10 },
      { x: -20, y: 10 },
    ]);
  });

  it("[snap.contact-line#gone] no line at (2, 24), one again at (2, 27), none after release or Escape", () => {
    const game = frontToFront();
    const away = [press(A, 0, 0), snapMove(2, 27), snapMove(2, 24)];
    const back = [...away, snapMove(2, 27)];

    expect(contactAfter(game, ...away)).toBeNull();
    expect(contactAfter(game, ...back)).toEqual(FrontLine);
    expect(contactAfter(game, ...back, { type: "release" })).toBeNull();
    expect(contactAfter(game, ...back, { type: "cancel" })).toBeNull();
  });

  it('[snap.release#move] the move line and label run to the snapped centre: 1.2" (30 mm)', () => {
    const game = tableWith(standAt(A, Rect40, 0, 0), standAt(B, Rect40, 0, 50, 1800));
    const drag = dragAfter(game, NOTHING_SELECTED, [
      press(A, 0, 0),
      { type: "move", point: { x: 2, y: 27 }, shift: false, snap: true },
    ]);
    const feedback = moveFeedback(drag, game);

    expect(feedback?.from).toEqual({ x: 0, y: 0 });
    expect(feedback?.to).toEqual({ x: 0, y: 30 });
    expect(feedback?.length).toBe(30);
    expect(formatDistance(feedback?.length ?? 0, "in")).toBe('1.2"');
  });

  it("[snap.release#turn] the move line ends at the turned stand's drawn centre", () => {
    const game = tableWith(standAt(A, Rect40, 0, 0), standAt(B, Rect40, 0, 50, 1830));
    const drag = dragAfter(game, NOTHING_SELECTED, [
      press(A, 0, 0),
      { type: "move", point: { x: 1, y: 27 }, shift: false, snap: true },
    ]);
    const stand = game.stands.find(({ id }) => id === A);
    const feedback = moveFeedback(drag, game);

    expect(stand && feedback?.to).toEqual(stand && drawnStand(drag, stand, game).position);
    expect(Math.abs((feedback?.to.x ?? 0) + 1)).toBeLessThanOrEqual(0.2);
  });
});
