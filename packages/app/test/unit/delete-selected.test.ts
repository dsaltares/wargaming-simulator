import { applyCommand } from "@wargaming/core/apply-command.ts";
import { okState, REGIMENT_STAND_IDS, regimentOfSeven } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { isDeleteKey, removeSelected } from "#/logic/delete-selected.ts";
import { NOTHING_SELECTED } from "#/logic/selection.ts";

const GAME = regimentOfSeven();

describe("removeSelected", () => {
  it("[delete.selected#button] one units.remove names every selected unit", () => {
    expect(removeSelected({ kind: "units", ids: ["UA", "UC"] }, GAME)).toEqual({
      type: "units.remove",
      args: { unitIds: ["UA", "UC"] },
    });
  });

  it("[delete.selected#nothing] nothing selected gives no command", () => {
    expect(removeSelected(NOTHING_SELECTED, GAME)).toBeNull();
    expect(removeSelected({ kind: "stands", ids: [] }, GAME)).toBeNull();
  });

  it("[delete.selected#loose] one loose.remove names every selected token", () => {
    expect(removeSelected({ kind: "loose", ids: ["O", "X"] }, GAME)).toEqual({
      type: "loose.remove",
      args: { tokenIds: ["O", "X"] },
    });
  });

  it("[delete.selected#keys] Delete and Backspace delete; other keys don't", () => {
    expect(["Delete", "Backspace", "d", "Escape"].map(isDeleteKey)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it("[delete.selected#casualty] a selected stand is removed with one stands.remove and the rear rank refills", () => {
    const S2 = REGIMENT_STAND_IDS[1] ?? "";
    const S7 = REGIMENT_STAND_IDS[6] ?? "";
    const command = removeSelected({ kind: "stands", ids: [S2] }, GAME);

    expect(command).toEqual({ type: "stands.remove", args: { standIds: [S2] } });
    if (command === null) {
      throw new Error("expected a command");
    }
    const after = okState(applyCommand(regimentOfSeven(), command));
    expect(after.stands.find(({ id }) => id === S7)?.position).toEqual({ x: 25, y: 0 });
  });
});
