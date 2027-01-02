import { describe, expect, it } from "vitest";
import { PreviewSchema } from "#/shared/preview.ts";
import { STAND_A, STAND_B } from "./shared-fixtures.ts";

function decodes(value: unknown): boolean {
  return PreviewSchema.safeParse(value).success;
}

describe("the shape of a preview", () => {
  it("reads stands, terrain and loose tokens where they are drawn, with what is shown beside them", () => {
    const preview = {
      stands: [{ id: STAND_A, position: { x: 150.5, y: -50 }, facing: 900 }],
      terrain: [{ id: STAND_B, position: { x: 0, y: 0 }, facing: 0 }],
      looseTokens: [{ id: STAND_B, position: { x: -70, y: 0 } }],
      feedback: { type: "move", standId: STAND_A },
    };

    expect(PreviewSchema.parse(preview)).toEqual(preview);
    expect(decodes({})).toBe(true);
  });

  it("reads each kind of feedback", () => {
    const wheel = {
      type: "wheel",
      pivot: { x: 62.5, y: 12.5 },
      from: { x: -12.5, y: 12.5 },
      radius: 75,
      turn: -900,
    };

    expect(decodes({ feedback: wheel })).toBe(true);
    expect(decodes({ feedback: { type: "name", at: STAND_A } })).toBe(true);
    expect(decodes({ feedback: { type: "point", at: STAND_A } })).toBe(false);
  });

  it("refuses a place that isn't a point on the 0.1 mm grid, and a facing out of range", () => {
    const stand = (position: unknown, facing = 0) => ({
      stands: [{ id: STAND_A, position, facing }],
    });

    expect(decodes(stand("here"))).toBe(false);
    expect(decodes(stand({ x: 0.05, y: 0 }))).toBe(false);
    expect(decodes(stand({ x: Number.NaN, y: 0 }))).toBe(false);
    expect(decodes(stand({ x: 0, y: 0 }, 3600))).toBe(false);
  });

  it("refuses an unknown ID shape, an empty list, a facing on a token and an unknown key", () => {
    expect(decodes({ stands: [{ id: "x", position: { x: 0, y: 0 }, facing: 0 }] })).toBe(false);
    expect(decodes({ stands: [] })).toBe(false);
    expect(decodes({ looseTokens: [{ id: STAND_A, position: { x: 0, y: 0 }, facing: 0 }] })).toBe(
      false,
    );
    expect(decodes({ cursor: { x: 0, y: 0 } })).toBe(false);
  });
});
