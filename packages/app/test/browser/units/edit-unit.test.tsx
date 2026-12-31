import type { Command } from "@wargaming/core/commands/command.ts";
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
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  isDisabled,
  menuItem,
  openToolbarMenu,
  toolbarItemEnabled,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_25: Base = { shape: "round", diameter: 25 };
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const SKIRMISHERS = "SkirmishersXXXXXXXXXX";
const SPEARMEN = "SpearmenXXXXXXXXXXXXX";
const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

/** The skirmish unit of `state.coherency#in`: round 25 mm stands at (0, 0), (40, 0) and (80, 0). */
function chainOfThree(): GameState {
  return tableWithUnits({
    unit: unitOf(SKIRMISHERS, [A, B, C], { type: "skirmish", chain: 25, spread: 229 }),
    stands: [standAt(A, ROUND_25, 0), standAt(B, ROUND_25, 40), standAt(C, ROUND_25, 80)],
  });
}

const editUnitEnabled = () => toolbarItemEnabled(page, "Edit", "Edit unit");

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

  function recordCommands(): Command[] {
    const applied: Command[] = [];
    store.onApplied((command) => applied.push(command));
    return applied;
  }

  function selectUnits(...unitIds: string[]) {
    unitIds.forEach((unitId, i) => {
      const standId = store.getState().units.find(({ id }) => id === unitId)?.standIds[0] ?? "";
      selection.dispatch({ type: "click", hit: { standId, unitId }, shift: i > 0, alt: false });
    });
  }

  async function openReform() {
    await chooseToolbarItem(page, "Edit", "Edit unit", "Reform…");
    const dialog = page.getByRole("dialog", { name: "Reform" });
    await expect.element(dialog).toBeVisible();
    return dialog;
  }

  function standPlaces() {
    return store.getState().stands.map(({ position, facing }) => ({ ...position, facing }));
  }

  it("[unit.edit-menu#disabled] disabled with none, enabled without Ungroup for one, disabled for two", async () => {
    await show(tableWith(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)));
    const [first, second] = store.getState().units.map(({ id }) => id);
    expect(await editUnitEnabled()).toBe(false);

    selectUnits(first ?? "");
    const submenu = await openToolbarMenu(page, "Edit", "Edit unit");
    expect(
      ["Rename…", "Reform…", "Remove a casualty", "Remove casualties…", "Ungroup"].map((item) =>
        isDisabled(menuItem(submenu, item)),
      ),
    ).toEqual([false, false, false, false, true]);
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => document.querySelector('[role="menu"]')).toBeNull();

    selectUnits(first ?? "", second ?? "");
    expect(await editUnitEnabled()).toBe(false);
  });

  it("is disabled in measure mode", async () => {
    const game = createNewGame();
    await show(game, [game.units[0]?.id ?? ""]);
    expect(await editUnitEnabled()).toBe(true);
    await userEvent.click(page.getByRole("button", { name: "Ruler" }));
    expect(await editUnitEnabled()).toBe(false);
  });

  it("[unit.rename-dialog#rename] renames the unit to the trimmed name", async () => {
    const game = createNewGame();
    const unitId = game.units[0]?.id ?? "";
    await show(game, [unitId]);

    await chooseToolbarItem(page, "Edit", "Edit unit", "Rename…");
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

    await chooseToolbarItem(page, "Edit", "Edit unit", "Rename…");
    await userEvent.fill(dialog.getByLabelText("Name"), "   ");
    await expect.element(dialog.getByText("Enter a name of 1 to 40 characters.")).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Rename" })).toBeDisabled();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect.element(dialog).not.toBeInTheDocument();

    await chooseToolbarItem(page, "Edit", "Edit unit", "Rename…");
    await expect.element(dialog).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog).not.toBeInTheDocument();

    expect(bridge().commandCount()).toBe(0);
  });

  it("[unit.formation-dialog#skirmish] staggers the regiment into skirmish in its 3 files", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const applied = recordCommands();

    const dialog = await openReform();
    await expect.element(dialog.getByRole("radio", { name: "Close order" })).toBeChecked();
    await userEvent.click(dialog.getByRole("radio", { name: "Skirmish" }));
    await expect.element(dialog.getByLabelText("Files")).toHaveValue("3");
    await userEvent.click(dialog.getByRole("button", { name: "Reform" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "unit.reform",
        args: {
          unitId: REGIMENT_UNIT_ID,
          formation: { type: "skirmish", chain: 25, spread: 229 },
          face: "front",
          stagger: 3,
        },
      },
    ]);
    expect(store.getState().units[0]?.formation).toEqual({
      type: "skirmish",
      chain: 25,
      spread: 229,
    });
    expect(standPlaces()).toEqual(
      [
        [-12, -6.7],
        [25, -6.7],
        [62, -6.7],
        [-30.5, -38.7],
        [6.5, -38.7],
        [43.5, -38.7],
        [80.5, -38.7],
      ].map(([x, y]) => ({ x, y, facing: 0 })),
    );
  });

  it("[unit.formation-dialog#skirmish-stays] changes a skirmish unit's spread without moving a stand", async () => {
    const game = chainOfThree();
    await show(game, [SKIRMISHERS]);
    const applied = recordCommands();

    const dialog = await openReform();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Redress the stands" }));
    await userEvent.fill(dialog.getByLabelText("Spread"), "10");
    await userEvent.click(dialog.getByRole("button", { name: "Reform" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "unit.reform",
        args: {
          unitId: SKIRMISHERS,
          formation: { type: "skirmish", chain: 25, spread: 254 },
          face: "front",
        },
      },
    ]);
    const { units, stands } = store.getState();
    expect(units[0]?.formation).toEqual({ type: "skirmish", chain: 25, spread: 254 });
    expect(stands).toEqual(game.stands);
  });

  it("[unit.formation-dialog#centre] forms the regiment up in 4 files about its centre", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const applied = recordCommands();

    const dialog = await openReform();
    await userEvent.fill(dialog.getByLabelText("Files"), "4");
    await userEvent.click(dialog.getByRole("button", { name: "Reform" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "unit.reform",
        args: {
          unitId: REGIMENT_UNIT_ID,
          formation: { type: "close-order", files: 4 },
          face: "front",
        },
      },
    ]);
    expect(standPlaces()).toEqual(
      [
        [-12.5, -12.5],
        [12.5, -12.5],
        [37.5, -12.5],
        [62.5, -12.5],
        [-12.5, -37.5],
        [12.5, -37.5],
        [37.5, -37.5],
      ].map(([x, y]) => ({ x, y, facing: 0 })),
    );
  });

  it("[unit.reform-face#right] faces the regiment right in 3 files", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);
    const applied = recordCommands();

    const dialog = await openReform();
    await expect.element(dialog.getByRole("radio", { name: "Front" })).toBeChecked();
    await expect.element(dialog.getByLabelText("Files")).toHaveValue("3");
    await userEvent.click(dialog.getByRole("radio", { name: "Right" }));
    await userEvent.click(dialog.getByRole("button", { name: "Reform" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "unit.reform",
        args: {
          unitId: REGIMENT_UNIT_ID,
          formation: { type: "close-order", files: 3 },
          face: "right",
        },
      },
    ]);
    expect(standPlaces()).toEqual(
      [
        [50, 0],
        [50, -25],
        [50, -50],
        [25, 0],
        [25, -25],
        [25, -50],
        [0, 0],
      ].map(([x, y]) => ({ x, y, facing: 900 })),
    );
  });

  it("[unit.redress#redress] redresses a skirmish unit in 1 file facing right", async () => {
    await show(chainOfThree(), [SKIRMISHERS]);
    const applied = recordCommands();

    const dialog = await openReform();
    await expect
      .element(dialog.getByRole("checkbox", { name: "Redress the stands" }))
      .toBeChecked();
    await expect.element(dialog.getByLabelText("Files")).toHaveValue("3");
    await userEvent.fill(dialog.getByLabelText("Files"), "1");
    await userEvent.click(dialog.getByRole("radio", { name: "Right" }));
    await userEvent.click(dialog.getByRole("button", { name: "Reform" }));

    await expect.element(dialog).not.toBeInTheDocument();
    expect(applied).toEqual([
      {
        type: "unit.reform",
        args: {
          unitId: SKIRMISHERS,
          formation: { type: "skirmish", chain: 25, spread: 229 },
          face: "right",
          stagger: 1,
        },
      },
    ]);
    expect(standPlaces()).toEqual(
      [
        [61.3, 0],
        [29.3, 18.5],
        [29.3, -18.5],
      ].map(([x, y]) => ({ x, y, facing: 900 })),
    );
  });

  it("[unit.redress#untick] unticking hides Files and holds Face at a disabled Front", async () => {
    await show(chainOfThree(), [SKIRMISHERS]);

    const dialog = await openReform();
    await userEvent.click(dialog.getByRole("radio", { name: "Back" }));
    await expect.element(dialog.getByRole("radio", { name: "Back" })).toBeChecked();
    await userEvent.click(dialog.getByRole("checkbox", { name: "Redress the stands" }));

    await expect.element(dialog.getByLabelText("Files")).not.toBeInTheDocument();
    await expect.element(dialog.getByRole("radio", { name: "Front" })).toBeChecked();
    for (const face of ["Front", "Left", "Right", "Back"]) {
      await expect.element(dialog.getByRole("radio", { name: face })).toBeDisabled();
    }
    await userEvent.keyboard("{Escape}");
    expect(bridge().commandCount()).toBe(0);
  });

  it("[unit.redress#close-order] shows a regiment no Redress checkbox", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);

    const dialog = await openReform();
    const redress = dialog.getByRole("checkbox", { name: "Redress the stands" });
    await expect.element(redress).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole("radio", { name: "Skirmish" }));
    await expect.element(dialog.getByLabelText("Spread")).toBeVisible();
    await expect.element(redress).not.toBeInTheDocument();
  });

  it("Files go from 1 to the unit's stand count", async () => {
    await show(regimentOfSeven(), [REGIMENT_UNIT_ID]);

    const dialog = await openReform();
    await userEvent.fill(dialog.getByLabelText("Files"), "8");
    await expect.element(dialog.getByText("Enter a whole number from 1 to 7.")).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Reform" })).toBeDisabled();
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

    await chooseToolbarItem(page, "Edit", "Edit unit", "Ungroup");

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
