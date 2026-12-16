import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import {
  REGIMENT_UNIT_ID,
  regimentOfSeven,
  standAt,
  tableWith,
  tableWithUnits,
  unitOf,
} from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const SPEARMEN = "SpearmenXXXXXXXXXXXXX";
const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

const editButton = () => page.getByRole("toolbar").getByRole("button", { name: "Edit unit" });
const menuItem = (name: string) => page.getByRole("menuitem", { name });

describe("the Edit unit menu", () => {
  let store: AppStore;
  let selection: SelectionStore;

  async function show(game: GameState, selected: string[] = []) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore({ kind: "units", ids: selected });
    await render(<App store={store} selection={selection} />);
    await mountedCamera();
  }

  function selectUnits(...unitIds: string[]) {
    unitIds.forEach((unitId, i) => {
      const standId = store.getState().units.find(({ id }) => id === unitId)?.standIds[0] ?? "";
      selection.dispatch({ type: "click", hit: { standId, unitId }, shift: i > 0, alt: false });
    });
  }

  it("[unit.edit-menu#disabled] disabled with none, enabled without Ungroup for one, disabled for two", async () => {
    await show(tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)));
    const [first, second] = store.getState().units.map(({ id }) => id);
    await expect.element(editButton()).toBeDisabled();

    selectUnits(first ?? "");
    await expect.element(editButton()).toBeEnabled();
    await userEvent.click(editButton());
    await expect.element(menuItem("Rename…")).toBeEnabled();
    await expect.element(menuItem("Formation…")).toBeEnabled();
    await expect.element(menuItem("Ungroup")).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{Escape}");

    selectUnits(first ?? "", second ?? "");
    await expect.element(editButton()).toBeDisabled();
  });

  it("is disabled in measure mode", async () => {
    const game = createNewGame();
    await show(game, [game.units[0]?.id ?? ""]);
    await expect.element(editButton()).toBeEnabled();
    await userEvent.click(page.getByRole("button", { name: "Ruler" }));
    await expect.element(editButton()).toBeDisabled();
  });

  it("[unit.rename-dialog#rename] renames the unit to the trimmed name", async () => {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    await show(game, [unitId]);

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Rename…"));
    const dialog = page.getByRole("dialog", { name: "Rename unit" });
    await expect.element(dialog.getByLabelText("Name")).toHaveValue(game.units[0]?.name ?? "");
    await userEvent.fill(dialog.getByLabelText("Name"), "  Skinks ");
    await userEvent.click(dialog.getByRole("button", { name: "Rename" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.rename");
    expect(store.getState().units[0]?.name).toBe("Skinks");
  });

  it("Rename is disabled for a blank name, and Cancel and Escape rename nothing", async () => {
    const game = createNewGame();
    await show(game, [game.units[0]?.id ?? ""]);
    const dialog = page.getByRole("dialog", { name: "Rename unit" });

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Rename…"));
    await userEvent.fill(dialog.getByLabelText("Name"), "   ");
    await expect.element(dialog.getByText("Enter a name of 1 to 40 characters.")).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Rename" })).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect.element(dialog).not.toBeInTheDocument();

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Rename…"));
    await expect.element(dialog).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();

    expect(bridge().commandCount()).toBe(0);
  });

  it("[unit.formation-dialog#skirmish] switches the regiment to skirmish without moving a stand", async () => {
    const game = regimentOfSeven();
    await show(game, [REGIMENT_UNIT_ID]);

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Formation…"));
    const dialog = page.getByRole("dialog", { name: "Formation" });
    await expect.element(dialog.getByRole("radio", { name: "Close order" })).toBeChecked();
    await expect.element(dialog.getByLabelText("Files")).toHaveValue("3");
    await userEvent.click(dialog.getByRole("radio", { name: "Skirmish" }));
    await userEvent.click(dialog.getByRole("button", { name: "Apply" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.formation");
    const { units, stands } = store.getState();
    expect(units[0]?.formation).toEqual({ type: "skirmish", chain: 25, spread: 229 });
    expect(stands).toEqual(game.stands);
  });

  it("Files go from 1 to the unit's stand count", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Formation…"));
    const dialog = page.getByRole("dialog", { name: "Formation" });
    await userEvent.fill(dialog.getByLabelText("Files"), "8");
    await expect.element(dialog.getByText("Enter a whole number from 1 to 7.")).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Apply" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(bridge().commandCount()).toBe(0);
  });

  it("[unit.ungroup-action#names] ungroups Spearmen into Spearmen 1 and 2, both selected", async () => {
    await show(
      tableWithUnits({
        unit: unitOf(SPEARMEN, [A, B], { type: "close-order", files: 2 }, "Spearmen"),
        stands: [standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 25)],
      }),
      [SPEARMEN],
    );

    await userEvent.click(editButton());
    await userEvent.click(menuItem("Ungroup"));

    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.ungroup");
    const { units } = store.getState();
    expect(units.map(({ name, standIds }) => ({ name, standIds }))).toEqual([
      { name: "Spearmen 1", standIds: [A] },
      { name: "Spearmen 2", standIds: [B] },
    ]);
    for (const { id } of units) {
      expect(id).toMatch(NEW_ID);
    }
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: units.map(({ id }) => id) });
  });
});
