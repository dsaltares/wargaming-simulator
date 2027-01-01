import { createGameStore } from "@wargaming/core/game-store.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import { MAP_GROUPS, mirror, SIZE_PRESETS, withIds } from "#/logic/table-setup.ts";
import {
  canApply,
  fieldErrors,
  initialForm,
  keepAvailable,
  mirrorEnabled,
  packMapGroups,
  packSizePresets,
  reduceForm,
  setupCommand,
  type TableSetupForm,
  type TableSetupFormEvent,
  widthEnabled,
} from "#/logic/table-setup-form.ts";

function counter(prefix = "id") {
  let next = 0;
  return () => `${prefix}${String(next++).padStart(21 - prefix.length, "0")}`;
}

const NEW_GAME = createNewGame({ newId: counter() });
const OPEN_BATTLE = MAP_GROUPS[0]?.maps[0];

function withOpenBattle(game: GameState, table = game.table): GameState {
  const layout = OPEN_BATTLE?.layout(game.table) ?? { zones: [], lines: [] };
  return { ...game, table, deployment: withIds(layout, counter("zone")) };
}

function reduceAll(form: TableSetupForm, ...events: TableSetupFormEvent[]): TableSetupForm {
  return events.reduce(reduceForm, form);
}

describe("table setup form", () => {
  it("[setup.dialog] opens on 6 × 4 ft, 72.0 × 48.0 in, no deployment, Mirror off", () => {
    const form = initialForm(NEW_GAME, "in");
    expect(form).toEqual({
      size: "6x4-ft",
      width: "72.0",
      depth: "48.0",
      deployment: "none",
      mirror: false,
    });
    expect(widthEnabled(form)).toBe(false);
    expect(mirrorEnabled(form)).toBe(false);
    expect(keepAvailable(NEW_GAME)).toBe(false);
  });

  it("[setup.dialog#custom-size] opens a 1000 × 700 mm game with a deployment as Custom, Keep current", () => {
    const game = withOpenBattle(NEW_GAME, { ...NEW_GAME.table, width: 1000, depth: 700 });
    const form = initialForm(game, "cm");
    expect(form).toEqual({
      size: "custom",
      width: "100.0",
      depth: "70.0",
      deployment: "keep",
      mirror: false,
    });
    expect(widthEnabled(form)).toBe(true);
    expect(keepAvailable(game)).toBe(true);
  });

  it("[setup.dialog-choices#map-size] Outflank picks Battle March's size and enables Mirror; Thirds keeps it", () => {
    const outflank = reduceAll(initialForm(NEW_GAME, "in"), {
      type: "deployment",
      deployment: "bm-outflank",
      units: "in",
    });
    expect(outflank).toMatchObject({
      size: "battle-march",
      width: "44.0",
      depth: "30.0",
      mirror: false,
    });
    expect(mirrorEnabled(outflank)).toBe(true);

    const thirds = reduceAll(
      outflank,
      { type: "mirror", checked: true },
      { type: "deployment", deployment: "grid-thirds", units: "in" },
    );
    expect(thirds).toMatchObject({ size: "battle-march", width: "44.0", depth: "30.0" });
    expect(mirrorEnabled(thirds)).toBe(false);
  });

  it("[setup.dialog-choices#map-size] unchecks Mirror whenever Deployment changes", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, "in"),
      { type: "deployment", deployment: "bm-outflank", units: "in" },
      { type: "mirror", checked: true },
    );
    expect(form.mirror).toBe(true);
    expect(
      reduceForm(form, { type: "deployment", deployment: "bm-close-encounter", units: "in" }),
    ).toMatchObject({ size: "battle-march", mirror: false });
  });

  it("[setup.dialog-choices#map-size] leaves Mirror unchecked for a map that can't be mirrored", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, "in"),
      { type: "deployment", deployment: "tow-open-battle", units: "in" },
      { type: "mirror", checked: true },
    );
    expect(form.mirror).toBe(false);
  });

  it("[setup.dialog-choices#map-size] None and Keep current leave Size alone", () => {
    const game = withOpenBattle(NEW_GAME);
    const form = reduceAll(
      initialForm(game, "in"),
      { type: "size", size: "2x2-ft", units: "in" },
      { type: "deployment", deployment: "none", units: "in" },
      { type: "deployment", deployment: "keep", units: "in" },
    );
    expect(form).toMatchObject({ size: "2x2-ft", width: "24.0", depth: "24.0" });
  });

  it("[setup.dialog-choices#map-size] a preset fills Width and Depth in the units; Custom keeps them", () => {
    const form = reduceAll(initialForm(NEW_GAME, "cm"), {
      type: "size",
      size: "triumph",
      units: "cm",
    });
    expect(form).toMatchObject({ size: "triumph", width: "96.0", depth: "64.0" });
    expect(reduceForm(form, { type: "size", size: "custom", units: "cm" })).toMatchObject({
      size: "custom",
      width: "96.0",
      depth: "64.0",
    });
  });

  it("[setup.dialog-validation#ranges] rejects 11.9, 141.1 and 40.25 in, accepts 40 × 30.5 in as 1016 × 775 mm", () => {
    const custom = reduceForm(initialForm(NEW_GAME, "in"), {
      type: "size",
      size: "custom",
      units: "in",
    });
    for (const width of ["11.9", "141.1", "40.25"]) {
      const form = reduceForm(custom, { type: "width", text: width });
      expect(fieldErrors(form, "in")).toEqual({ width: "Enter a size from 12 to 141 in." });
      expect(canApply(form, "in")).toBe(false);
      expect(setupCommand(form, NEW_GAME, "in", counter())).toBeNull();
    }
    const form = reduceAll(custom, { type: "width", text: "40" }, { type: "depth", text: "30.5" });
    expect(fieldErrors(form, "in")).toEqual({});
    expect(canApply(form, "in")).toBe(true);
    expect(setupCommand(form, NEW_GAME, "in", counter())).toEqual({ width: 1016, depth: 775 });
  });

  it("[setup.dialog-validation#ranges] gives the centimetre message for each bad field", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, "cm"),
      { type: "size", size: "custom", units: "cm" },
      { type: "width", text: "29.9" },
      { type: "depth", text: "abc" },
    );
    expect(fieldErrors(form, "cm")).toEqual({
      width: "Enter a size from 30 to 360 cm.",
      depth: "Enter a size from 30 to 360 cm.",
    });
    expect(
      fieldErrors(
        reduceAll(form, { type: "width", text: "30" }, { type: "depth", text: "360" }),
        "cm",
      ),
    ).toEqual({});
  });

  it("[setup.dialog-validation#ranges] checks no fields for a preset size", () => {
    const form = reduceForm(initialForm(NEW_GAME, "in"), { type: "width", text: "x" });
    expect(fieldErrors(form, "in")).toEqual({});
  });
});

describe("table setup command", () => {
  it("[setup.dialog-apply] applies nothing on a new game left as it was", () => {
    expect(setupCommand(initialForm(NEW_GAME, "in"), NEW_GAME, "in", counter())).toBeNull();
  });

  it("[setup.dialog-apply] applies nothing with the current size and Keep current", () => {
    const game = withOpenBattle(NEW_GAME);
    expect(setupCommand(initialForm(game, "in"), game, "in", counter())).toBeNull();
  });

  it("[setup.dialog-apply] keeps a custom size's exact mm while its fields are unchanged", () => {
    const game = withOpenBattle(NEW_GAME, { ...NEW_GAME.table, width: 1000, depth: 700 });
    const form = initialForm(game, "in");
    expect(form).toMatchObject({ width: "39.4", depth: "27.6" });
    expect(setupCommand(form, game, "in", counter())).toBeNull();
    expect(
      setupCommand(reduceForm(form, { type: "width", text: "39.5" }), game, "in", counter()),
    ).toEqual({ width: 1003, depth: 700, deployment: game.deployment });
  });

  it("[setup.dialog-apply] Open Battle on 6 × 4 gives its two zones with new IDs", () => {
    const form = reduceForm(initialForm(NEW_GAME, "in"), {
      type: "deployment",
      deployment: "tow-open-battle",
      units: "in",
    });
    const expected = withIds(
      OPEN_BATTLE?.layout({ width: 1829, depth: 1219 }) ?? { zones: [], lines: [] },
      counter(),
    );
    expect(setupCommand(form, NEW_GAME, "in", counter())).toEqual({
      width: 1829,
      depth: 1219,
      deployment: expected,
    });
    expect(expected.zones).toHaveLength(2);
  });

  it("[setup.dialog-apply] lays a map out mirrored when Mirror is checked", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, "in"),
      { type: "deployment", deployment: "bm-outflank", units: "in" },
      { type: "mirror", checked: true },
    );
    const outflank = MAP_GROUPS[1]?.maps.find((map) => map.id === "bm-outflank");
    const size = { width: 1118, depth: 762 };
    expect(setupCommand(form, NEW_GAME, "in", counter())).toEqual({
      ...size,
      deployment: withIds(mirror(outflank?.layout(size) ?? { zones: [], lines: [] }), counter()),
    });
  });

  it("[setup.dialog-apply] lays a grid out on the size chosen with it", () => {
    const form = reduceAll(
      initialForm(NEW_GAME, "in"),
      { type: "size", size: "2x2-ft", units: "in" },
      { type: "deployment", deployment: "grid-halves", units: "in" },
    );
    expect(setupCommand(form, NEW_GAME, "in", counter())).toEqual({
      width: 610,
      depth: 610,
      deployment: {
        zones: [],
        lines: [{ id: "id0000000000000000000", from: { x: -305, y: 0 }, to: { x: 305, y: 0 } }],
      },
    });
  });

  it("[setup.dialog-apply] keeps the same zones on 4 × 4 ft", () => {
    const game = withOpenBattle(NEW_GAME);
    const form = reduceForm(initialForm(game, "in"), { type: "size", size: "4x4-ft", units: "in" });
    expect(setupCommand(form, game, "in", counter())).toEqual({
      width: 1219,
      depth: 1219,
      deployment: game.deployment,
    });
  });

  it("[setup.dialog-apply#keep] 4 × 4 ft with Keep current resizes the table and keeps the same zones", () => {
    const game = withOpenBattle(NEW_GAME);
    const form = reduceForm(initialForm(game, "in"), { type: "size", size: "4x4-ft", units: "in" });
    const args = setupCommand(form, game, "in", counter());
    if (args === null) {
      throw new Error("expected a command");
    }
    const store = createGameStore(game);
    store.dispatch({ type: "table.setup", args });

    expect(store.getHistory().commands).toHaveLength(1);
    expect(store.getState().table).toMatchObject({ width: 1219, depth: 1219 });
    expect(store.getState().deployment).toEqual(game.deployment);
  });

  it("[setup.dialog-apply] None removes a game's deployment", () => {
    const game = withOpenBattle(NEW_GAME);
    const form = reduceForm(initialForm(game, "in"), {
      type: "deployment",
      deployment: "none",
      units: "in",
    });
    expect(setupCommand(form, game, "in", counter())).toEqual({ width: 1829, depth: 1219 });
  });

  it("[setup.dialog-apply] gives 2 × 2 ft for a new size without a deployment", () => {
    const form = reduceForm(initialForm(NEW_GAME, "in"), {
      type: "size",
      size: "2x2-ft",
      units: "in",
    });
    expect(setupCommand(form, NEW_GAME, "in", counter())).toEqual({ width: 610, depth: 610 });
  });
});

describe("table setup form in Triumph!", () => {
  const TriumphGame = newGameFor(PACKS.triumph, counter());
  const customNone = (width: string): TableSetupForm => ({
    ...initialForm(TriumphGame, "mu"),
    size: "custom",
    deployment: "none",
    width,
  });

  it("[pack.table-setup#options] offers only the Triumph! size and map group", () => {
    expect(packSizePresets(PACKS.triumph).map(({ name }) => name)).toEqual([
      "Triumph! (960 × 640 mm)",
    ]);
    expect(PACKS.triumph.customSize).toBe(true);
    expect(
      packMapGroups(PACKS.triumph).map(({ name, maps }) => [name, maps.map((map) => map.name)]),
    ).toEqual([["Triumph!", ["Terrain boxes", "Deployment zones"]]]);
    expect(packSizePresets(PACKS.generic)).toEqual(SIZE_PRESETS);
    expect(packMapGroups(PACKS.generic)).toEqual(MAP_GROUPS);
  });

  it("[pack.table-setup#options] opens a new game on Triumph!, 48.0 × 32.0 MU, Keep current", () => {
    expect(initialForm(TriumphGame, "mu")).toEqual({
      size: "triumph",
      width: "48.0",
      depth: "32.0",
      deployment: "keep",
      mirror: false,
    });
  });

  it("[pack.table-setup] opens a 1829 × 1219 mm Triumph! table on Custom, not 6 × 4 ft", () => {
    const game = { ...TriumphGame, table: { ...TriumphGame.table, width: 1829, depth: 1219 } };
    const form = initialForm(game, "mu");
    expect(form.size).toBe("custom");
    expect(form.width).toBe("91.5");
    expect(form.depth).toBe("61.0");
  });

  it("[pack.table-setup#custom] rejects 14.9 and 180.1 MU and applies 60 MU as 1200 mm", () => {
    for (const width of ["14.9", "180.1"]) {
      expect(fieldErrors(customNone(width), "mu")).toEqual({
        width: "Enter a size from 15 to 180 MU.",
      });
      expect(canApply(customNone(width), "mu")).toBe(false);
    }
    expect(setupCommand(customNone("60"), TriumphGame, "mu", counter())).toEqual({
      width: 1200,
      depth: 640,
    });
  });
});
