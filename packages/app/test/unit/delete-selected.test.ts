import { describe, expect, it } from "vitest";
import { isDeleteKey, removeSelected } from "../../src/logic/delete-selected.ts";

describe("removeSelected", () => {
  it("[delete.selected#button] one stands.remove names every selected stand", () => {
    expect(removeSelected(["A", "C"])).toEqual({
      type: "stands.remove",
      args: { standIds: ["A", "C"] },
    });
  });

  it("[delete.selected#nothing] nothing selected gives no command", () => {
    expect(removeSelected([])).toBeNull();
  });

  it("[delete.selected#keys] Delete and Backspace delete; other keys don't", () => {
    expect(["Delete", "Backspace", "d", "Escape"].map(isDeleteKey)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
