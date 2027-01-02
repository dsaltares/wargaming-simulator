import type { Face } from "@wargaming/core/model/dice.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { changeId, threeStands } from "@wargaming/core/test/shared-fixtures.ts";
import type { Dice } from "@wargaming/core/triumph/setup.ts";
import { describe, expect, it } from "vitest";
import type { Army } from "#/logic/triumph/army-fields.ts";
import type { CurrentCard } from "#/logic/triumph/terrain-cards.ts";
import type { Topography } from "#/logic/triumph/terrain-rules.ts";
import { startWizard, wizardReducer } from "#/logic/triumph/terrain-wizard.ts";
import {
  terrainScore,
  type WizardAction,
  type WizardState,
} from "#/logic/triumph/terrain-wizard-state.ts";
import { createTerrainCardStore } from "#/renderer/triumph/terrain-card-store.ts";
import { openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import {
  drawCard,
  drawCurrentCard,
  rollTwoD6,
  untilCancelled,
} from "#/shell/triumph/terrain-rolls.ts";
import { fixedSource } from "#test/fixtures/shared-server.ts";
import {
  type FakeConnection,
  settle,
  type TableServer,
  tableServer,
} from "#test/fixtures/table-server.ts";

type Seat = { store: SharedStore; connection: FakeConnection };

async function sit(table: TableServer, username: string): Promise<Seat> {
  let next = 0;
  const connection = table.connect(username);
  const opening = openSharedStore({
    connection,
    timers: table.clock,
    newId: (): EntityId => changeId(username.toLowerCase(), ++next),
  });
  table.clock.advance(0);
  return { store: await opening, connection };
}

async function pass(table: TableServer, ms = 0): Promise<void> {
  await settle();
  table.clock.advance(ms);
  await settle();
}

/** A server whose draws give the faces in order, each roll followed by a seed of 7. */
function drawing(table: TableServer, ...faces: [Face, Face][]): void {
  table.server.random = fixedSource(...faces.flatMap(([a, b]) => [a - 1, b - 1, 7]));
}

const latestFaces = (store: SharedStore) =>
  store
    .getState()
    .rolls.at(-1)
    ?.dice.map(({ face }) => face);

const roll = (a: number, b: number): WizardAction => ({ type: "roll", dice: [a, b] as Dice });

/** A wizard at "Terrain score", before its roll. */
function atScore(): WizardState {
  const army = (topography: Topography): Army => ({
    invasion: 0,
    maneuver: 0,
    topographies: [topography],
  });
  const actions: WizardAction[] = [
    { type: "army", side: "a", army: army("arable") },
    { type: "army", side: "b", army: army("dry") },
    roll(1, 6),
    { type: "next" },
    roll(2, 1),
    { type: "next" },
  ];
  return actions.reduce(wizardReducer, startWizard({ a: "Ana", b: "Bo" }));
}

describe("the dialogs' rolls at a shared table", () => {
  it("[online.dialog-rolls#own] the wizard's score is its own roll's, not Bo's that arrived first", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const bo = await sit(table, "Bo");
    drawing(table, [6, 6], [1, 2]);
    let state = atScore();
    expect(state.step).toBe("score");

    table.answerDelay = 1000;
    rollTwoD6(ana.store, (dice) => {
      state = wizardReducer(state, { type: "roll", dice });
    });
    await pass(table);
    table.answerDelay = 0;
    bo.store.roll({ dice: ["d6", "d6"], target: null });
    await pass(table);

    expect(latestFaces(ana.store)).toEqual([6, 6]);
    expect(ana.store.isRolling()).toBe(true);
    expect(terrainScore(state)).toBeNull();

    await pass(table, 1000);

    expect(ana.store.isRolling()).toBe(false);
    expect(latestFaces(ana.store)).toEqual([1, 2]);
    expect(terrainScore(state)).toBe(3);
  });

  it("[online.dialog-rolls#cancelled] the wizard's draw joins the log after it was cancelled, and sets no card", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    const cards = createTerrainCardStore();
    const wizard = untilCancelled();
    table.answerDelay = 1000;

    drawCard(ana.store, wizard.wrap(cards.setCard));
    await pass(table);
    wizard.cancel();
    await pass(table, 1000);

    expect(ana.store.getState().rolls).toHaveLength(1);
    expect(table.server.log).toHaveLength(1);
    expect(cards.getState().card).toBeNull();
    expect(ana.store.getState().terrain).toEqual([]);
  });

  it("[online.dialog-rolls#card] the card dialog's draw becomes the current card when it arrives", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    drawing(table, [1, 1]);
    const cards = createTerrainCardStore();
    table.answerDelay = 1000;

    drawCurrentCard(ana.store, cards);
    await pass(table);
    expect(cards.getState().card).toBeNull();
    await pass(table, 1000);

    expect(cards.getState().card).toEqual({ number: 1, turned: false });
  });

  it("[online.disconnected] gives no faces and no card while the game can't be changed, and throws nothing", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    ana.connection.reachable = false;
    ana.connection.drop();
    const given: (readonly Face[] | CurrentCard)[] = [];

    rollTwoD6(ana.store, (faces) => given.push(faces));
    drawCard(ana.store, (card) => given.push(card));
    await pass(table, 1000);

    expect(given).toEqual([]);
    expect(ana.store.isRolling()).toBe(false);
    expect(ana.store.getState().rolls).toEqual([]);
  });

  it("gives nothing for a roll the server refuses, and stops rolling", async () => {
    const table = tableServer(threeStands());
    const ana = await sit(table, "Ana");
    table.server.answers.set(changeId("ana", 1), { accepted: false, refusal: "not-current" });
    const given: Face[][] = [];

    rollTwoD6(ana.store, (faces) => given.push(faces));
    expect(ana.store.isRolling()).toBe(true);
    await pass(table);

    expect(given).toEqual([]);
    expect(ana.store.isRolling()).toBe(false);
    expect(ana.store.getState().rolls).toEqual([]);
  });
});
