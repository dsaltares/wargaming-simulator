import type { GameState, Stand } from "@wargaming/core/model/game-state.ts";
import { tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  type Anchor,
  MEASURE_OFF,
  type MeasureEvent,
  type MeasureState,
  type PieceAnchor,
  RING_POINTS,
  type RulerEnds,
  reduceMeasure,
  resolveRange,
  resolveRuler,
  shownLabel,
} from "#/logic/measure.ts";
import { formatDistance } from "#/logic/units.ts";

const GAME: GameState = tableWith();

function point(x: number, y: number): Anchor {
  return { kind: "point", at: { x, y } };
}

function move(x: number, y: number, hoveredStand: string | null = null): MeasureEvent {
  const hovered: PieceAnchor | null =
    hoveredStand === null ? null : { kind: "stand", standId: hoveredStand };
  return { type: "move", pointer: { x, y }, hovered };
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

  it("[measure.range] a range ignores the hovered stand", () => {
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

  it("[measure.clamp] the free end is clamped per axis to the table", () => {
    const state = run(
      MEASURE_OFF,
      RULER,
      { type: "press", anchor: point(800, 0) },
      move(1000, -700),
    );

    expect(state.shown).toEqual({ tool: "ruler", from: point(800, 0), to: point(914.5, -609.5) });
  });

  it('[measure.clamp#edge] a ruler past the east edge stops at it and reads 4.5"', () => {
    const state = run(MEASURE_OFF, RULER, { type: "press", anchor: point(800, 0) }, move(1000, 0));

    expect(state.shown).toEqual({ tool: "ruler", from: point(800, 0), to: point(914.5, 0) });
    expect(formatDistance(shownLabel(state, GAME)?.distance ?? 0, "in")).toBe('4.5"');
  });

  it("[measure.clamp] a press off the table starts nothing", () => {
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

  it("[measure.lifetime] a press and release without movement clears the ruler", () => {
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

  it("[measure.lifetime] Escape cancels a drag; the release then shows nothing", () => {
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

  it("[measure.lifetime] Escape with measure mode off changes nothing", () => {
    expect(reduceMeasure(MEASURE_OFF, ESCAPE, GAME)).toBe(MEASURE_OFF);
  });
});

const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";

function rect(id: string, x: number, y: number) {
  return { id, base: { shape: "rect", width: 25, depth: 25 }, position: { x, y }, facing: 0 };
}

function round(id: string, x: number, y: number) {
  return { id, base: { shape: "round", diameter: 25 }, position: { x, y }, facing: 0 };
}

function gameWith(...stands: ReturnType<typeof rect | typeof round>[]): GameState {
  return tableWith(...(stands as Stand[]));
}

function standAnchor(standId: string): Anchor {
  return { kind: "stand", standId };
}

const EXACT_MM = 0.01;

/** The largest difference between two rulers' ends and distances; infinite with no ruler. */
function gap(ends: RulerEnds | null, expected: RulerEnds): number {
  if (ends === null) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.max(
    Math.abs(ends.from.x - expected.from.x),
    Math.abs(ends.from.y - expected.from.y),
    Math.abs(ends.to.x - expected.to.x),
    Math.abs(ends.to.y - expected.to.y),
    Math.abs(ends.distance - expected.distance),
  );
}

describe("resolveRuler", () => {
  it("[measure.ruler#points] point to point is the plain distance", () => {
    const ends = resolveRuler(GAME, point(-50, 0), point(51.6, 0));

    expect(
      gap(ends, { from: { x: -50, y: 0 }, to: { x: 51.6, y: 0 }, distance: 101.6 }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler#point-to-stand] point to a round stand ends on its edge", () => {
    const game = gameWith(round(B, 100, 0));

    const ends = resolveRuler(game, point(-14.1, 0), standAnchor(B));

    expect(
      gap(ends, { from: { x: -14.1, y: 0 }, to: { x: 87.5, y: 0 }, distance: 101.6 }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler] a stand to a point starts on the stand's edge", () => {
    const game = gameWith(round(B, 100, 0));

    const ends = resolveRuler(game, standAnchor(B), point(-14.1, 0));

    expect(
      gap(ends, { from: { x: 87.5, y: 0 }, to: { x: -14.1, y: 0 }, distance: 101.6 }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler#edges] base edge to base edge", () => {
    const game = gameWith(rect(A, 0, 0), round(B, 114, 0));

    const ends = resolveRuler(game, standAnchor(A), standAnchor(B));

    expect(
      gap(ends, { from: { x: 12.5, y: 0 }, to: { x: 101.5, y: 0 }, distance: 89 }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler#corners] corner to corner", () => {
    const game = gameWith(rect(A, 0, 0), rect(B, 100, 100));

    const ends = resolveRuler(game, standAnchor(A), standAnchor(B));

    expect(
      gap(ends, {
        from: { x: 12.5, y: 12.5 },
        to: { x: 87.5, y: 87.5 },
        distance: 75 * Math.SQRT2,
      }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler#same-stand] an end over the starting stand is the point under the pointer, 0 away", () => {
    const game = gameWith(rect(A, 0, 0));
    const state = reduceMeasure(
      run(MEASURE_OFF, RULER, { type: "press", anchor: standAnchor(A) }),
      move(5, 5, A),
      game,
    );
    const shown = state.shown?.tool === "ruler" ? state.shown : undefined;

    expect(shown?.to).toEqual(point(5, 5));
    expect(
      gap(resolveRuler(game, standAnchor(A), point(5, 5)), {
        from: { x: 5, y: 5 },
        to: { x: 5, y: 5 },
        distance: 0,
      }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[measure.ruler] an anchored stand that is gone resolves to nothing", () => {
    expect(resolveRuler(GAME, standAnchor(A), point(0, 0))).toBeNull();
    expect(resolveRuler(GAME, point(0, 0), standAnchor(A))).toBeNull();
  });

  it("[measure.ruler] pruning clears a ruler whose stand is gone and keeps one whose stands remain", () => {
    const shown = run(MEASURE_OFF, RULER, { type: "press", anchor: standAnchor(A) }, move(100, 0), {
      type: "release",
      moved: true,
    });

    expect(reduceMeasure(shown, { type: "prune" }, gameWith(rect(A, 0, 0)))).toBe(shown);
    expect(reduceMeasure(shown, { type: "prune" }, GAME)).toEqual({
      tool: "ruler",
      drag: null,
      shown: null,
    });
  });
});

/** How far a 256-point ring's chords can sit inside the true outline at this size. */
const CHORD_MM = 0.05;

describe("resolveRange", () => {
  const square = {
    id: "stand-A-0000000000000",
    base: { shape: "rect", width: 25, depth: 25 },
    position: { x: 0, y: 0 },
    facing: 0,
  };
  const game = tableWith(square as Stand);
  const stand: Anchor = { kind: "stand", standId: square.id };

  /** How close the closed line through the points passes to (x, y). */
  function closestTo(points: readonly { x: number; y: number }[], x: number, y: number): number {
    return Math.min(
      ...points.map((a, i) => {
        const b = points[(i + 1) % points.length] ?? a;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const length = dx * dx + dy * dy;
        const t = length === 0 ? 0 : ((x - a.x) * dx + (y - a.y) * dy) / length;
        const along = Math.min(Math.max(t, 0), 1);
        return Math.hypot(x - (a.x + along * dx), y - (a.y + along * dy));
      }),
    );
  }

  it("[measure.range] from a point, every ring point is the radius away", () => {
    const ring = resolveRange(GAME, point(10, 20), { x: 10, y: 120 });

    expect(ring?.distance).toBeCloseTo(100, 9);
    expect(ring?.points).toHaveLength(RING_POINTS);
    for (const { x, y } of ring?.points ?? []) {
      expect(Math.hypot(x - 10, y - 20)).toBeCloseTo(100, 9);
    }
  });

  it("[measure.range] around a square, straight sides and round corners at the distance", () => {
    const ring = resolveRange(game, stand, { x: 0, y: 114.1 });
    const points = ring?.points ?? [];

    expect(ring?.distance).toBeCloseTo(101.6, 9);
    expect(closestTo(points, 0, 114.1)).toBeLessThan(CHORD_MM);
    expect(closestTo(points, -114.1, 0)).toBeLessThan(CHORD_MM);
    const corner = 12.5 + 101.6 / Math.SQRT2;
    expect(closestTo(points, corner, corner)).toBeLessThan(CHORD_MM);
  });

  /** The ring and label text of a range pressed on `from` and ended at (x, y), over `hovered`. */
  function ranged(state: GameState, from: Anchor, x: number, y: number, hovered?: string) {
    const measured = [
      RANGE,
      { type: "press", anchor: from } as const,
      move(x, y, hovered),
      { type: "release", moved: true } as const,
    ].reduce((current, event) => reduceMeasure(current, event, state), MEASURE_OFF);
    const { shown } = measured;
    const ring = shown?.tool === "range" ? resolveRange(state, shown.from, shown.to) : null;
    const text = formatDistance(shownLabel(measured, state)?.distance ?? 0, "in");
    return { points: ring?.points ?? [], text };
  }

  it('[measure.range#point] from a table point the ring is a 101.6 mm circle reading 4.0"', () => {
    const { points, text } = ranged(GAME, point(0, 0), 0, 101.6);

    expect(text).toBe('4.0"');
    expect(points).toHaveLength(RING_POINTS);
    for (const { x, y } of points) {
      expect(Math.hypot(x, y)).toBeCloseTo(101.6, 9);
    }
  });

  it('[measure.range#over-stand] ending over B measures to its centre and reads 4.0"', () => {
    const { points, text } = ranged(
      gameWith(rect(A, 0, 0), round(B, 114, 0)),
      standAnchor(A),
      114,
      0,
      B,
    );

    expect(text).toBe('4.0"');
    expect(closestTo(points, 114, 0)).toBeLessThan(CHORD_MM);
  });

  it('[measure.range#past-edge] the ring runs past the east edge and reads 7.5"', () => {
    const { points, text } = ranged(gameWith(round(A, 850, 0)), standAnchor(A), 850, 203);

    expect(text).toBe('7.5"');
    expect(closestTo(points, 1053, 0)).toBeLessThan(CHORD_MM);
  });

  it("[measure.range] a ring whose stand is gone resolves to null", () => {
    expect(resolveRange(GAME, stand, { x: 0, y: 0 })).toBeNull();
  });

  it("[measure.range] the label sits at the range's pointer end, and at the ruler's midpoint", () => {
    const range: MeasureState = {
      tool: "range",
      drag: null,
      shown: { tool: "range", from: stand, to: { x: 50, y: 0 } },
    };
    const ruler: MeasureState = {
      tool: "ruler",
      drag: null,
      shown: { tool: "ruler", from: point(0, 0), to: point(100, 40) },
    };

    expect(shownLabel(range, game)).toEqual({ distance: 37.5, at: { x: 50, y: 0 } });
    expect(shownLabel(ruler, game)?.at).toEqual({ x: 50, y: 20 });
    expect(shownLabel(MEASURE_OFF, game)).toBeNull();
  });
});

describe("measuring to a loose token", () => {
  const Token = "L1ooseXq8_Pw3rTz-k7L5";
  const Other = "L2ooseXq8_Pw3rTz-k7L5";
  const token: Anchor = { kind: "loose", tokenId: Token };
  const withToken = (x: number, y: number): GameState => ({
    ...GAME,
    looseTokens: [{ id: Token, kind: "objective", position: { x, y } }],
  });
  const overToken = (x: number, y: number, tokenId = Token): MeasureEvent => ({
    type: "move",
    pointer: { x, y },
    hovered: { kind: "loose", tokenId },
  });

  it("[loose.measure#ruler] point to a token ends on its disc's edge", () => {
    const game = withToken(100, 0);
    const shown = reduceMeasure(
      run(MEASURE_OFF, RULER, { type: "press", anchor: point(-21.6, 0) }),
      overToken(100, 0),
      game,
    ).shown;

    expect(shown?.tool === "ruler" && shown.to).toEqual(token);
    expect(
      gap(resolveRuler(game, point(-21.6, 0), token), {
        from: { x: -21.6, y: 0 },
        to: { x: 80, y: 0 },
        distance: 101.6,
      }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[loose.measure] a token to a stand runs disc edge to base edge", () => {
    const game = { ...withToken(0, 0), stands: gameWith(round(B, 100, 0)).stands };

    const ends = resolveRuler(game, token, standAnchor(B));

    expect(
      gap(ends, { from: { x: 20, y: 0 }, to: { x: 87.5, y: 0 }, distance: 67.5 }),
    ).toBeLessThan(EXACT_MM);
  });

  it("[loose.measure] an end over the token the ruler started on is the table point", () => {
    const game = withToken(0, 0);
    const pressed = run(MEASURE_OFF, RULER, { type: "press", anchor: token });

    const same = reduceMeasure(pressed, overToken(5, 5), game).shown;
    const other = reduceMeasure(pressed, overToken(5, 5, Other), game).shown;

    expect(same?.tool === "ruler" && same.to).toEqual(point(5, 5));
    expect(other?.tool === "ruler" && other.to).toEqual({ kind: "loose", tokenId: Other });
  });

  it("[loose.measure#range] the ring around a token is a circle of the disc's radius plus the distance", () => {
    const ring = resolveRange(withToken(0, 0), token, { x: 0, y: 121.6 });

    expect(ring?.distance).toBeCloseTo(101.6, 4);
    expect(ring?.points).toHaveLength(RING_POINTS);
    for (const { x, y } of ring?.points ?? []) {
      expect(Math.hypot(x, y)).toBeCloseTo(121.6, 4);
    }
  });

  it("[loose.measure] pruning clears a measurement whose token is gone", () => {
    const game = withToken(0, 0);
    const shown = [
      { type: "press", anchor: token } as const,
      overToken(100, 0, Other),
      { type: "release", moved: true } as const,
    ].reduce(
      (state, event) => reduceMeasure(state, event, game),
      reduceMeasure(MEASURE_OFF, RANGE, game),
    );

    expect(reduceMeasure(shown, { type: "prune" }, game)).toBe(shown);
    expect(reduceMeasure(shown, { type: "prune" }, GAME)).toEqual({
      tool: "range",
      drag: null,
      shown: null,
    });
  });
});
