import type { Command } from "@wargaming/core/commands/command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { afterEach, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { getScene } from "#/renderer/scene-access.ts";
import { createSelectionStore, type SelectionStore } from "#/renderer/selection-store.ts";
import { App } from "#/shell/app.tsx";
import { type AppStore, createAppStore } from "#/shell/app-store.ts";
import { resetTheme } from "#test/browser/theme-helpers.tsx";
import { mountedCamera } from "#test/browser/view-helpers.ts";

const SPEAR_STAND = "SpearStandXXXXXXXXXXX";
const SPEAR_UNIT = "SpearUnitXXXXXXXXXXXX";
const TRIUMPH_ROWS = ["Supported", "Screened", "Garrisoned", "Moved"];

const toolbarButton = (name: string) =>
  page.getByRole("toolbar").getByRole("button", { name, exact: true });
const tokensPanel = () => page.getByRole("complementary", { name: "Tokens" });
const panelButton = (name: string) => tokensPanel().getByRole("button", { name, exact: true });
const woundsHeading = () => tokensPanel().getByRole("heading", { name: "Wounds", exact: true });

const GENERIC_ROWS = [
  "Activated",
  "Pinned",
  "Suppressed",
  "Shaken",
  "Disordered",
  "Fleeing",
  "Charged",
  "Engaged",
  "Overwatch",
  "Hidden",
  "Fatigue",
  "Objective",
];

/** The names of the panel's rows, token rows then wound rows, top to bottom. */
function rowNames(): string[] {
  return [...tokensPanel().element().querySelectorAll("output")].map(
    (output) => document.getElementById(output.getAttribute("aria-labelledby") ?? "")?.textContent,
  ) as string[];
}

/** A Triumph! game with one "Spear" of one 40 × 15 mm stand. */
function spear(tokens?: UnitToken[], wounds?: number): GameState {
  const stand = {
    ...standAt(SPEAR_STAND, { shape: "rect", width: 40, depth: 15 }, 0),
    troop: { type: "spear" } as const,
    ...(wounds === undefined ? {} : { wounds }),
  };
  const unit = unitOf(SPEAR_UNIT, [SPEAR_STAND], undefined, "Spear");
  const withTokens = tokens === undefined ? unit : { ...unit, tokens };
  return { ...tableWithUnits({ unit: withTokens, stands: [stand] }), game: "triumph" };
}

describe("the Tokens panel in each game", () => {
  let store: AppStore;
  let selection: SelectionStore;
  let applied: Command[];
  let unsubscribe: () => void = () => undefined;

  async function show(game: GameState, unitId: string): Promise<void> {
    await resetTheme();
    store = createAppStore(game);
    applied = [];
    unsubscribe = store.onApplied((command) => applied.push(command));
    selection = createSelectionStore({ kind: "units", ids: [unitId] });
    await render(<App store={store} selection={selection} />);
    await mountedCamera();
    await expect
      .poll(() => getScene()?.getObjectByName(`stand:${game.stands[0]?.id}`))
      .toBeTruthy();
    await userEvent.click(toolbarButton("Tokens"));
    await expect.element(tokensPanel()).toBeVisible();
  }

  afterEach(() => unsubscribe());

  it("[pack.tokens#earlier] a Spear with a Pinned and 2 wounds shows them, each goes once cleared or removed, and a Generic game has its own rows", async () => {
    await show(spear([{ kind: "pinned", count: 1 }], 2), SPEAR_UNIT);

    await expect.poll(rowNames).toEqual(["Pinned", ...TRIUMPH_ROWS, "Stand 1"]);
    await expect.element(woundsHeading()).toBeVisible();
    await expect
      .element(tokensPanel().getByRole("status", { name: "Stand 1", exact: true }))
      .toHaveTextContent("2");

    await userEvent.click(panelButton("Clear Pinned from all units"));

    expect(applied).toEqual([{ type: "tokens.clear", args: { kind: "pinned" } }]);
    await expect.poll(rowNames).toEqual([...TRIUMPH_ROWS, "Stand 1"]);

    await userEvent.click(panelButton("Remove wound from Stand 1"));
    await userEvent.click(panelButton("Remove wound from Stand 1"));

    expect(applied.slice(1)).toEqual(
      [1, 0].map((wounds) => ({
        type: "stand.set-wounds",
        args: { standId: SPEAR_STAND, wounds },
      })),
    );
    await expect.poll(rowNames).toEqual(TRIUMPH_ROWS);
    await expect.element(woundsHeading()).not.toBeInTheDocument();

    const generic = createNewGame();
    store.replace(generic);
    selection.dispatch({ type: "all", unitIds: generic.units.map(({ id }) => id) });
    await expect.poll(rowNames).toEqual([...GENERIC_ROWS, "Stand 1"]);
    await expect.element(woundsHeading()).toBeVisible();
  });
});
