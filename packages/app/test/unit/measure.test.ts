import type { GameState } from "@wargaming/core/model/game-state.ts";
import { describe, expect, it } from "vitest";
import {
  type Anchor,
  MEASURE_OFF,
  type MeasureEvent,
  type MeasureState,
  reduceMeasure,
} from "../../src/logic/measure.ts";

const GAME: GameState = { table: { width: 1829, depth: 1219 }, stands: [] } as GameState;

function point(x: number, y: number): Anchor {
  return { kind: "point", at: { x, y } };
}

function move(x: number, y: number, hoveredStand: string | null = null): MeasureEvent {
  return { type: "move", pointer: { x, y }, hoveredStand };
}

const RULER: MeasureEvent = { type: "toggle", tool: "ruler" };
const RANGE: MeasureEvent = { type: "toggle", tool: "range" };
const ESCAPE: MeasureEvent = { type: "escape" };

function run(start: MeasureState, ...events: MeasureEvent[]): MeasureState {
  return events.reduce((state, event) => reduceMeasure(state, event, GAME), start);
}

/** The state after each event in turn. */
function steps(start: MeasureState, ...events: MeasureEvent[]): MeasureState[] {
  const seen: MeasureState[] = [];
  let state = start;
  for (const event of events) {
    state = reduceMeasure(state, event, GAME);
    seen.push(state);
  }
  return seen;
}

/** Ruler on, with a ruler from (−100, 0) to (100, 0) shown. */
function rulerShown(): MeasureState {
  return run(MEASURE_OFF, RULER, { type: "press", anchor: point(-100, 0) }, move(100, 0), {
    type: "release",
    moved: true,
  });
}

describe("reduceMeasure", () => {
  it("[measure.mode#keys] toggling ruler, range, range, ruler: ruler, range, off, ruler", () => {
    const tools = steps(MEASURE_OFF, RULER, RANGE, RANGE, RULER).map(({ tool }) => tool);

    expect(tools).toEqual(["ruler", "range", null, "ruler"]);
  });

  it("[measure.ruler] a press, a move and a release show a ruler between the two anchors", () => {
    const state = rulerShown();

    expect(state).toEqual({
      tool: "ruler",
      drag: null,
      shown: { tool: "ruler", from: point(-100, 0), to: point(100, 0) },
    });
  });

  it("[measure.ruler] a move over a stand anchors the ruler's end on it", () => {
    const state = run(
      MEASURE_OFF,
      RULER,
      { type: "press", anchor: point(0, 0) },
      move(200, 0, "stand-1"),
    );

    expect(state.shown).toEqual({
      tool: "ruler",
      from: point(0, 0),
      to: { kind: "stand", standId: "stand-1" },
    });
    expect(state.drag).toEqual({ start: point(0, 0) });
  });

  it("[measure.range#over-stand] a range ignores the hovered stand", () => {
    const state = run(
      MEASURE_OFF,
      RANGE,
      { type: "press", anchor: { kind: "stand", standId: "stand-1" } },
      move(200, 0, "stand-2"),
    );

    expect(state.shown).toEqual({
      tool: "range",
      from: { kind: "stand", standId: "stand-1" },
      to: { x: 200, y: 0 },
    });
  });

  it("[measure.clamp#edge] the free end is clamped per axis to the table", () => {
    const state = run(
      MEASURE_OFF,
      RULER,
      { type: "press", anchor: point(800, 0) },
      move(1000, -700),
    );

    expect(state.shown).toEqual({ tool: "ruler", from: point(800, 0), to: point(914.5, -609.5) });
  });

  it("[measure.clamp#outside] a press off the table starts nothing", () => {
    const state = run(MEASURE_OFF, RULER, { type: "press", anchor: null }, move(800, 0), {
      type: "release",
      moved: true,
    });

    expect(state).toEqual({ tool: "ruler", drag: null, shown: null });
  });

  it("[measure.mode] presses and moves do nothing with measure mode off", () => {
    const state = run(MEASURE_OFF, { type: "press", anchor: point(0, 0) }, move(100, 0));

    expect(state).toBe(MEASURE_OFF);
  });

  it("[measure.lifetime#replace] a new drag replaces the shown ruler", () => {
    const state = run(rulerShown(), { type: "press", anchor: point(0, -200) }, move(0, 200), {
      type: "release",
      moved: true,
    });

    expect(state.shown).toEqual({ tool: "ruler", from: point(0, -200), to: point(0, 200) });
  });

  it("[measure.lifetime#click] a press and release without movement clears the ruler", () => {
    const state = run(
      rulerShown(),
      { type: "press", anchor: point(300, 300) },
      { type: "release", moved: false },
    );

    expect(state).toEqual({ tool: "ruler", drag: null, shown: null });
  });

  it("[measure.lifetime#escape] Escape clears, then leaves measure mode", () => {
    const shown = run(MEASURE_OFF, RANGE, { type: "press", anchor: point(0, 0) }, move(100, 0), {
      type: "release",
      moved: true,
    });

    const [first, second] = steps(shown, ESCAPE, ESCAPE);

    expect(first).toEqual({ tool: "range", drag: null, shown: null });
    expect(second).toEqual(MEASURE_OFF);
  });

  it("[measure.lifetime#escape-drag] Escape cancels a drag; the release then shows nothing", () => {
    const [escaped, released] = steps(
      rulerShown(),
      { type: "press", anchor: point(0, -200) },
      move(0, 200),
      ESCAPE,
      { type: "release", moved: true },
    ).slice(2);

    expect(escaped).toEqual({ tool: "ruler", drag: null, shown: null });
    expect(released).toEqual({ tool: "ruler", drag: null, shown: null });
  });

  it("[measure.lifetime#off] turning the tool off, on, and switching tools clear the ruler", () => {
    const seen = steps(rulerShown(), RULER, RULER, RANGE);

    expect(seen.map(({ shown }) => shown)).toEqual([null, null, null]);
    expect(seen.map(({ tool }) => tool)).toEqual([null, "ruler", "range"]);
  });

  it("[measure.lifetime] a cancelled drag shows nothing", () => {
    const state = run(MEASURE_OFF, RULER, { type: "press", anchor: point(0, 0) }, move(100, 0), {
      type: "cancel",
    });

    expect(state).toEqual({ tool: "ruler", drag: null, shown: null });
  });

  it("[measure.lifetime#escape] Escape with measure mode off changes nothing", () => {
    expect(reduceMeasure(MEASURE_OFF, ESCAPE, GAME)).toBe(MEASURE_OFF);
  });
});
