import type { GameState } from "@wargaming/core/model/game-state.ts";
import { withPlayers } from "@wargaming/core/model/players.ts";
import { createNewGame } from "@wargaming/core/new-game.ts";
import { describe, expect, it } from "vitest";
import { playerChoice, seatColour } from "#/logic/player-field.ts";
import { createLastPlayerStore } from "#/renderer/last-player-store.ts";

const THREE: GameState = withPlayers(createNewGame(), [
  { seat: 3, name: "Cy", colour: "green" },
  { seat: 1, name: "Ann", colour: "red" },
  { seat: 2, name: "Bo", colour: "blue" },
]);

describe("the Player field of Add unit", () => {
  it("[player.add-field#remember] offers the players in order, at the first with no choice yet", () => {
    const { players, seat } = playerChoice(createNewGame(), null);
    expect(players.map(({ name }) => name)).toEqual(["Player 1", "Player 2"]);
    expect(seat).toBe(1);
    expect(playerChoice(THREE, null)).toMatchObject({ seat: 3 });
  });

  it("[player.add-field#remember] starts at the last seat added for while the game has it", () => {
    expect(playerChoice(createNewGame(), 2).seat).toBe(2);
    expect(playerChoice(createNewGame(), 5).seat).toBe(1);
    expect(playerChoice(THREE, 5).seat).toBe(3);
  });

  it("[player.add-field#remember] the store keeps the last seat until cleared", () => {
    const store = createLastPlayerStore();
    expect(store.getSeat()).toBeNull();
    store.setSeat(2);
    expect(store.getSeat()).toBe(2);
    store.clear();
    expect(store.getSeat()).toBeNull();
  });

  it("[troop.preview#player] the colour behind the art is the seat's player's", () => {
    const { players } = playerChoice(createNewGame(), null);
    expect([seatColour(players, 1), seatColour(players, 2)]).toEqual(["#d64545", "#3d6fd6"]);
    expect(seatColour(THREE.players ?? [], 3)).toBe("#2f8f4e");
  });
});
