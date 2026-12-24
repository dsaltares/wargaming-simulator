import type { Base } from "@wargaming/core/model/base.ts";
import type { GameState } from "@wargaming/core/model/game-state.ts";
import type { LooseToken } from "@wargaming/core/model/loose-tokens.ts";
import { DEFAULT_PLAYERS } from "@wargaming/core/model/players.ts";
import type { UnitToken } from "@wargaming/core/model/tokens.ts";
import { newGame, standAt, tableWithUnits, unitOf } from "@wargaming/core/test/fixtures.ts";
import { describe, expect, it } from "vitest";
import { hoverLabel } from "#/logic/unit-label.ts";

const ROUND_25: Base = { shape: "round", diameter: 25 };
const SKIRMISH_IDS = ["K1XXXXXXXXXXXXXXXXXXX", "K2XXXXXXXXXXXXXXXXXXX", "K3XXXXXXXXXXXXXXXXXXX"];

function withTokens(state: GameState, tokens: UnitToken[]): GameState {
  return { ...state, units: state.units.map((unit) => ({ ...unit, tokens })) };
}

function withWoundsOn(state: GameState, index: number, wounds: number): GameState {
  const stands = state.stands.map((stand, i) => (i === index ? { ...stand, wounds } : stand));
  return { ...state, stands };
}

/** "Skinks" of `state.coherency#chain`: round 25 mm stands at x 0, 40 and 120. */
function skinks(): GameState {
  const stands = [0, 40, 120].map((x, index) => standAt(SKIRMISH_IDS[index] ?? "", ROUND_25, x));
  const formation = { type: "skirmish", chain: 25, spread: 229 } as const;
  const unit = unitOf("SkirmishersXXXXXXXXXX", SKIRMISH_IDS, formation, "Skinks");
  return tableWithUnits({ unit, stands });
}

function textOver(state: GameState, standId: string | undefined): string | undefined {
  return hoverLabel(state, standId ?? null)?.text;
}

describe("the unit label's text", () => {
  it("[unit.label#hover] reads the unit's name alone without tokens or wounds", () => {
    const game = newGame();

    expect(textOver(game, game.stands[0]?.id)).toBe("Unit 1 — Player 1");
    expect(hoverLabel(game, null)).toBeNull();
  });

  it("[token.label#full] lists the tokens in catalogue order, then the stand's wounds", () => {
    const tokens: UnitToken[] = [
      { kind: "activated", count: 1 },
      { kind: "pinned", count: 2 },
    ];
    const game = withWoundsOn(withTokens(newGame(), tokens), 0, 1);

    expect(textOver(game, game.stands[0]?.id)).toBe(
      "Unit 1 — Player 1 · Activated · Pinned 2 · Wounds 1",
    );
  });

  it("[token.kinds#catalogue] reads Triumph!'s kinds by name, after the others", () => {
    const tokens: UnitToken[] = [
      { kind: "pinned", count: 1 },
      { kind: "supported", count: 1 },
      { kind: "screened", count: 1 },
      { kind: "garrisoned", count: 1 },
      { kind: "moved", count: 2 },
    ];
    const game = withTokens(newGame(), tokens);

    expect(textOver(game, game.stands[0]?.id)).toBe(
      "Unit 1 — Player 1 · Pinned · Supported · Screened · Garrisoned · Moved 2",
    );
  });

  it("[token.label#full] shows only the hovered stand's wounds", () => {
    const game = withWoundsOn(skinks(), 1, 3);

    expect(textOver(game, SKIRMISH_IDS[0])).toBe("Skinks — Player 1 — out of coherency");
    expect(textOver(game, SKIRMISH_IDS[1])).toBe("Skinks — Player 1 — out of coherency · Wounds 3");
  });

  it("[token.label#incoherent] puts the tokens after the coherency warning", () => {
    const game = withTokens(skinks(), [{ kind: "fleeing", count: 1 }]);

    expect(textOver(game, SKIRMISH_IDS[0])).toBe("Skinks — Player 1 — out of coherency · Fleeing");
  });

  it("[token.label#covered] appends each covering area token in list order", () => {
    const looseTokens: LooseToken[] = [
      { id: "B1astXXXXXXXXXXXXXXXX", kind: "blast", position: { x: 30, y: 0 }, number: 2 },
      { id: "ObjectiveXXXXXXXXXXXX", kind: "objective", position: { x: 0, y: -30 } },
      { id: "SmokeXXXXXXXXXXXXXXXX", kind: "smoke", position: { x: 0, y: 30 } },
    ];
    const game = { ...withTokens(newGame(), [{ kind: "pinned", count: 2 }]), looseTokens };

    expect(textOver(game, game.stands[0]?.id)).toBe(
      "Unit 1 — Player 1 · Pinned 2 · Under Blast 2 · Under Smoke",
    );
  });

  it("[token.label#covered] leaves out area tokens clear of the hovered stand", () => {
    const looseTokens: LooseToken[] = [
      { id: "B1astXXXXXXXXXXXXXXXX", kind: "blast", position: { x: 200, y: 0 } },
    ];

    expect(textOver({ ...newGame(), looseTokens }, newGame().stands[0]?.id)).toBe(
      "Unit 1 — Player 1",
    );
  });

  it("[unit.label#incoherent] reads the warning for an out-of-coherency unit", () => {
    expect(textOver(skinks(), SKIRMISH_IDS[0])).toBe("Skinks — Player 1 — out of coherency");
  });

  it("[unit.label#player] names the player in the unit's seat", () => {
    const game = newGame();
    const players = DEFAULT_PLAYERS.map((player) =>
      player.seat === 2 ? { ...player, name: "Ann" } : player,
    );
    const handedOver = {
      ...game,
      players,
      units: game.units.map((unit) => ({ ...unit, player: 2 as const })),
    };

    expect(textOver(handedOver, game.stands[0]?.id)).toBe("Unit 1 — Ann");
  });
});
