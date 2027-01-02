import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Preview } from "@wargaming/core/shared/preview.ts";
import { STAND_A, STAND_B, threeStands } from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { NOTHING_HELD } from "#/logic/changed-entities.ts";
import {
  drawnPreviews,
  NO_PREVIEWS,
  type OthersPreviews,
  withPreview,
} from "#/logic/others-previews.ts";

const UNKNOWN = "Z".padEnd(21, "z");
const HOUSE = "H".padEnd(21, "h");
const TOKEN = "T".padEnd(21, "t");

function placed(id: string, x: number, y: number) {
  return { id, position: { x, y }, facing: 0 };
}

function withPieces(): GameState {
  return {
    ...threeStands(),
    terrain: [
      { id: HOUSE, kind: "house", position: { x: 0, y: 0 }, facing: 0, size: { type: "model" } },
    ],
    looseTokens: [{ id: TOKEN, kind: "objective", position: { x: -100, y: 0 }, number: 1 }],
  };
}

function previewsOf(...previews: [string, Preview | null][]): OthersPreviews {
  return previews.reduce<OthersPreviews>(
    (kept, [by, preview]) => withPreview(kept, { from: `${by}-1`, by, preview }),
    NO_PREVIEWS,
  );
}

/** Where each preview draws its stands, by username. */
function standsDrawn(state: GameState, previews: OthersPreviews, held = NOTHING_HELD) {
  return drawnPreviews(state, previews, held).map(({ by, stands }) => ({
    by,
    at: stands.map(({ id, position }) => [id, position.x, position.y]),
  }));
}

describe("the others' previews a table keeps", () => {
  it("keeps them in the order their drags began, and a new message in its place", () => {
    const previews = previewsOf(
      ["Ana", { stands: [placed(STAND_A, 10, 0)] }],
      ["Bo", { stands: [placed(STAND_B, 20, 0)] }],
      ["Ana", { stands: [placed(STAND_A, 30, 0)] }],
    );

    expect(previews.map(({ by }) => by)).toEqual(["Ana", "Bo"]);
    expect(previews[0]?.preview.stands).toEqual([placed(STAND_A, 30, 0)]);
  });

  it("forgets one when it ends, and puts a drag begun again at the end", () => {
    const previews = previewsOf(
      ["Ana", { stands: [placed(STAND_A, 10, 0)] }],
      ["Bo", { stands: [placed(STAND_B, 20, 0)] }],
      ["Ana", null],
      ["Ana", { stands: [placed(STAND_A, 30, 0)] }],
    );

    expect(previews.map(({ by }) => by)).toEqual(["Bo", "Ana"]);
  });

  it("stays the same list when an unknown preview ends", () => {
    const previews = previewsOf(["Ana", { stands: [placed(STAND_A, 10, 0)] }]);

    expect(withPreview(previews, { from: "cy-1", by: "Cy", preview: null })).toBe(previews);
  });
});

describe("what a table draws of the others' previews", () => {
  it("[live.access#unknown] draws the known stand of a preview that also holds an unknown one", () => {
    const previews = previewsOf([
      "Ana",
      { stands: [placed(UNKNOWN, 0, 0), placed(STAND_A, 150, 50)] },
    ]);

    expect(standsDrawn(threeStands(), previews)).toEqual([{ by: "Ana", at: [[STAND_A, 150, 50]] }]);
  });

  it("[live.access#unknown] draws nothing, and gives no label, for a preview of unknown pieces only", () => {
    const previews = previewsOf([
      "Ana",
      {
        stands: [placed(UNKNOWN, 0, 0)],
        terrain: [placed(UNKNOWN, 0, 0)],
        looseTokens: [{ id: UNKNOWN, position: { x: 0, y: 0 } }],
        feedback: { type: "move", standId: UNKNOWN },
      },
    ]);

    expect(drawnPreviews(threeStands(), previews, NOTHING_HELD)).toEqual([]);
  });

  it("[live.same#own] draws no preview of a piece one's own gesture holds, nor its label", () => {
    const previews = previewsOf([
      "Ana",
      { stands: [placed(STAND_A, 150, 50)], feedback: { type: "move", standId: STAND_A } },
    ]);

    expect(drawnPreviews(threeStands(), previews, { stands: [STAND_A] })).toEqual([]);
  });

  it("[live.same#own] still draws the pieces of a preview that one's own gesture doesn't hold", () => {
    const previews = previewsOf([
      "Ana",
      { stands: [placed(STAND_A, 150, 50), placed(STAND_B, 350, 50)] },
    ]);

    expect(standsDrawn(threeStands(), previews, { stands: [STAND_A] })).toEqual([
      { by: "Ana", at: [[STAND_B, 350, 50]] },
    ]);
  });

  it("[live.same#third] draws a piece two others hold for the one who began first, then for the other once it ends", () => {
    const both = previewsOf(
      ["Ana", { stands: [placed(STAND_A, 150, 50)] }],
      ["Bo", { stands: [placed(STAND_A, 0, 100)] }],
      ["Ana", { stands: [placed(STAND_A, 160, 50)] }],
    );
    const afterEscape = withPreview(both, { from: "Ana-1", by: "Ana", preview: null });

    expect(standsDrawn(threeStands(), both)).toEqual([{ by: "Ana", at: [[STAND_A, 160, 50]] }]);
    expect(standsDrawn(threeStands(), afterEscape)).toEqual([
      { by: "Bo", at: [[STAND_A, 0, 100]] },
    ]);
  });

  it("[live.same#third] keeps the label of the later drag for the pieces only it holds", () => {
    const previews = previewsOf(
      ["Ana", { stands: [placed(STAND_A, 150, 50)] }],
      ["Bo", { stands: [placed(STAND_A, 0, 100), placed(STAND_B, 200, 100)] }],
    );

    expect(standsDrawn(threeStands(), previews)).toEqual([
      { by: "Ana", at: [[STAND_A, 150, 50]] },
      { by: "Bo", at: [[STAND_B, 200, 100]] },
    ]);
  });

  it("draws terrain and loose tokens, and leaves out those that are held or gone", () => {
    const previews = previewsOf([
      "Ana",
      {
        terrain: [placed(HOUSE, 100, 50), placed(UNKNOWN, 0, 0)],
        looseTokens: [{ id: TOKEN, position: { x: -70, y: 0 } }],
        feedback: { type: "name", at: HOUSE },
      },
    ]);

    expect(drawnPreviews(withPieces(), previews, NOTHING_HELD)).toEqual([
      {
        from: "Ana-1",
        by: "Ana",
        stands: [],
        terrain: [placed(HOUSE, 100, 50)],
        looseTokens: [{ id: TOKEN, position: { x: -70, y: 0 } }],
        feedback: { type: "name", at: HOUSE },
      },
    ]);
    expect(drawnPreviews(withPieces(), previews, { looseTokens: [TOKEN] })[0]?.looseTokens).toEqual(
      [],
    );
    expect(drawnPreviews(threeStands(), previews, NOTHING_HELD)).toEqual([]);
  });

  it("draws a piece named twice in one preview once", () => {
    const previews = previewsOf([
      "Ana",
      { stands: [placed(STAND_A, 150, 50), placed(STAND_A, 0, 100)] },
    ]);

    expect(standsDrawn(threeStands(), previews)).toEqual([{ by: "Ana", at: [[STAND_A, 150, 50]] }]);
  });
});
