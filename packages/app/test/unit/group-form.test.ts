import type { Command } from "@wargaming/core/commands/command.ts";
import { createGameStore, type GameStore } from "@wargaming/core/game-store.ts";
import type { Base } from "@wargaming/core/model/base.ts";
import { standAt, tableWith } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  closeOrderAllowed,
  filesRange,
  groupFormDefaults,
  MIXED_BASES_MESSAGE,
  readGroupForm,
  unitGroupArgs,
} from "#/logic/unit-form.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { groupSelected, selectedStands } from "#/shell/group-selected.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_32: Base = { shape: "round", diameter: 32 };
const SQUARE_20: Base = { shape: "rect", width: 20, depth: 20 };
const SQUARE_40: Base = { shape: "rect", width: 40, depth: 40 };
const M = "stand-M-0000000000000";
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const NEW_UNIT = "new-unit-000000000000";

/** A game store that records every command it is given. */
function recordingStore(store: GameStore, commands: Command[]): GameStore {
  return {
    ...store,
    dispatch(command) {
      commands.push(command);
      return store.dispatch(command);
    },
  };
}

function unitHolding(store: GameStore, standId: string): string {
  return store.getState().units.find(({ standIds }) => standIds.includes(standId))?.id ?? "";
}

describe("group form", () => {
  it("[unit.group-dialog#regiment] two stands default to close order in 2 files, named as given", () => {
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)];
    const fields = groupFormDefaults("Unit 3", stands, "in");

    expect(fields).toMatchObject({ name: "Unit 3", formation: "close-order", files: "2" });
    expect(readGroupForm(fields, stands, "in")).toEqual({
      errors: {},
      group: { name: "Unit 3", formation: { type: "close-order", files: 2 } },
    });
  });

  it("[unit.group-dialog#regiment] Files default to 5 for more than five stands", () => {
    const stands = [0, 1, 2, 3, 4, 5, 6].map((i) => standAt(`S${i}`, SQUARE_25, i * 30));
    expect(groupFormDefaults("Unit 2", stands, "in").files).toBe("5");
  });

  it("Files must be from 1 to the number of stands", () => {
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 30)];
    const fields = { ...groupFormDefaults("Unit 3", stands, "in"), files: "3" };
    expect(readGroupForm(fields, stands, "in")).toEqual({
      errors: { files: "Enter a whole number from 1 to 2." },
      group: null,
    });
  });

  it("[unit.mixed-bases#group] mixed bases can only skirmish, and say why", () => {
    const stands = [standAt(A, SQUARE_25, 0), standAt(B, ROUND_32, 100)];
    const fields = groupFormDefaults("Unit 3", stands, "in");

    expect(closeOrderAllowed(stands)).toBe(false);
    expect(fields.formation).toBe("skirmish");
    expect(readGroupForm(fields, stands, "in").group).toEqual({
      name: "Unit 3",
      formation: { type: "skirmish", chain: 25, spread: 229 },
    });
    expect(readGroupForm({ ...fields, formation: "close-order" }, stands, "in")).toEqual({
      errors: { formation: MIXED_BASES_MESSAGE },
      group: null,
    });
    expect(MIXED_BASES_MESSAGE).toBe(
      "Close order needs bases that fill one slot or a whole block of slots.",
    );
  });

  const monsterAndTwo = () => [
    standAt(A, SQUARE_20, 0),
    standAt(B, SQUARE_20, 100),
    standAt(M, SQUARE_40, 200),
  ];

  it("[unit.files-range#monster] Files around a monster run from 2 to 4", () => {
    const stands = monsterAndTwo();
    const fields = groupFormDefaults("Unit 4", stands, "in");
    const message = "Enter a whole number from 2 to 4.";

    expect(filesRange(stands)).toEqual({ min: 2, max: 4 });
    expect(readGroupForm({ ...fields, files: "1" }, stands, "in")).toEqual({
      errors: { files: message },
      group: null,
    });
    expect(readGroupForm({ ...fields, files: "5" }, stands, "in")).toEqual({
      errors: { files: message },
      group: null,
    });
    expect(readGroupForm({ ...fields, files: "4" }, stands, "in")).toEqual({
      errors: {},
      group: { name: "Unit 4", formation: { type: "close-order", files: 4 } },
    });
  });

  it("[unit.files-range#monster] with one base, Files run from 1 to the number of stands", () => {
    const stands = [0, 1, 2].map((i) => standAt(`S${i}`, SQUARE_25, i * 30));
    expect(filesRange(stands)).toEqual({ min: 1, max: 3 });
  });

  it("[unit.files-range#monster] a default Files below the widest span is raised to it", () => {
    const stands = [
      standAt(A, SQUARE_20, 0),
      standAt(M, { shape: "rect", width: 60, depth: 20 }, 100),
    ];
    expect(filesRange(stands)).toEqual({ min: 3, max: 4 });
    expect(groupFormDefaults("Unit 3", stands, "in").files).toBe("3");
  });

  it("[unit.mixed-bases#fits] bases that fit default to close order in 3 files, with no message", () => {
    const stands = monsterAndTwo();
    const fields = groupFormDefaults("Unit 4", stands, "in");

    expect(closeOrderAllowed(stands)).toBe(true);
    expect(fields).toMatchObject({ formation: "close-order", files: "3" });
    expect(readGroupForm(fields, stands, "in").errors).toEqual({});
  });

  it("builds the unit.group args with the stands in the order given", () => {
    const group = { name: "Unit 3", formation: { type: "close-order", files: 2 } } as const;
    expect(unitGroupArgs(group, [B, A], NEW_UNIT)).toEqual({
      unit: { id: NEW_UNIT, name: "Unit 3", formation: group.formation, standIds: [B, A] },
    });
  });
});

describe("grouping the selection", () => {
  const skirmish = {
    name: "Unit 4",
    formation: { type: "skirmish", chain: 25, spread: 229 },
  } as const;

  function game() {
    return createGameStore(
      tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100), standAt(C, SQUARE_25, 200)),
    );
  }

  it("[unit.group-order#stands] stands Alt+Shift-clicked C, A, B group as [C, A, B]", () => {
    const commands: Command[] = [];
    const store = recordingStore(game(), commands);
    const selection = createSelectionStore();
    for (const standId of [C, A, B]) {
      const hit = { standId, unitId: unitHolding(store, standId) };
      selection.dispatch({ type: "click", hit, shift: true, alt: true });
    }

    expect(selectedStands({ store, selection }).map(({ id }) => id)).toEqual([C, A, B]);
    const result = groupSelected({ store, selection }, skirmish, () => NEW_UNIT);

    expect(result.ok).toBe(true);
    expect(commands).toEqual([
      {
        type: "unit.group",
        args: { unit: { id: NEW_UNIT, ...skirmish, standIds: [C, A, B] } },
      },
    ]);
    expect(selection.getSelection()).toEqual({ kind: "units", ids: [NEW_UNIT] });
  });

  it("[unit.group-order#stands] units group in the order selected, each in its own order", () => {
    const commands: Command[] = [];
    const store = recordingStore(game(), commands);
    const selection = createSelectionStore();
    for (const standId of [B, A]) {
      const hit = { standId, unitId: unitHolding(store, standId) };
      selection.dispatch({ type: "click", hit, shift: true, alt: false });
    }

    groupSelected({ store, selection }, skirmish, () => NEW_UNIT);

    expect(commands[0]).toMatchObject({ args: { unit: { standIds: [B, A] } } });
  });
});
