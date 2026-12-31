import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withPlayer } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWith, unitOf } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import {
  chooseToolbarItem,
  menuOutline,
  openToolbarMenu,
  toolbarItemEnabled,
} from "#test/browser/toolbar.ts";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const SQUARE_25: Base = { shape: "rect", width: 25, depth: 25 };
const ROUND_32: Base = { shape: "round", diameter: 32 };
const SQUARE_20: Base = { shape: "rect", width: 20, depth: 20 };
const SQUARE_40: Base = { shape: "rect", width: 40, depth: 40 };
const M = "stand-M-0000000000000";
const MIXED_BASES = "Close order needs bases that fill one slot or a whole block of slots.";
const A = "stand-A-0000000000000";
const B = "stand-B-0000000000000";
const C = "stand-C-0000000000000";
const NEW_ID = /^[A-Za-z0-9_-]{21}$/;

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("No test bridge");
  }
  return found;
}

/** One-stand units named "Unit 1", "Unit 2", … holding the stands, in that order. */
function namedUnits(...stands: ReturnType<typeof standAt>[]): GameState {
  const game = tableWith(...stands);
  return {
    ...game,
    units: game.units.map((unit, i) =>
      unitOf(unit.id, unit.standIds, unit.formation, `Unit ${i + 1}`),
    ),
  };
}

const groupEnabled = () => toolbarItemEnabled(page, "Edit", "Group");
const openGroupDialog = () => chooseToolbarItem(page, "Edit", "Group");
const dialog = () => page.getByRole("dialog", { name: "Group" });
const confirm = () => dialog().getByRole("button", { name: "Group", exact: true });

describe("the Group dialog", () => {
  let store: AppStore;
  let selection: SelectionStore;

  async function show(game: GameState) {
    await resetTheme();
    store = createAppStore(game);
    selection = createSelectionStore();
    await render(<App store={store} selection={selection} />);
    await mountedCamera();
  }

  /** Clicks the stands in turn, as the selection's click path does, with Shift after the first. */
  function select(standIds: string[], alt = false) {
    standIds.forEach((standId, i) => {
      const unitId = store.getState().units.find(({ standIds: ids }) => ids.includes(standId))?.id;
      const hit = { standId, unitId: unitId ?? "" };
      selection.dispatch({ type: "click", hit, shift: i > 0 || alt, alt });
    });
  }

  it("[unit.group-dialog#regiment] two units grouped in close order with 2 files make Unit 3, selected", async () => {
    await show(namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)));
    select([A, B]);

    await openGroupDialog();
    await expect.element(dialog()).toBeVisible();
    await expect.element(dialog().getByLabelText("Name")).toHaveValue("Unit 3");
    await userEvent.click(dialog().getByRole("radio", { name: "Close order" }));
    await userEvent.fill(dialog().getByLabelText("Files"), "2");
    await userEvent.click(confirm());

    await expect.element(dialog()).not.toBeInTheDocument();
    expect(bridge().commandCount()).toBe(1);
    expect(bridge().lastCommandType()).toBe("unit.group");
    const { units, stands } = store.getState();
    expect(units).toHaveLength(1);
    const [unit] = units;
    expect(unit).toMatchObject({ name: "Unit 3", standIds: [A, B] });
    expect(unit?.id).toMatch(NEW_ID);
    expect(stands.find(({ id }) => id === B)?.position).toEqual({ x: 25, y: 0 });
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [unit?.id] });
  });

  it("[unit.group-dialog#disabled] Group is disabled with a new game's unit selected", async () => {
    await show(createNewGame());
    const [unit] = store.getState().units;
    selection.dispatch({ type: "added", unitId: unit?.id ?? "" });
    expect(await groupEnabled()).toBe(false);
  });

  it("[unit.group-dialog#players] Group is disabled for units of two players, enabled once both are Player 2's", async () => {
    const game = namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200));
    const [first, second] = game.units;
    await show({
      ...game,
      units: [first, second && withPlayer(second, 2)].filter((unit) => unit !== undefined),
    });
    select([A, B]);
    expect(await groupEnabled()).toBe(false);

    await chooseToolbarItem(page, "Edit", "Player", "Player 2");
    expect(bridge().lastCommandType()).toBe("units.set-player");
    expect(bridge().getSelection()).toEqual({ kind: "units", ids: [first?.id, second?.id] });
    expect(await groupEnabled()).toBe(true);
  });

  it("Group is disabled with nothing selected and in measure mode, enabled for two stands", async () => {
    await show(namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)));
    expect(await groupEnabled()).toBe(false);

    select([A, B]);
    expect(await groupEnabled()).toBe(true);

    await userEvent.click(page.getByRole("button", { name: "Ruler" }));
    expect(await groupEnabled()).toBe(false);
  });

  it("sits first under the Edit menu's Unit heading", async () => {
    await show(createNewGame());
    const outline = menuOutline(await openToolbarMenu(page, "Edit"));
    const unit = outline.findIndex((entry) => "heading" in entry && entry.heading === "Unit");
    expect(outline[unit + 1]).toEqual({ item: "Group" });
  });

  it("Cancel, then Escape, group nothing", async () => {
    await show(namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, -200)));
    select([A, B]);

    await openGroupDialog();
    await userEvent.click(dialog().getByRole("button", { name: "Cancel" }));
    await expect.element(dialog()).not.toBeInTheDocument();

    await openGroupDialog();
    await expect.element(dialog()).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(dialog()).not.toBeInTheDocument();

    expect(bridge().commandCount()).toBe(0);
    expect(store.getState().units).toHaveLength(2);
  });

  it("[unit.group-order#stands] stands Alt+Shift-selected C, A, B are grouped as [C, A, B]", async () => {
    await show(
      namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100), standAt(C, SQUARE_25, 200)),
    );
    select([C, A, B], true);

    await openGroupDialog();
    await userEvent.click(dialog().getByRole("radio", { name: "Skirmish" }));
    await userEvent.click(confirm());

    expect(bridge().lastCommandType()).toBe("unit.group");
    expect(store.getState().units.at(-1)?.standIds).toEqual([C, A, B]);
  });

  it("[unit.formation-fields] the Group dialog's Skirmish shows no Files", async () => {
    await show(namedUnits(standAt(A, SQUARE_25, 0), standAt(B, SQUARE_25, 100)));
    select([A, B]);

    await openGroupDialog();
    await userEvent.click(dialog().getByRole("radio", { name: "Skirmish" }));

    await expect.element(dialog().getByLabelText("Chain")).toBeVisible();
    await expect.element(dialog().getByLabelText("Files")).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
  });

  it("[unit.mixed-bases#group] mixed bases disable Close order, choose Skirmish and say why", async () => {
    await show(namedUnits(standAt(A, SQUARE_25, 0), standAt(B, ROUND_32, 100)));
    select([A, B]);

    await openGroupDialog();

    await expect.element(dialog().getByRole("radio", { name: "Close order" })).toBeDisabled();
    await expect.element(dialog().getByRole("radio", { name: "Skirmish" })).toBeChecked();
    await expect.element(dialog().getByText(MIXED_BASES)).toBeVisible();
    await userEvent.keyboard("{Escape}");
  });

  const monsterAndTwo = () =>
    namedUnits(standAt(A, SQUARE_20, 0), standAt(B, SQUARE_20, 100), standAt(M, SQUARE_40, 200));

  it("[unit.files-range#monster] Files around a monster run from 2 to 4", async () => {
    await show(monsterAndTwo());
    select([A, B, M]);

    await openGroupDialog();
    await userEvent.click(dialog().getByRole("radio", { name: "Close order" }));
    const files = dialog().getByLabelText("Files");
    const message = dialog().getByText("Enter a whole number from 2 to 4.");
    for (const value of ["1", "5"]) {
      await userEvent.fill(files, value);
      await expect.element(message).toBeVisible();
      await expect.element(confirm()).toBeDisabled();
    }
    await userEvent.fill(files, "4");
    await expect.element(message).not.toBeInTheDocument();
    await expect.element(confirm()).toBeEnabled();
    await userEvent.keyboard("{Escape}");
  });

  it("[unit.mixed-bases#fits] bases that fit choose Close order in 3 files with no message", async () => {
    await show(monsterAndTwo());
    select([A, B, M]);

    await openGroupDialog();

    const closeOrder = dialog().getByRole("radio", { name: "Close order" });
    await expect.element(closeOrder).toBeEnabled();
    await expect.element(closeOrder).toBeChecked();
    await expect.element(dialog().getByLabelText("Files")).toHaveValue("3");
    await expect.element(dialog().getByText(MIXED_BASES)).not.toBeInTheDocument();
    await expect.element(dialog().getByText(/Enter a whole number/)).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
  });
});
