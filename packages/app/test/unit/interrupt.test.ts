import type { Command } from "@wargaming/core/commands/command.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import type { TerrainPiece } from "@wargaming/core/model/terrain.ts";
import { unitId } from "@wargaming/core/test/fixtures.ts";
import {
  changeId,
  moveCommand,
  STAND_A,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import { type ChangedEntities, isInterrupted, NOTHING_HELD } from "#/logic/changed-entities.ts";
import { isSubjectGone } from "#/logic/dialog-subject.ts";
import { type DragEvent, type DragState, IDLE_DRAG, reduceDrag } from "#/logic/drag.ts";
import { NOTHING_SELECTED, reduceSelection, type Selection } from "#/logic/selection.ts";
import { cancelWhenOthersChange } from "#/renderer/others-changes.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { settle, type TableServer, tableServer } from "#test/fixtures/table-server.ts";

function sit(table: TableServer, username: string): Promise<SharedStore> {
  let next = 0;
  const opening = openSharedStore({
    connection: table.connect(username),
    timers: table.clock,
    newId: () => changeId(username.toLowerCase(), ++next),
  });
  table.clock.advance(0);
  return opening;
}

async function pass(table: TableServer): Promise<void> {
  await settle();
  table.clock.advance(0);
  await settle();
}

function dispatched(store: SharedStore, command: Command): void {
  const result = store.dispatch(command);
  if (!result.ok) {
    throw new Error(`expected the command to apply, got ${result.error.code}`);
  }
}

const at = (store: SharedStore, standId: EntityId) =>
  store.getState().stands.find(({ id }) => id === standId)?.position;

/**
 * A stand drag as the drag controller runs it: it holds its stands, its preview follows the game,
 * and another player's step that changes them cancels it.
 */
function dragOn(store: SharedStore, selection: Selection = NOTHING_SELECTED) {
  let state: DragState = IDLE_DRAG;
  let selected = selection;
  let followed = 0;
  const applied: Command[] = [];
  const reduce = (event: DragEvent) => {
    const result = reduceDrag(state, event, store.getState(), selected);
    state = result.state;
    if (result.select !== undefined) {
      selected = reduceSelection(selected, result.select);
    }
    if (result.command !== undefined && store.dispatch(result.command).ok) {
      applied.push(result.command);
    }
  };
  cancelWhenOthersChange(
    store,
    [
      {
        held: () => (state.kind === "dragging" ? { stands: state.standIds } : NOTHING_HELD),
        gameChanged: () => {
          followed += 1;
        },
      },
    ],
    () => reduce({ type: "cancel" }),
  );
  return {
    grab(standId: EntityId, point: { x: number; y: number }) {
      reduce({ type: "press", standId, point, shift: false, alt: false });
      reduce({
        type: "move",
        point: { x: point.x + 50, y: point.y + 50 },
        shift: false,
        snap: false,
      });
    },
    release: () => reduce({ type: "release" }),
    applied,
    followed: () => followed,
  };
}

const HILL: TerrainPiece = {
  id: "H1llXq8_Pw3rTz-k7Ld5A",
  kind: "hill",
  position: { x: 600, y: 600 },
  facing: 0,
  size: { type: "area", outline: "oval", width: 305, depth: 203, height: 38 },
};

function changed(stands: EntityId[]): ChangedEntities {
  return { stands: new Set(stands), terrain: new Set(), looseTokens: new Set() };
}

describe("changes under one's hands", () => {
  it("[online.interrupt#same] Bo's move of the stand Ana drags ends her drag: it stays where Bo put it, and she applies nothing", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const drag = dragOn(ana);
    drag.grab(STAND_A, { x: 0, y: 0 });

    dispatched(bo, moveCommand(STAND_A, 300, 300));
    await pass(table);
    drag.release();
    await pass(table);

    expect(drag.applied).toEqual([]);
    expect(at(ana, STAND_A)).toEqual({ x: 300, y: 300 });
    expect(at(bo, STAND_A)).toEqual({ x: 300, y: 300 });
    expect(table.server.history.seq).toBe(1);
  });

  it("[online.interrupt#another] Bo's move of another stand leaves Ana's drag going: both end where they were put, on both tables", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const drag = dragOn(ana);
    drag.grab(STAND_A, { x: 0, y: 0 });

    dispatched(bo, moveCommand(STAND_B, 200, 300));
    await pass(table);
    expect(drag.followed()).toBe(1);
    drag.release();
    await pass(table);

    expect(drag.applied).toHaveLength(1);
    for (const store of [ana, bo]) {
      expect(at(store, STAND_A)).toEqual({ x: 50, y: 50 });
      expect(at(store, STAND_B)).toEqual({ x: 200, y: 300 });
    }
  });

  it("[online.interrupt#same] a drag of two units ends when Bo moves one of them", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const drag = dragOn(ana, { kind: "units", ids: [unitId(0), unitId(1)] });
    drag.grab(STAND_A, { x: 0, y: 0 });

    dispatched(bo, moveCommand(STAND_B, 200, 300));
    await pass(table);
    drag.release();
    await pass(table);

    expect(drag.applied).toEqual([]);
    expect(at(ana, STAND_A)).toEqual({ x: 0, y: 0 });
    expect(at(ana, STAND_B)).toEqual({ x: 200, y: 300 });
  });

  it("[online.interrupt#same] one's own steps, once confirmed, never end a drag", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const drag = dragOn(ana);
    dispatched(ana, moveCommand(STAND_B, 200, 300));
    drag.grab(STAND_B, { x: 200, y: 300 });

    await pass(table);
    drag.release();

    expect(drag.applied).toHaveLength(1);
    expect(at(ana, STAND_B)).toEqual({ x: 250, y: 350 });
  });

  it("[online.interrupt#same] ends a drag or turn of a stand, terrain piece or loose token that changed, and no other", () => {
    const step = { stands: new Set(["s"]), terrain: new Set(["t"]), looseTokens: new Set(["l"]) };

    expect(isInterrupted({ stands: ["x", "s"] }, step)).toBe(true);
    expect(isInterrupted({ terrain: ["t"] }, step)).toBe(true);
    expect(isInterrupted({ looseTokens: ["l"] }, step)).toBe(true);
    expect(isInterrupted({ stands: ["t", "l"], terrain: ["s"], looseTokens: ["x"] }, step)).toBe(
      false,
    );
    expect(isInterrupted(NOTHING_HELD, changed(["s"]))).toBe(false);
  });

  it("[online.interrupt#dialog] a dialog's unit is gone once Bo deletes it, and a piece once he deletes that", async () => {
    const table = tableServer({ ...threeStands(), terrain: [HILL] });
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    const rename = { unitId: unitId(0) };
    const editTerrain = { pieceId: HILL.id };
    expect(isSubjectGone(rename, ana.getState())).toBe(false);
    expect(isSubjectGone(editTerrain, ana.getState())).toBe(false);

    dispatched(bo, { type: "units.remove", args: { unitIds: [unitId(0)] } });
    dispatched(bo, { type: "terrain.remove", args: { terrainIds: [HILL.id] } });
    await pass(table);
    await pass(table);

    expect(isSubjectGone(rename, ana.getState())).toBe(true);
    expect(isSubjectGone({ unitId: unitId(1) }, ana.getState())).toBe(false);
    expect(isSubjectGone(editTerrain, ana.getState())).toBe(true);
    expect(isSubjectGone(null, ana.getState())).toBe(false);
  });
});
