import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { NOTHING_SELECTED, type Selection } from "#/logic/selection.ts";
import { createSelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { bridge } from "./measure-helpers.tsx";
import { resetTheme } from "./theme-helpers.tsx";
import { mountedCamera } from "./view-helpers.ts";

const NEW_ID = /^[A-Za-z0-9_-]{21}$/;
const O = "L1ooseXq8_Pw3rTz-k7L5";
const X = "B1astXXq8_Pw3rTz-k7L5";

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const onTheTable = () =>
  page.getByRole("complementary", { name: "Tokens" }).getByRole("region", { name: "On the table" });
const sectionButton = (name: string) => onTheTable().getByRole("button", { name, exact: true });
const numberOutput = () => onTheTable().getByRole("status", { name: "Number" });

const loose = (...ids: string[]): Selection => ({ kind: "loose", ids });

function newGameWith(...looseTokens: LooseToken[]): GameState {
  return looseTokens.length === 0 ? createNewGame() : { ...createNewGame(), looseTokens };
}

describe("the On the table section of the Tokens panel", () => {
  let store: AppStore;
  let applied: Command[];

  async function show(game: GameState, selected: Selection = NOTHING_SELECTED) {
    await resetTheme();
    store = createAppStore(game);
    await render(<App store={store} selection={createSelectionStore(selected)} />);
    await mountedCamera();
    applied = [];
    store.onApplied((command) => applied.push(command));
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(onTheTable()).toBeVisible();
  }

  function focusOn(x: number, y: number) {
    bridge().setCamera({ ...bridge().getCamera(), focus: { x, y } });
  }

  afterEach(async () => {
    await userEvent.pointer({ keys: "[/MouseLeft]" });
  });

  it("[loose.panel-add#objective] Add Objective then Add Blast add numbered and unnumbered tokens at the rounded focus", async () => {
    await show(newGameWith());
    focusOn(300.4, 199.6);

    await userEvent.click(sectionButton("Add Objective"));
    await userEvent.click(sectionButton("Add Blast"));

    const [objective, blast] = store.getState().looseTokens ?? [];
    expect(applied).toEqual([
      { type: "loose.add", args: { token: objective } },
      { type: "loose.add", args: { token: blast } },
    ]);
    expect(objective).toEqual({
      id: expect.stringMatching(NEW_ID),
      kind: "objective",
      position: { x: 300, y: 200 },
      number: 1,
    });
    expect(blast).toEqual({
      id: expect.stringMatching(NEW_ID),
      kind: "blast",
      position: { x: 300, y: 200 },
    });
    expect(bridge().getSelection()).toEqual(loose(blast?.id ?? ""));

    await userEvent.click(toolbarButton("Undo"));
    await expect.poll(() => bridge().getSelection().ids).toEqual([]);
  });

  it("[loose.panel-add#next-number] a new objective takes the lowest number no objective has", async () => {
    await show(
      newGameWith(
        { id: "O1", kind: "objective", position: { x: 0, y: 100 }, number: 1 },
        { id: "O3", kind: "objective", position: { x: 0, y: 200 }, number: 3 },
        { id: "O0", kind: "objective", position: { x: 0, y: 300 } },
        { id: "M2", kind: "marker", position: { x: 0, y: -100 }, number: 2 },
      ),
    );

    await userEvent.click(sectionButton("Add Objective"));

    expect(store.getState().looseTokens?.at(-1)).toMatchObject({ kind: "objective", number: 2 });
  });

  it("[loose.panel-add#off-table] a marker added with the focus past the west edge goes to (-914, 0)", async () => {
    await show(newGameWith());
    focusOn(-1100, 0);

    await userEvent.click(sectionButton("Add Marker"));

    expect(store.getState().looseTokens?.at(-1)?.position).toEqual({ x: -914, y: 0 });
  });

  it("[loose.panel-number#raise-lower] Raise then Lower three times renumbers the objective down to none", async () => {
    await show(
      newGameWith({ id: O, kind: "objective", position: { x: 200, y: 0 }, number: 2 }),
      loose(O),
    );
    await expect.element(onTheTable().getByRole("heading", { name: "Objective 2" })).toBeVisible();

    await userEvent.click(sectionButton("Raise number"));
    for (let i = 0; i < 3; i++) {
      await userEvent.click(sectionButton("Lower number"));
    }

    expect(applied).toEqual(
      [3, 2, 1, 0].map((number) => ({
        type: "loose.set-number",
        args: { tokenId: O, number },
      })),
    );
    await expect
      .element(onTheTable().getByRole("heading", { name: "Objective", exact: true }))
      .toBeVisible();
    await expect.element(numberOutput()).toHaveTextContent("None");
    await expect.element(sectionButton("Lower number")).toBeDisabled();
  });

  it("[loose.panel-number#two] with two tokens selected there is no Number row", async () => {
    await show(
      newGameWith(
        { id: O, kind: "objective", position: { x: 200, y: 0 } },
        { id: X, kind: "blast", position: { x: -200, y: 0 } },
      ),
      loose(O, X),
    );

    expect(onTheTable().getByText("Number", { exact: true }).query()).toBeNull();
    expect(sectionButton("Raise number").query()).toBeNull();
  });

  it("the Number row is disabled for raising at 99", async () => {
    await show(
      newGameWith({ id: O, kind: "marker", position: { x: 0, y: 0 }, number: 99 }),
      loose(O),
    );

    await expect.element(numberOutput()).toHaveTextContent("99");
    await expect.element(sectionButton("Raise number")).toBeDisabled();
    await expect.element(sectionButton("Lower number")).toBeEnabled();
  });
});
