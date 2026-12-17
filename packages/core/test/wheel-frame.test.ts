import { describe, expect, it } from "vitest";
import type { Base } from "#/model/base.ts";
import type { PlanePoint } from "#/model/geometry.ts";
import { type WheelFrame, wheelFrame } from "#/model/wheel.ts";
import { regimentOfSeven, standAt, unitOf } from "./fixtures.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const CLOSE_ORDER_3 = { type: "close-order", files: 3 } as const;

/** Rounds away the trig table's last-decimal noise; `+ 0` turns -0 into 0. */
function round(value: number): number {
  return Math.round(value * 1e6) / 1e6 + 0;
}

function roundPoint({ x, y }: PlanePoint): [number, number] {
  return [round(x), round(y)];
}

function rounded(frame: WheelFrame) {
  return {
    frontLeft: roundPoint(frame.frontLeft),
    frontRight: roundPoint(frame.frontRight),
    rearLeft: roundPoint(frame.rearLeft),
    rearRight: roundPoint(frame.rearRight),
    width: round(frame.width),
  };
}

describe("state.wheel-frame", () => {
  it("[state.wheel-frame#regiment] frames the regiment with its short rear rank", () => {
    const game = regimentOfSeven();
    expect(rounded(wheelFrame(game.units, game.stands))).toEqual({
      frontLeft: [-12.5, 12.5],
      frontRight: [62.5, 12.5],
      rearLeft: [-12.5, -62.5],
      rearRight: [62.5, -62.5],
      width: 75,
    });
  });

  it("[state.wheel-frame#turned] frames a stand facing east", () => {
    const stand = standAt("A".repeat(21), { shape: "rect", width: 25, depth: 50 }, 0, 0, 900);
    expect(rounded(wheelFrame([unitOf("U".repeat(21), [stand.id])], [stand]))).toEqual({
      frontLeft: [25, 12.5],
      frontRight: [25, -12.5],
      rearLeft: [-25, 12.5],
      rearRight: [-25, -12.5],
      width: 25,
    });
  });

  it("[state.wheel-frame#group] frames two units side by side as one", () => {
    const stands = [0, 25, 50, 100, 125, 150].map((x) =>
      standAt(`S${x}`.padEnd(21, "X"), SQUARE_25, x),
    );
    const ids = stands.map(({ id }) => id);
    const units = [
      unitOf("U1".padEnd(21, "X"), ids.slice(0, 3), CLOSE_ORDER_3),
      unitOf("U2".padEnd(21, "X"), ids.slice(3), CLOSE_ORDER_3),
    ];
    expect(rounded(wheelFrame(units, stands))).toMatchObject({
      frontLeft: [-12.5, 12.5],
      frontRight: [162.5, 12.5],
      width: 175,
    });
  });

  it("[state.wheel-frame#round] frames a skirmish unit of round stands", () => {
    const stands = [standAt("A".repeat(21), ROUND_25, 0), standAt("B".repeat(21), ROUND_25, 100)];
    const unit = unitOf(
      "U".repeat(21),
      stands.map(({ id }) => id),
    );
    expect(rounded(wheelFrame([unit], stands))).toMatchObject({
      frontLeft: [-12.5, 12.5],
      frontRight: [112.5, 12.5],
      rearLeft: [-12.5, -12.5],
      rearRight: [112.5, -12.5],
    });
  });

  it("needs at least one unit", () => {
    expect(() => wheelFrame([], [])).toThrow();
  });
});
