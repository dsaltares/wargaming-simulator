import { encodeJson } from "@wargaming/core/codec.ts";
import type { Command } from "@wargaming/core/commands/command.ts";
import { encodeAutosave } from "@wargaming/core/game-file.ts";
import { record, startHistory } from "@wargaming/core/history.ts";
import type { GameResult } from "@wargaming/core/model/game-result.ts";
import { PLAYERS_CHANGED_MESSAGE as FINISH_PLAYERS_CHANGED } from "@wargaming/core/model/game-result.ts";
import { GameStateSchema } from "@wargaming/core/model/game-state.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { toast } from "sonner";
import type { Camera } from "three";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  CANNOT_CHANGE_MESSAGE,
  OUT_OF_DATE_MESSAGE,
  RECONNECTING_MESSAGE,
} from "#/logic/connection-message.ts";
import { GAME_NOT_FOUND } from "#/logic/game-page.ts";
import { isMac } from "#/logic/platform.ts";
import { PLAYERS_LIST_LABEL } from "#/logic/players-list.ts";
import { PLAYERS_CHANGED_MESSAGE, TAKEN_BACK_MESSAGE } from "#/logic/shared-game.ts";
import { type Denial, OPENING_TABLE, type OpenTable } from "#/logic/table-access.ts";
import type { TableEvent } from "#/logic/table-connection.ts";
import { browserPlatform } from "#/renderer/game-keys-edge.ts";
import { getScene } from "#/renderer/scene-access.ts";
import { AUTOSAVE_KEY } from "#/shell/autosave.ts";
import { BROWSER_TIMERS, openSharedStore, type SharedStore } from "#/shell/shared-store.ts";
import { type FakeClock, type FakeConnection, tableServer } from "#test/fixtures/table-server.ts";
import { createFakeApi, type FakeAccount, type FakeApi, type FakeGame } from "./fake-api.ts";
import {
  ANA,
  expectLocation,
  goBack,
  goTo,
  header,
  openPage,
  submitSignIn,
} from "./pages-helpers.tsx";
import { chooseToolbarItem, menuItem, menuLabels, openToolbarMenu } from "./toolbar.ts";
import { canvasElement, mountedCamera, pixelOf, untilStandHovered } from "./view-helpers.ts";

const BO: FakeAccount = {
  email: "bo@example.com",
  password: "correct horse battery",
  username: "Bo",
};
const CY: FakeAccount = {
  email: "cy@example.com",
  password: "correct horse battery",
  username: "Cy",
};

const DUEL: FakeGame = {
  id: "duel",
  game: "generic",
  name: "Duel",
  seats: 3,
  players: ["Ana", "Bo"],
};
const TABLE_PATH = "/games/duel/table";
const GAME_REQUEST = "GET /api/trpc/lobby.game";
const STAND_ID = "stand-000000000000001";
const UNIT_ID = "unit-0000000000000001";

// The shared store waits on real timers here, so the server's answers do too.
const browserClock = (): FakeClock => ({
  ...BROWSER_TIMERS,
  advance: () => {
    throw new Error("A browser test's clock runs by itself");
  },
  waiting: () => 0,
});

/** Holds the server's answers until `release`, then runs them in the order they were sent. */
function heldClock(): FakeClock & { release: () => void } {
  const clock = browserClock();
  let held: (() => void)[] | undefined = [];
  return {
    ...clock,
    after(ms, run) {
      if (ms === 0 || held === undefined) {
        return clock.after(ms, run);
      }
      held.push(run);
      return () => {
        held = held?.filter((other) => other !== run);
      };
    },
    release() {
      const runs = held ?? [];
      held = undefined;
      for (const run of runs) {
        run();
      }
    },
  };
}

function newGame() {
  const ids = [STAND_ID, UNIT_ID];
  return createNewGame({ newId: () => ids.shift() ?? "extra-000000000000000" });
}

type FakeTables = {
  openTable: OpenTable;
  table: ReturnType<typeof tableServer>;
  /** Every connection the page opened, in order. */
  opened: FakeConnection[];
  /** Whether the server is reachable, for connections open and to come. */
  setReachable: (reachable: boolean) => void;
  /** The next send is refused as the real connection would be: it fails, and the page hears why. */
  refuseNextSend: (denial: Denial) => void;
  /** Cuts the page's connections, which stay cut while the server is unreachable. */
  drop: () => void;
  /** From now on the page's code gives other results than the server's, as after an update. */
  computeOtherResults: () => void;
  /** Another browser at the same table. */
  sit: (username: string) => Promise<SharedStore>;
};

/** The event as a server whose code gives other results than the page's would send it. */
function withOtherHash(event: TableEvent): TableEvent {
  const hash = "f".repeat(14);
  switch (event.type) {
    case "step":
      return { ...event, step: { ...event.step, hash } };
    case "game":
      return { ...event, hash };
    default:
      return event;
  }
}

function fakeTables(username: string, clock = browserClock()): FakeTables {
  const table = tableServer(newGame(), clock);
  const opened: FakeConnection[] = [];
  let reachable = true;
  let refusal: Denial | undefined;
  let otherResults = false;
  const openTable: OpenTable = (_gameId, denied) => {
    const connection = table.connect(username);
    connection.reachable = reachable;
    const follow = connection.follow;
    connection.follow = (lastSeq, listener) =>
      follow(lastSeq, {
        ...listener,
        event: (event) => listener.event(otherResults ? withOtherHash(event) : event),
      });
    const send = connection.send;
    connection.send = (changes) => {
      const denial = refusal;
      if (denial === undefined) {
        return send(changes);
      }
      refusal = undefined;
      denied(denial);
      return Promise.reject(new Error("UNAUTHORIZED"));
    };
    opened.push(connection);
    return connection;
  };
  return {
    openTable,
    table,
    opened,
    setReachable: (value) => {
      reachable = value;
      for (const connection of opened) {
        connection.reachable = value;
      }
    },
    refuseNextSend: (denial) => {
      refusal = denial;
    },
    drop: () => {
      for (const connection of opened) {
        connection.drop();
      }
    },
    computeOtherResults: () => {
      otherResults = true;
    },
    sit: (player) => openSharedStore({ connection: table.connect(player) }),
  };
}

function apiFor(account: FakeAccount | null, tables: FakeTables, down: string[] = []): FakeApi {
  return createFakeApi({
    accounts: [ANA, BO, CY],
    signedInAs: account?.email,
    games: [DUEL],
    openTable: tables.openTable,
    down,
  });
}

const toolbar = () => page.getByRole("toolbar");
const toolbarButton = (name: string) => toolbar().getByRole("button", { name, exact: true });
const connectionStatus = () => page.getByRole("status", { name: "Connection" });
const overlaps = (a: DOMRect, b: DOMRect) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The message about the connection shows, over none of the toolbar, the players and the dice panel. */
function messageUncovered(): void {
  const shown = connectionStatus().element().getBoundingClientRect();
  expect(shown.width).toBeGreaterThan(0);
  const neighbours = [
    toolbar(),
    page.getByRole("region", { name: "Players in this game", exact: true }),
    page.getByRole("complementary", { name: "Dice", exact: true }),
  ];
  for (const neighbour of neighbours) {
    expect(overlaps(shown, neighbour.element().getBoundingClientRect())).toBe(false);
  }
}
const opening = () => page.getByRole("status").getByText(OPENING_TABLE, { exact: true });
const toasts = () =>
  [...document.querySelectorAll("[data-sonner-toast]")].map((shown) => shown.textContent);

function bridge() {
  const found = window.__wargaming;
  if (found === undefined) {
    throw new Error("the test bridge is not installed");
  }
  return found;
}

const standAt = (state = bridge().getState()) =>
  state.stands.find(({ id }) => id === STAND_ID)?.position;

/** Waits for the table, with its stand drawn, and returns the camera. */
async function tableShown(): Promise<Camera> {
  await expect.element(toolbar()).toBeVisible();
  const view = await mountedCamera();
  await expect.poll(() => getScene()?.getObjectByName(`stand:${STAND_ID}`)).toBeTruthy();
  return view;
}

/** Drags the stand from (0, 0) to (150, 50). */
async function dragStand(view: Camera): Promise<void> {
  await pressStand(view);
  await userEvent.pointer({ keys: "[/MouseLeft]" });
}

/** Presses the stand at (0, 0) and drags it to (150, 50), keeping the button held. */
async function pressStand(view: Camera, from = { x: 0, y: 0 }): Promise<void> {
  await untilStandHovered(view, from);
  const target = canvasElement();
  await userEvent.pointer([
    { target, coords: pixelOf(view, from), keys: "[MouseLeft>]" },
    { target, coords: pixelOf(view, { x: from.x + 75, y: from.y + 25 }) },
    { target, coords: pixelOf(view, { x: from.x + 150, y: from.y + 50 }) },
  ]);
}

/** Drops the connection and waits until the page says it is reconnecting. */
async function disconnected(tables: FakeTables): Promise<void> {
  tables.setReachable(false);
  tables.drop();
  await expect.element(connectionStatus().getByText(RECONNECTING_MESSAGE)).toBeVisible();
}

function dispatched(store: SharedStore, command: Command): void {
  const result = store.dispatch(command);
  if (!result.ok) {
    throw new Error(`expected the command to apply, got ${result.error.code}`);
  }
}

const others: SharedStore[] = [];

// Loaded cold, the lazy page outlasts a 1 s poll; a test that doesn't wait for the table would fail.
beforeAll(async () => {
  await import("#/pages/shared-table-page.tsx");
});

async function sit(tables: FakeTables, username: string): Promise<SharedStore> {
  const store = await tables.sit(username);
  others.push(store);
  return store;
}

afterEach(() => {
  for (const store of others.splice(0)) {
    store.dispose();
  }
  // Sonner keeps its toasts across mounts; clear them so each test sees only its own.
  toast.dismiss();
});

describe("opening a shared table", () => {
  it("[online.open#visitor] Cy, who isn't in the game, sees its page with Join, and then Game not found", async () => {
    const tables = fakeTables("Cy");
    await openPage(apiFor(CY, tables), TABLE_PATH);

    await expectLocation("/games/duel");
    await expect.element(page.getByRole("button", { name: "Join", exact: true })).toBeVisible();

    await goTo("/games/nope/table");
    await expectLocation("/games/nope");
    await expect.element(page.getByRole("heading", { level: 1 })).toHaveTextContent(GAME_NOT_FOUND);
    expect(tables.opened).toEqual([]);
  });

  it("[online.open#signed-out] a signed-out browser is sent to /sign-in, and once Ana signs in the table opens", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(null, tables), TABLE_PATH);

    await expectLocation(`/sign-in?next=${encodeURIComponent(TABLE_PATH)}`);
    expect(tables.opened).toEqual([]);
    await submitSignIn(ANA.email, ANA.password);

    await expectLocation(TABLE_PATH);
    await tableShown();
    expect(tables.opened).toHaveLength(1);
  });

  it("[online.open#unreachable] reads Opening the table… while the server doesn't answer, and shows the table without a reload once it does", async () => {
    const tables = fakeTables("Ana");
    tables.setReachable(false);
    const api = apiFor(ANA, tables, [GAME_REQUEST]);
    await openPage(api, TABLE_PATH);

    await expect.element(opening()).toBeVisible();
    await expect
      .poll(() => api.requests.filter((request) => request === GAME_REQUEST).length, {
        timeout: 5000,
      })
      .toBeGreaterThan(2);
    expect(toolbar().query()).toBeNull();

    api.goUp();
    await expect.poll(() => tables.opened.length, { timeout: 10_000 }).toBe(1);
    expect(opening().query()).not.toBeNull();
    tables.setReachable(true);

    await expect.element(toolbar(), { timeout: 10_000 }).toBeVisible();
    expect(opening().query()).toBeNull();
    expect(page.getByText(RECONNECTING_MESSAGE).query()).toBeNull();
    expect(connectionStatus().element().textContent).toBe("");
  });

  it("[page.header] a shared table has no header, while it opens or once it is there", async () => {
    const tables = fakeTables("Ana");
    tables.setReachable(false);
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    await expect.element(opening()).toBeVisible();
    expect(header().query()).toBeNull();

    tables.setReachable(true);
    await tableShown();
    expect(header().query()).toBeNull();
  });

  it("[online.open] leaving the page closes its connection, and Back opens the table again", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    await tableShown();

    await goTo("/games");
    await expectLocation("/games");
    expect(tables.opened.map(({ closed }) => closed)).toEqual([true]);

    await goBack();
    await tableShown();
    expect(tables.opened.map(({ closed }) => closed)).toEqual([true, false]);
  });
});

describe("a shared table", () => {
  it("[online.access#session] with Ana's session ended elsewhere, a move is refused, nobody sees it, and /sign-in is shown", async () => {
    const tables = fakeTables("Ana");
    const api = apiFor(ANA, tables);
    await openPage(api, TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");
    api.endSession();
    tables.refuseNextSend("signed-out");

    await dragStand(view);

    await expectLocation(`/sign-in?next=${encodeURIComponent(TABLE_PATH)}`);
    expect(tables.table.server.log).toEqual([]);
    expect(standAt(bo.getState())).toEqual({ x: 0, y: 0 });
    expect(tables.opened.map(({ closed }) => closed)).toEqual([true]);
  });

  it("[online.access] a player who is no longer in the game is sent to its page", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    tables.refuseNextSend("not-a-player");

    await dragStand(view);

    await expectLocation("/games/duel");
    expect(tables.opened.map(({ closed }) => closed)).toEqual([true]);
  });

  it("[online.share#own-view] Ana selects, pans and measures, and Bo's table hears of none of it", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");
    const boBefore = encodeJson(GameStateSchema, bo.getState());
    let boHeard = 0;
    bo.subscribe(() => {
      boHeard += 1;
    });

    await untilStandHovered(view, { x: 0, y: 0 });
    await userEvent.click(canvasElement(), { position: pixelOf(view, { x: 0, y: 0 }) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    const camera = bridge().getCamera();
    bridge().setCamera({ ...camera, focus: { x: camera.focus.x + 100, y: camera.focus.y } });
    await userEvent.keyboard("{KeyM}");
    expect(bridge().getMeasurement()?.tool).toBe("ruler");

    expect(tables.table.received).toEqual([]);
    expect(boHeard).toBe(0);
    expect(encodeJson(GameStateSchema, bo.getState())).toBe(boBefore);
  });

  it("[online.share#two-tabs] a move in Ana's first tab shows in her second", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const secondTab = await sit(tables, "Ana");

    await dragStand(view);

    await expect.poll(() => standAt(secondTab.getState())).toEqual(standAt());
    expect(standAt()).not.toEqual({ x: 0, y: 0 });
  });

  it("[online.undo] Ana sees Bo undo her move, as a message", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");
    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    await expect.poll(() => bo.getHistory().step).toBe(1);

    expect(bo.undo()).toBe(true);

    await expect.poll(toasts).toEqual(["Bo undid a change"]);
    await expect.poll(() => standAt()).toEqual({ x: 0, y: 0 });
  });

  it("[online.own] Ana's move of a unit Bo removed first is taken back, with the message", async () => {
    const clock = heldClock();
    const tables = fakeTables("Ana", clock);
    tables.table.answerDelay = 1;
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");

    dispatched(bo, { type: "units.remove", args: { unitIds: [UNIT_ID] } });
    await dragStand(view);
    await expect.poll(() => tables.opened[0]?.sends.length).toBe(1);
    clock.release();

    await expect.poll(toasts).toEqual([TAKEN_BACK_MESSAGE]);
    expect(bridge().getState().stands).toEqual([]);
  });

  it("[online.players] Ana saves the players after Bo renamed one: nothing of hers applies, and she sees the message once", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    await tableShown();
    const bo = await sit(tables, "Bo");
    await userEvent.click(menuItem(await openToolbarMenu(page, "Game"), "Players…"));
    const players = page.getByRole("dialog", { name: "Players" });
    const secondName = players.getByRole("listitem").nth(1).getByRole("textbox", { name: "Name" });
    await expect.element(secondName).toBeVisible();

    const opened = playersOf(bo.getState());
    bo.savePlayers({
      shown: opened,
      players: {
        players: opened.map((player) => (player.seat === 1 ? { ...player, name: "Ann" } : player)),
      },
      imports: [],
    });
    await expect.poll(() => playersOf(bridge().getState())[0]?.name).toBe("Ann");
    await userEvent.clear(secondName);
    await userEvent.type(secondName, "Bob");
    await userEvent.click(players.getByRole("button", { name: "Save", exact: true }));

    await expect.poll(toasts).toEqual([PLAYERS_CHANGED_MESSAGE]);
    expect(playersOf(bridge().getState()).map(({ name }) => name)).toEqual(["Ann", "Player 2"]);
    expect(tables.opened[0]?.sends).toEqual([]);
  });

  it("[online.share] opening a shared table and moving on it changes none of the choices kept in the browser", async () => {
    const tables = fakeTables("Ana");
    const stored = {
      "wargaming.units": '"cm"',
      "wargaming.snap": "false",
      "wargaming.theme": '"dark"',
    };
    await openPage(apiFor(ANA, tables), TABLE_PATH, stored);
    const view = await tableShown();

    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);

    expect({ ...localStorage }).toEqual(stored);
  });
});

describe("the Game menu at a shared table", () => {
  it("[online.menu] has no New game or Load game…, Ctrl+O changes nothing, and Game page opens the game's page without asking", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);

    const menu = await openToolbarMenu(page, "Game");
    expect(menuLabels(menu)).toEqual([
      "Save game",
      "Players…",
      "Table",
      "Units",
      "Theme",
      "Game page",
      "Home",
    ]);
    await userEvent.keyboard("{Escape}");
    const state = bridge().getState();
    // The page reads Cmd on macOS, where this browser may run.
    const mac = isMac(browserPlatform());
    const event = new KeyboardEvent("keydown", {
      key: "o",
      ctrlKey: !mac,
      metaKey: mac,
      cancelable: true,
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(bridge().getState()).toBe(state);
    expect(page.getByRole("dialog").query()).toBeNull();

    await userEvent.click(menuItem(await openToolbarMenu(page, "Game"), "Game page"));

    await expectLocation("/games/duel");
    expect(tables.opened.map(({ closed }) => closed)).toEqual([true]);
  });
});

describe("the players at a shared table", () => {
  const rows = () =>
    [
      ...(page
        .getByRole("list", { name: PLAYERS_LIST_LABEL, exact: true })
        .query()
        ?.querySelectorAll("li") ?? []),
    ].map((row) => row.textContent);

  it("[online.presence#arrive] Ana reads Bo connected while either of his two tabs has the table, then away", async () => {
    const tables = fakeTables("Ana");
    tables.table.players = ["Ana", "Bo"];
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    await tableShown();
    await expect.poll(rows).toEqual(["Ana (you) connected", "Bo away"]);

    const firstTab = await sit(tables, "Bo");
    const secondTab = await sit(tables, "Bo");
    await expect.poll(rows).toEqual(["Ana (you) connected", "Bo connected"]);
    firstTab.dispose();
    await expect.poll(rows).toEqual(["Ana (you) connected", "Bo connected"]);
    secondTab.dispose();

    await expect.poll(rows).toEqual(["Ana (you) connected", "Bo away"]);
  });
});

describe("the solo game beside a shared table", () => {
  it("[online.solo-apart#autosave] the stand moved to (100, 0) at /play is still there, with Undo enabled, after a shared table was changed", async () => {
    const tables = fakeTables("Ana");
    const solo = record(startHistory(newGame()), {
      type: "stand.move",
      args: { standId: STAND_ID, to: { x: 100, y: 0 } },
    });
    const stored = { [AUTOSAVE_KEY]: encodeAutosave(solo) };
    await openPage(apiFor(ANA, tables), TABLE_PATH, stored);
    const view = await tableShown();
    expect(standAt()).toEqual({ x: 0, y: 0 });

    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    expect(localStorage.getItem(AUTOSAVE_KEY)).toBe(stored[AUTOSAVE_KEY]);
    await goTo("/play");

    await expectLocation("/play");
    await expect.poll(() => standAt()).toEqual({ x: 100, y: 0 });
    await expect
      .element(toolbar().getByRole("button", { name: "Undo", exact: true }))
      .toBeEnabled();
  });
});

describe("changes under one's hands at a shared table", () => {
  it("[online.interrupt] Bo's move of the unit Ana drags ends her drag: the release moves and selects nothing", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");

    await untilStandHovered(view, { x: 0, y: 0 });
    const pressed = pixelOf(view, { x: 0, y: 0 });
    await userEvent.pointer({ target: canvasElement(), coords: pressed, keys: "[MouseLeft>]" });
    dispatched(bo, { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 0, y: -100 } } });
    await expect.poll(() => standAt()).toEqual({ x: 0, y: -100 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, { x: 200, y: 50 }) });

    expect(standAt()).toEqual({ x: 0, y: -100 });
    expect(bridge().getSelection().ids).toEqual([]);
    expect(tables.opened.flatMap(({ sends }) => sends)).toEqual([]);
  });

  it("[online.interrupt] the Rename dialog closes when Bo deletes its unit, and nothing is applied", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");
    await userEvent.click(canvasElement(), { position: pixelOf(view, { x: 0, y: 0 }) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    await chooseToolbarItem(page, "Edit", "Edit unit", "Rename…");
    const dialog = page.getByRole("dialog", { name: "Rename unit" });
    await expect.element(dialog).toBeVisible();

    dispatched(bo, { type: "units.remove", args: { unitIds: [UNIT_ID] } });

    await expect.element(dialog).not.toBeInTheDocument();
    expect(bridge().getState().units).toEqual([]);
    expect(tables.opened.flatMap(({ sends }) => sends)).toEqual([]);
  });
});

describe("a shared table without its connection", () => {
  it("[online.disconnected#view-only] Ana can pan and measure, but drags, Delete, Undo and Redo change nothing", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    const moved = standAt();
    if (moved === undefined) {
      throw new Error("the stand is gone");
    }
    await expect.element(toolbarButton("Undo")).toBeEnabled();

    await disconnected(tables);
    await pressStand(view, moved);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.click(canvasElement(), { position: pixelOf(view, moved) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    await userEvent.keyboard("{Delete}");
    const focus = bridge().getCamera().focus;
    const centre = pixelOf(view, { x: 0, y: -300 });
    await userEvent.pointer([
      { target: canvasElement(), coords: centre, keys: "[MouseMiddle>]" },
      { target: canvasElement(), coords: { x: centre.x + 100, y: centre.y } },
      { keys: "[/MouseMiddle]" },
    ]);
    await userEvent.keyboard("{KeyM}");
    const from = pixelOf(view, { x: -300, y: -300 });
    await userEvent.pointer([
      { target: canvasElement(), coords: from, keys: "[MouseLeft>]" },
      { target: canvasElement(), coords: { x: from.x + 100, y: from.y } },
      { keys: "[/MouseLeft]" },
    ]);

    await expect.element(connectionStatus().getByText(RECONNECTING_MESSAGE)).toBeVisible();
    expect(standAt()).toEqual(moved);
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();
    expect(bridge().getCamera().focus).not.toEqual(focus);
    expect(bridge().getMeasurement()?.ruler).not.toBeNull();
    expect(tables.table.received).toHaveLength(1);
  });

  it("[online.disconnected#mid-drag] a drag the drop interrupts ends with the unit where it was, though the connection is back at the release", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();

    await pressStand(view);
    await disconnected(tables);
    tables.setReachable(true);
    await expect.poll(() => connectionStatus().element().textContent, { timeout: 10_000 }).toBe("");
    await userEvent.pointer({ target: canvasElement(), coords: pixelOf(view, { x: 200, y: 50 }) });
    await userEvent.pointer({ keys: "[/MouseLeft]" });

    expect(standAt()).toEqual({ x: 0, y: 0 });
    expect(bridge().getHistory().step).toBe(0);
    expect(tables.table.received).toEqual([]);
  });

  it("[online.hash] a page whose code gives another result reads that it is out of date, with Reload, and dragging a stand changes nothing", async () => {
    const tables = fakeTables("Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    const bo = await sit(tables, "Bo");
    tables.computeOtherResults();

    dispatched(bo, { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 0, y: -100 } } });
    await expect.element(connectionStatus().getByText(OUT_OF_DATE_MESSAGE)).toBeVisible();
    await expect
      .element(connectionStatus().getByRole("button", { name: "Reload", exact: true }))
      .toBeVisible();
    const shown = standAt();
    await dragStand(view);

    expect(standAt()).toEqual(shown);
    expect(tables.table.server.log).toHaveLength(1);
  });

  it("[online.disconnected] at 480 px a dialog saved while disconnected says only that the table can't be changed, and neither message covers the toolbar, the players or the dice panel", async () => {
    await page.viewport(480, 800);
    try {
      const tables = fakeTables("Ana");
      await openPage(apiFor(ANA, tables), TABLE_PATH);
      await tableShown();
      const bo = await sit(tables, "Bo");
      const before = bridge().getState();

      await disconnected(tables);
      await chooseToolbarItem(page, "Add", "Add unit");
      const dialog = page.getByRole("dialog", { name: "Add unit" });
      await userEvent.click(dialog.getByRole("button", { name: "Add", exact: true }));
      await expect.poll(toasts).toEqual([CANNOT_CHANGE_MESSAGE]);
      expect(bridge().getState()).toBe(before);
      expect(tables.table.received).toEqual([]);

      await userEvent.click(toolbarButton("Dice"));
      messageUncovered();
      tables.setReachable(true);
      await expect
        .poll(() => connectionStatus().element().textContent, { timeout: 10_000 })
        .toBe("");
      tables.computeOtherResults();
      dispatched(bo, { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 0, y: -100 } } });
      await expect.element(connectionStatus().getByText(OUT_OF_DATE_MESSAGE)).toBeVisible();
      messageUncovered();
    } finally {
      await page.viewport(1280, 800);
    }
  });
});

const FINISHED_AT = "2027-01-02T10:00:00.000Z";

function resultOf(outcome: GameResult["outcome"], winners: string[] = []): GameResult {
  return {
    outcome,
    players: ["Ana", "Bo"].map((username) => ({
      username,
      won: winners.includes(username),
      conceded: false,
    })),
    finishedBy: "Ana",
    finishedAt: FINISHED_AT,
  };
}

const lineOf = (result: string) =>
  `This game is finished (${result}). You can look around, but not change the table.`;

describe("a finished game's table", () => {
  it("[result.table#view-only] Ana can pan and measure, but drags, Delete, Undo and Redo change nothing, and it reads that Bo won", async () => {
    const tables = fakeTables("Ana");
    const bo = await sit(tables, "Bo");
    dispatched(bo, { type: "units.move", args: { unitIds: [UNIT_ID], by: { x: 100, y: 0 } } });
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    tables.table.changeResult(resultOf("won", ["Bo"]), "Ana");
    await openPage(apiFor(ANA, tables), TABLE_PATH);
    const view = await tableShown();
    await expect.element(connectionStatus().getByText(lineOf("Bo won"))).toBeVisible();
    expect(standAt()).toEqual({ x: 100, y: 0 });

    await pressStand(view, { x: 100, y: 0 });
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    await userEvent.click(canvasElement(), { position: pixelOf(view, { x: 100, y: 0 }) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    await userEvent.keyboard("{Delete}");
    const focus = bridge().getCamera().focus;
    const centre = pixelOf(view, { x: 0, y: -300 });
    await userEvent.pointer([
      { target: canvasElement(), coords: centre, keys: "[MouseMiddle>]" },
      { target: canvasElement(), coords: { x: centre.x + 100, y: centre.y } },
      { keys: "[/MouseMiddle]" },
    ]);
    await userEvent.keyboard("{KeyM}");
    const from = pixelOf(view, { x: -300, y: -300 });
    await userEvent.pointer([
      { target: canvasElement(), coords: from, keys: "[MouseLeft>]" },
      { target: canvasElement(), coords: { x: from.x + 100, y: from.y } },
      { keys: "[/MouseLeft]" },
    ]);

    await expect.element(connectionStatus().getByText(lineOf("Bo won"))).toBeVisible();
    expect(standAt()).toEqual({ x: 100, y: 0 });
    await expect.element(toolbarButton("Undo")).toBeDisabled();
    await expect.element(toolbarButton("Redo")).toBeDisabled();
    expect(bridge().getCamera().focus).not.toEqual(focus);
    expect(bridge().getMeasurement()?.ruler).not.toBeNull();
    expect(tables.table.received).toHaveLength(1);
    expect(toasts()).not.toContain("Ana finished the game: Bo won");
  });

  it("[result.live#finish] Bo's drag ends with nothing applied when Ana finishes the game, he hears of it, and can drag again once she reopens it", async () => {
    const tables = fakeTables("Bo");
    await openPage(apiFor(BO, tables), TABLE_PATH);
    const view = await tableShown();
    const finished = "Ana finished the game: Draw";

    await pressStand(view);
    tables.table.changeResult(resultOf("drawn"), "Ana");
    await expect.poll(toasts).toEqual([finished]);
    await userEvent.pointer({ keys: "[/MouseLeft]" });
    expect(standAt()).toEqual({ x: 0, y: 0 });
    await expect.element(connectionStatus().getByText(lineOf("Draw"))).toBeVisible();
    await userEvent.click(canvasElement(), { position: pixelOf(view, { x: 0, y: 0 }) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    expect(tables.table.received).toEqual([]);

    tables.table.changeResult(null, "Ana");
    await expect.poll(toasts).toContain("Ana reopened the game");
    await expect.poll(() => connectionStatus().element().textContent).toBe("");
    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    tables.table.changeResult(resultOf("drawn"), "Ana");
    await expect
      .poll(() => toasts().filter((shown) => shown === finished))
      .toEqual([finished, finished]);
  });
});

describe("finishing a game from its table", () => {
  const dialog = () => page.getByRole("dialog");
  const inDialog = (name: string) => dialog().getByRole("button", { name, exact: true });
  const mod = isMac(browserPlatform()) ? "Meta" : "Control";
  // Straight from the DOM: an open dialog hides the rest of the page from roles.
  const playerCount = () =>
    [...document.querySelectorAll("section")]
      .find((section) => section.querySelector("h2")?.textContent === PLAYERS_LIST_LABEL)
      ?.querySelectorAll("li").length;
  async function resultItems(): Promise<string[]> {
    const labels = menuLabels(await openToolbarMenu(page, "Game"));
    await userEvent.keyboard("{Escape}");
    return labels.filter((label) => label === "Finish game…" || label === "Concede…");
  }
  async function choose(item: string): Promise<void> {
    await userEvent.click(menuItem(await openToolbarMenu(page, "Game"), item));
    await expect.element(dialog()).toBeVisible();
  }

  it("[result.menu] from the Game menu, as players join, and keys stay in the dialogs", async () => {
    const tables = fakeTables("Ana");
    tables.table.players = ["Ana", "Bo"];
    const api = apiFor(ANA, tables);
    await openPage(api, TABLE_PATH);
    const view = await tableShown();
    await dragStand(view);
    await expect.poll(() => tables.table.server.log.length).toBe(1);
    await userEvent.click(canvasElement(), { position: pixelOf(view, { x: 150, y: 50 }) });
    await expect.poll(() => bridge().getSelection().ids).toEqual([UNIT_ID]);
    await expect.poll(playerCount).toBe(2);
    expect(await resultItems()).toEqual(["Finish game…", "Concede…"]);

    await choose("Concede…");
    await expect.element(dialog().getByText("Concede this game? Bo wins.")).toBeVisible();
    await userEvent.keyboard(`{Delete}{${mod}>}z{/${mod}}`);
    expect(standAt()).toEqual({ x: 150, y: 50 });
    await userEvent.click(inDialog("Cancel"));
    await expect.element(dialog()).not.toBeInTheDocument();
    await userEvent.keyboard(`{${mod}>}z{/${mod}}`);
    await expect.poll(() => standAt()).toEqual({ x: 0, y: 0 });

    await choose("Finish game…");
    tables.table.players = ["Ana", "Bo", "Cy"];
    api.games[0]?.players.push("Cy");
    await sit(tables, "Cy");
    await expect.poll(playerCount).toBe(3);
    await userEvent.click(dialog().getByRole("radio", { name: "Bo won" }));
    await userEvent.click(inDialog("Finish"));
    await expect.element(dialog().getByText(FINISH_PLAYERS_CHANGED)).toBeVisible();
    await userEvent.click(inDialog("Cancel"));
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(await resultItems()).toEqual(["Finish game…"]);

    await choose("Finish game…");
    await userEvent.click(dialog().getByRole("radio", { name: "Draw" }));
    await userEvent.click(inDialog("Finish"));
    await expect.element(dialog()).not.toBeInTheDocument();
    expect(api.games[0]?.result?.outcome).toBe("drawn");
    tables.table.changeResult(resultOf("drawn"), "Ana");

    await expect.element(connectionStatus().getByText(lineOf("Draw"))).toBeVisible();
    expect(await resultItems()).toEqual([]);
  });
});
