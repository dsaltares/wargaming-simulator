import type { Command } from "@wargaming/core/commands/command.ts";
import type { Face } from "@wargaming/core/model/dice.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { EntityId } from "@wargaming/core/model/ids.ts";
import { playersOf } from "@wargaming/core/model/players.ts";
import type { ChangeId } from "@wargaming/core/shared/change.ts";
import type { RollRequest } from "@wargaming/core/shared/change-request.ts";
import { hashRolls } from "@wargaming/core/shared/state-hash.ts";
import {
  changeId,
  commandChange,
  moveChange,
  moveCommand,
  STAND_A,
  STAND_B,
  threeStands,
} from "@wargaming/core/test/shared-fixtures.ts";
import { describe, expect, it } from "vitest";
import {
  changesToSend,
  isRolling,
  ROLLS_CHANGED_MESSAGE,
  receiveAnswer,
  receiveStep,
  rerollRequest,
  savedPlayers,
  shownState,
  TAKEN_BACK_MESSAGE,
  undoChange,
} from "#/logic/shared-game.ts";
import { answerOf } from "#/logic/table-connection.ts";
import {
  fixedSource,
  openTable,
  type SimulatedServer,
  serverReceives,
  simulatedServer,
  type Table,
  tableHears,
  tableLoads,
  tableMakes,
  tableSends,
} from "#test/fixtures/shared-server.ts";

function diceRoll(faces: Face[], seed = 1): Command {
  return {
    type: "dice.roll",
    args: { dice: faces.map((face) => ({ kind: "d6", face })), target: 4, seed },
  };
}

/** A server whose game has these rolls, drawing 0s (faces of 1) from then on. */
function serverWithRolls(...rolls: Face[][]): SimulatedServer {
  const server = simulatedServer(threeStands(), fixedSource(0));
  rolls.forEach((faces, index) => {
    serverReceives(server, commandChange(changeId("r", index + 1), diceRoll(faces)), "Bo");
  });
  return server;
}

function rollOf(id: ChangeId, count = 2): RollRequest {
  return { id, type: "roll", dice: Array(count).fill("d6"), target: 4 };
}

function facesShown(table: Table): number[][] {
  return shownState(table.game).rolls.map(({ dice }) => dice.map(({ face }) => face));
}

function positionOf(state: GameState, standId: EntityId) {
  return state.stands.find(({ id }) => id === standId)?.position;
}

function answerTo(server: SimulatedServer, table: Table, id: ChangeId) {
  const request = changesToSend(table.game).find((change) => change.id === id);
  if (request === undefined) {
    throw new Error(`expected ${id} to be sent`);
  }
  return serverReceives(server, request, table.username);
}

describe("a reroll of the rolls one saw", () => {
  it("[online.reroll#both] makes one reroll of two dice, and gives Bo the message once", () => {
    const server = serverWithRolls([1, 1, 6]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(ana, rerollRequest(ana.game, changeId("ana", 1), "failed"));
    tableMakes(bo, rerollRequest(bo.game, changeId("bo", 1), "failed"));
    tableSends(ana, server);
    tableSends(bo, server);
    tableHears(ana, server);
    tableHears(bo, server);

    expect(server.log).toHaveLength(2);
    expect(server.log[1]?.change).toMatchObject({
      type: "command",
      command: { type: "dice.reroll", args: { which: "failed", faces: [1, 1] } },
    });
    for (const table of [ana, bo]) {
      expect(facesShown(table)).toEqual([
        [1, 1, 6],
        [1, 1, 6],
      ]);
      expect(isRolling(table.game)).toBe(false);
    }
    expect(bo.messages).toEqual([ROLLS_CHANGED_MESSAGE]);
    expect(ana.messages).toEqual([]);
    expect(bo.rolled).toEqual([]);
  });

  it("[online.reroll#undone] rerolls nothing after the roll was undone, with the message", () => {
    const server = serverWithRolls([1, 6], [1, 5]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(bo, undoChange(bo.game, changeId("bo", 1)));
    tableMakes(ana, rerollRequest(ana.game, changeId("ana", 1), "failed"));
    tableSends(bo, server);
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    for (const table of [ana, bo]) {
      expect(facesShown(table)).toEqual([[1, 6]]);
    }
    expect(ana.messages).toContain(ROLLS_CHANGED_MESSAGE);
    expect(isRolling(ana.game)).toBe(false);
  });

  it("[online.reroll#move] keeps a move made first and the reroll, with no message", () => {
    const server = serverWithRolls([1, 6]);
    const ana = openTable(server, "Ana");
    const bo = openTable(server, "Bo");

    tableMakes(bo, moveChange(changeId("bo", 1), STAND_B, 300));
    tableMakes(ana, rerollRequest(ana.game, changeId("ana", 1), "failed"));
    tableSends(bo, server);
    tableSends(ana, server);
    tableHears(ana, server);
    tableHears(bo, server);

    for (const table of [ana, bo]) {
      expect(positionOf(shownState(table.game), STAND_B)).toEqual({ x: 300, y: 0 });
      expect(facesShown(table)).toEqual([
        [1, 6],
        [1, 6],
      ]);
      expect(table.messages).toEqual([]);
    }
  });

  it("carries the hash of the rolls shown when it is asked for", () => {
    const server = serverWithRolls([1, 6]);
    const ana = openTable(server, "Ana");

    const request = rerollRequest(ana.game, changeId("ana", 1), "successes");

    expect(request).toEqual({
      id: changeId("ana", 1),
      type: "reroll",
      which: "successes",
      replaces: hashRolls(shownState(ana.game).rolls),
    });
  });
});

describe("one's own roll on its way", () => {
  it("is sent as it was asked for, and shows nothing until it arrives", () => {
    const server = serverWithRolls([2, 5]);
    const ana = openTable(server, "Ana");
    const roll = rollOf(changeId("ana", 1));

    tableMakes(ana, roll);

    expect(changesToSend(ana.game)).toEqual([roll]);
    expect(isRolling(ana.game)).toBe(true);
    expect(facesShown(ana)).toEqual([[2, 5]]);
    expect(undoChange(ana.game, changeId("ana", 2))).toMatchObject({ target: changeId("r", 1) });
  });

  it("gives its faces once when the step comes before the answer", () => {
    const server = serverWithRolls();
    const ana = openTable(server, "Ana");
    tableMakes(ana, rollOf(changeId("ana", 1)));
    const answer = answerTo(server, ana, changeId("ana", 1));

    tableHears(ana, server);
    const answered = receiveAnswer(ana.game, changeId("ana", 1), answer);

    expect(ana.rolled).toEqual([{ id: changeId("ana", 1), command: diceRoll([1, 1], 0) }]);
    expect(answered.rolled).toBeUndefined();
    expect(isRolling(ana.game)).toBe(false);
    expect(facesShown(ana)).toEqual([[1, 1]]);
  });

  it("gives its faces once when the answer comes before the step, and shows the roll", () => {
    const server = serverWithRolls();
    const ana = openTable(server, "Ana");
    tableMakes(ana, rollOf(changeId("ana", 1)));

    tableSends(ana, server);

    expect(ana.rolled).toEqual([{ id: changeId("ana", 1), command: diceRoll([1, 1], 0) }]);
    expect(isRolling(ana.game)).toBe(false);
    expect(facesShown(ana)).toEqual([[1, 1]]);
    expect(undoChange(ana.game, changeId("ana", 2))).toMatchObject({ target: changeId("ana", 1) });

    const [step] = server.log;
    if (step === undefined) {
      throw new Error("expected a step");
    }
    const heard = receiveStep(ana.game, step);

    expect(heard.rolled).toBeUndefined();
    expect(heard.game.pending).toEqual([]);
    expect(heard.messages).toEqual([]);
  });

  it("gives its faces once when the whole game already has it", () => {
    const server = serverWithRolls();
    const ana = openTable(server, "Ana");
    tableMakes(ana, rollOf(changeId("ana", 1)));
    const answer = answerTo(server, ana, changeId("ana", 1));

    tableLoads(ana, server);
    const resent = receiveAnswer(ana.game, changeId("ana", 1), answer);

    expect(ana.rolled).toEqual([{ id: changeId("ana", 1), command: diceRoll([1, 1], 0) }]);
    expect(ana.game.pending).toEqual([]);
    expect(isRolling(ana.game)).toBe(false);
    expect(resent.rolled).toBeUndefined();
    expect(facesShown(ana)).toEqual([[1, 1]]);
  });

  it("keeps a change made meanwhile on top of the rolls there are, and after the roll is numbered", () => {
    const server = serverWithRolls([2, 5]);
    const ana = openTable(server, "Ana");
    tableMakes(ana, rollOf(changeId("ana", 1)));
    tableMakes(ana, moveChange(changeId("ana", 2), STAND_A, 300));

    expect(positionOf(shownState(ana.game), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(facesShown(ana)).toEqual([[2, 5]]);

    tableSends(ana, server);
    expect(positionOf(shownState(ana.game), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(facesShown(ana)).toEqual([
      [2, 5],
      [1, 1],
    ]);

    tableHears(ana, server);
    expect(server.log.map(({ seq, change }) => [seq, change.id])).toEqual([
      [1, changeId("r", 1)],
      [2, changeId("ana", 1)],
      [3, changeId("ana", 2)],
    ]);
    expect(positionOf(shownState(ana.game), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(facesShown(ana)).toEqual([
      [2, 5],
      [1, 1],
    ]);
    expect(ana.game.pending).toEqual([]);
    expect(ana.rolled).toHaveLength(1);
  });

  it("keeps showing a change made meanwhile when another's roll is numbered first", () => {
    const server = serverWithRolls();
    const ana = openTable(server, "Ana");
    tableMakes(ana, rollOf(changeId("ana", 1)));
    tableMakes(ana, moveChange(changeId("ana", 2), STAND_A, 300));
    serverReceives(server, rollOf(changeId("bo", 1), 3), "Bo");

    tableHears(ana, server);

    expect(facesShown(ana)).toEqual([[1, 1, 1]]);
    expect(positionOf(shownState(ana.game), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(isRolling(ana.game)).toBe(true);
    expect(ana.rolled).toEqual([]);
  });

  it("gives no faces when refused, and the table can roll again", () => {
    const server = serverWithRolls([6, 6]);
    const ana = openTable(server, "Ana");
    tableMakes(ana, rerollRequest(ana.game, changeId("ana", 1), "failed"));

    tableSends(ana, server);

    expect(ana.rolled).toEqual([]);
    expect(ana.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(ana.game.pending).toEqual([]);
    expect(isRolling(ana.game)).toBe(false);

    tableMakes(ana, rollOf(changeId("ana", 2)));
    tableSends(ana, server);
    expect(ana.rolled.map(({ id }) => id)).toEqual([changeId("ana", 2)]);
  });

  it("waits for the players.set and the imports made before it", () => {
    const server = serverWithRolls();
    const ana = openTable(server, "Ana");
    const shown = playersOf(shownState(ana.game));
    let next = 0;
    const saved = savedPlayers(
      ana.game,
      {
        shown,
        players: { players: shown.map((player) => ({ ...player, name: `${player.name}!` })) },
        imports: [moveCommand(STAND_A, 100), moveCommand(STAND_B, 300)],
      },
      () => changeId("ana", ++next),
    );
    ana.game = saved.game;
    tableMakes(ana, rollOf(changeId("ana", 9)));

    expect(changesToSend(ana.game).map(({ id }) => id)).toEqual([changeId("ana", 1)]);

    const set = answerTo(server, ana, changeId("ana", 1));
    ana.game = receiveAnswer(ana.game, changeId("ana", 1), set).game;

    expect(changesToSend(ana.game).map(({ id }) => id)).toEqual([
      changeId("ana", 2),
      changeId("ana", 3),
      changeId("ana", 9),
    ]);
  });
});

describe("a page from before the server drew the dice", () => {
  it("[online.draw#chosen-faces] takes back its own faces with the message of online.own when the server refuses them, and keeps the server's rolls", () => {
    const server = serverWithRolls([1]);
    const old = openTable(server, "Ana");
    const chosen = changeId("ana", 1);
    tableMakes(old, commandChange(chosen, diceRoll([6])));
    tableMakes(old, moveChange(changeId("ana", 2), STAND_A, 300));
    expect(facesShown(old)).toEqual([[1], [6]]);

    const refused = receiveAnswer(
      old.game,
      chosen,
      answerOf({ type: "refused", refusal: "invalid" }),
    );
    old.game = refused.game;
    tableSends(old, server);
    tableHears(old, server);

    expect(refused.messages).toEqual([TAKEN_BACK_MESSAGE]);
    expect(facesShown(old)).toEqual([[1]]);
    expect(positionOf(shownState(old.game), STAND_A)).toEqual({ x: 300, y: 0 });
    expect(old.game.pending).toEqual([]);
    expect(server.log).toHaveLength(2);
  });
});
