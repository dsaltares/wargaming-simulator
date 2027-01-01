import { applyCommand } from "@wargaming/core/apply-command.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { Seat } from "@wargaming/core/model/seat.ts";
import { okState } from "@wargaming/core/test/fixtures.ts";
import { type BattleCardCode, reserveOf, withArmy } from "@wargaming/core/triumph/army.ts";
import type { Battle, Side } from "@wargaming/core/triumph/battle.ts";
import { describe, expect, it } from "vitest";
import { PACKS } from "#/logic/packs/index.ts";
import { newGameFor } from "#/logic/packs/new-game.ts";
import {
  battleAfter,
  deploymentActions,
  deploymentAdd,
  deploymentSeat,
  deploymentShown,
  deploymentText,
  placeTroopsSeat,
  type ShownDeployment,
} from "#/logic/triumph/deployment-text.ts";
import { createAppStore } from "#/shell/app-store.ts";
import { importSample, newTriumphGame } from "#test/fixtures/triumph-sample.ts";

const NAMES = { a: "Ann", b: "Bo" };
const HOLD_BACK =
  "You may hold back up to 16 points of troops for a flank march, but none of your centre troops. Don't add them yet.";

function shown(battle: Partial<Battle> & Pick<Battle, "step">): ShownDeployment {
  const full: Battle = { advantage: "b", flankMarches: [], lateCamps: [], ...battle };
  const deployment = deploymentShown({ ...triumphGame(), battle: full });
  return deployment ?? expect.unreachable();
}

function triumphGame(): GameState {
  let next = 0;
  const game = newGameFor(PACKS.triumph, () => `id${String(next++).padStart(19, "0")}`);
  return {
    ...game,
    players: [
      { seat: 1, name: "Ann", colour: "red" },
      { seat: 2, name: "Bo", colour: "blue" },
    ],
  };
}

const read = (battle: Partial<Battle> & Pick<Battle, "step">) => deploymentText(shown(battle));

describe("what each step says", () => {
  it("[battle.text#steps] every step's heading and text name the step's player and edge", () => {
    expect([read({ step: "first-camp" }), read({ step: "second-camp" })]).toEqual([
      {
        step: 1,
        heading: "Ann: camp",
        lines: [
          "Place your camp in open terrain, touching the far edge and wholly in the centre third of the table.",
        ],
      },
      {
        step: 2,
        heading: "Bo: camp",
        lines: [
          "Place your camp in open terrain, touching the near edge and wholly in the centre third of the table.",
        ],
      },
    ]);
    expect(read({ step: "centre" })).toEqual({
      step: 3,
      heading: "Ann: centre troops",
      lines: [
        "Place at least 24 points of troops in the centre third of the table, within 8 MU of the far edge: battle line troops first, then other troops, then Skirmishers, and allies last. Don't add a stand that garrisons your camp.",
      ],
    });
    expect(read({ step: "army" })).toEqual({
      step: 4,
      heading: "Bo: all troops",
      lines: [
        "Place all your troops within 8 MU of the near edge, at least 24 points of them in the centre third of the table: battle line troops first, then other troops, then Skirmishers, and allies last. Don't add a stand that garrisons your camp.",
      ],
    });
    expect(read({ step: "rest" })).toEqual({
      step: 5,
      heading: "Ann: remaining troops",
      lines: [
        "Place the rest of your troops within 8 MU of the far edge. Don't add a stand that garrisons your camp.",
      ],
    });
  });

  it("[battle.text#steps] the late camps and the first turn", () => {
    expect(read({ step: "late-first-camp", lateCamps: ["a"] })).toEqual({
      step: 5,
      heading: "Ann: camp",
      lines: ["Place your camp in open terrain, touching the far edge anywhere along it."],
    });
    expect(read({ step: "late-second-camp", lateCamps: ["b"] })).toEqual({
      step: 5,
      heading: "Bo: camp",
      lines: ["Place your camp in open terrain, touching the near edge anywhere along it."],
    });
    expect(read({ step: "first-turn" })).toEqual({
      step: 6,
      heading: "Bo: first turn",
      lines: ["Both armies are deployed. Bo takes the first turn."],
    });
  });
});

describe("what the card says about flank marches", () => {
  const steps = ["first-camp", "second-camp", "centre", "army", "rest", "first-turn"] as const;
  const holdsBack = (flankMarches: Side[]) =>
    steps.filter((step) => read({ step, flankMarches }).lines.includes(HOLD_BACK));

  it("[battle.flank#one] only Ann's troop steps may hold back, and only Ann may flank march", () => {
    expect(holdsBack(["a"])).toEqual(["centre", "rest"]);
    expect(read({ step: "first-turn", flankMarches: ["a"] }).lines).toEqual([
      "Both armies are deployed. Bo takes the first turn.",
      "Ann may place a flank march in their first turn.",
    ]);
  });

  it("[battle.flank#both] both hold back, and the advantaged Bo's flank march comes first", () => {
    expect(read({ step: "army", flankMarches: ["a", "b"] }).lines).toContain(HOLD_BACK);
    expect(read({ step: "first-turn", flankMarches: ["a", "b"] }).lines).toEqual([
      "Both armies are deployed. Bo takes the first turn.",
      "Bo may place a flank march in their first turn.",
      "Ann may place a flank march in their first turn.",
    ]);
  });
});

describe("when the card shows", () => {
  const battle: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };

  it("[battle.card#done] not when done, without a battle, or on another table", () => {
    const game = triumphGame();
    expect(deploymentShown({ ...game, battle })?.names).toEqual(NAMES);
    expect(deploymentShown({ ...game, battle: { ...battle, step: "done" } })).toBeNull();
    expect(deploymentShown(game)).toBeNull();
    expect(
      deploymentShown({ ...game, battle, table: { ...game.table, width: 1200, depth: 640 } }),
    ).toBeNull();
  });

  it("[battle.card#done] not in a Generic game or with one player", () => {
    const game = triumphGame();
    const { game: _triumph, ...generic } = game;
    expect(deploymentShown({ ...generic, battle })).toBeNull();
    expect(deploymentShown({ ...game, players: game.players?.slice(0, 1), battle })).toBeNull();
  });
});

describe("what the card shows as the game changes", () => {
  it("[battle.card#follows] follows a renamed player, a resized table, undo, redo and a new game", () => {
    const { players: _, ...game } = triumphGame();
    const battle: Battle = { advantage: "b", flankMarches: [], lateCamps: [], step: "centre" };
    const store = createAppStore({ ...game, battle });
    const heading = () => {
      const deployment = deploymentShown(store.getState());
      return deployment === null ? null : deploymentText(deployment).heading;
    };
    expect(heading()).toBe("Player 1: centre troops");

    const players = [
      { seat: 1, name: "Ann", colour: "red" as const },
      { seat: 2, name: "Player 2", colour: "blue" as const },
    ];
    expect(store.dispatch({ type: "players.set", args: { players } }).ok).toBe(true);
    expect(heading()).toBe("Ann: centre troops");

    expect(store.dispatch({ type: "table.setup", args: { width: 1200, depth: 640 } }).ok).toBe(
      true,
    );
    expect(heading()).toBeNull();
    store.undo();
    expect(heading()).toBe("Ann: centre troops");
    store.redo();
    expect(heading()).toBeNull();
    store.undo();
    expect(heading()).toBe("Ann: centre troops");

    store.replace(newTriumphGame());
    expect(heading()).toBeNull();
  });
});

describe("the card's buttons", () => {
  it("[battle.advance#through] Done goes to the next step, Finish alone at the first turn", () => {
    const first = shown({ step: "first-camp" }).battle;
    expect(deploymentActions("first-camp")).toEqual(["done", "late-camp", "end"]);
    expect(deploymentActions("centre")).toEqual(["done", "end"]);
    expect(deploymentActions("first-turn")).toEqual(["finish"]);
    expect(battleAfter(first, "done")).toEqual({ ...first, step: "second-camp" });
    expect(battleAfter({ ...first, step: "first-turn" }, "finish")).toEqual({
      ...first,
      step: "done",
    });
  });

  it("[battle.advance#end] End setup goes to done", () => {
    const second = shown({ step: "second-camp" }).battle;
    expect(battleAfter(second, "end")).toEqual({ ...second, step: "done" });
  });

  it("[battle.late-camp#first] the pack train adds the step's player to the late camps", () => {
    const first = shown({ step: "first-camp" }).battle;
    expect(battleAfter(first, "late-camp")).toEqual({
      ...first,
      lateCamps: ["a"],
      step: "second-camp",
    });
    expect(deploymentActions("late-first-camp")).toEqual(["done", "end"]);
  });
});

describe("adding units from the card", () => {
  it("[battle.add#buttons] Add camp at every camp step, Add troops at centre, army and rest, neither at first-turn", () => {
    const steps = [
      "first-camp",
      "second-camp",
      "centre",
      "army",
      "rest",
      "late-first-camp",
      "late-second-camp",
      "first-turn",
    ] as const;
    expect(steps.map(deploymentAdd)).toEqual([
      "camp",
      "camp",
      "troops",
      "troops",
      "troops",
      "camp",
      "camp",
      null,
    ]);
  });

  it("[battle.add#buttons] the step's player is the far one at first-camp with advantage a, the near one at army", () => {
    const at = (step: Battle["step"], advantage: Side = "a"): GameState => ({
      ...triumphGame(),
      battle: { advantage, flankMarches: [], lateCamps: [], step },
    });
    expect(deploymentSeat(at("first-camp"))).toBe(2);
    expect(deploymentSeat(at("army"))).toBe(1);
    expect(deploymentSeat(at("army", "b"))).toBe(2);
    expect(deploymentSeat(at("first-turn"))).toBeNull();
    expect(deploymentSeat(at("done"))).toBeNull();
    expect(deploymentSeat(triumphGame())).toBeNull();
  });
});

const NO_CAMP = 'Your list has No Camp: click "Done" without placing one.';
const STANDARD_WAGON =
  "Your list has a Standard Wagon: you may place it with your centre troops instead, as a camp 4 to 6 MU wide and 2 MU deep.";
const PACK_TRAIN = "Your list has Pack Train and Herds: you may place your camp later.";
const PLACE_CAMP =
  "Place your camp in open terrain, touching the far edge and wholly in the centre third of the table.";

describe("what the card says of a list's camp", () => {
  function linesOf(
    cards: BattleCardCode[],
    battle: Partial<Battle> = {},
    seat: Seat = 1,
  ): string[] {
    const full: Battle = {
      advantage: "b",
      flankMarches: [],
      lateCamps: [],
      step: "first-camp",
      ...battle,
    };
    const game = withArmy(triumphGame(), { seat, list: { name: "A list", cards }, offTable: [] });
    const deployment = deploymentShown({ ...game, battle: full }) ?? expect.unreachable();
    return deploymentText(deployment).lines;
  }

  it("[army.card-camp#lines] No Camp's line; the Standard Wagon's then the pack train's; none for a Fortified Camp", () => {
    expect(linesOf(["NC"])).toEqual([PLACE_CAMP, NO_CAMP]);
    expect(linesOf(["PT", "SW"])).toEqual([PLACE_CAMP, STANDARD_WAGON, PACK_TRAIN]);
    expect(linesOf(["FC"])).toEqual([PLACE_CAMP]);
  });

  it("[army.card-camp#lines] after the pack train is put off, the late camp step has the Standard Wagon's line only", () => {
    expect(linesOf(["PT", "SW"], { step: "late-first-camp", lateCamps: ["a"] })).toEqual([
      "Place your camp in open terrain, touching the far edge anywhere along it.",
      STANDARD_WAGON,
    ]);
  });

  it("[army.card-camp#lines] the lines are those of the list of the player whose step it is", () => {
    expect(linesOf(["NC"], { step: "second-camp" })).toHaveLength(1);
    expect(linesOf(["NC"], { step: "second-camp" }, 2)).toEqual([
      "Place your camp in open terrain, touching the near edge and wholly in the centre third of the table.",
      NO_CAMP,
    ]);
    expect(linesOf(["NC"], { step: "centre" })).toHaveLength(1);
  });
});

describe('"Place troops…" on the card', () => {
  const imported = (step: Battle["step"]): GameState => ({
    ...okState(applyCommand(newTriumphGame(), importSample())),
    battle: { advantage: "b", flankMarches: [], lateCamps: [], step },
  });

  it("[army.card#open] at centre it is Player 1's, who has a reserve; at army Player 2 has none", () => {
    expect(placeTroopsSeat(imported("centre"))).toBe(1);
    expect(placeTroopsSeat(imported("army"))).toBeNull();
  });

  it("shows at the troop steps only, while the step's player has a stand in reserve", () => {
    expect(placeTroopsSeat(imported("rest"))).toBe(1);
    expect(placeTroopsSeat(imported("first-camp"))).toBeNull();
    expect(placeTroopsSeat(imported("first-turn"))).toBeNull();
    expect(placeTroopsSeat(imported("done"))).toBeNull();
    const game = imported("centre");
    const aside = (game.armies ?? []).map((army) => ({
      ...army,
      offTable: army.offTable.map((stand) => ({ ...stand, place: "aside" as const })),
    }));
    expect(reserveOf({ ...game, armies: aside }, 1)).toEqual([]);
    expect(placeTroopsSeat({ ...game, armies: aside })).toBeNull();
  });
});
