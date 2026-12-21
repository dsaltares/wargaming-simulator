import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import {
  type Deployment,
  DeploymentLineSchema,
  withDeployment,
  ZONE_SIDES,
  ZoneSchema,
} from "#/model/deployment.ts";
import { GameStateSchema, idsInUse } from "#/model/game-state.ts";
import { NEW_GAME_STAND_ID, NEW_GAME_UNIT_ID, newGame } from "./fixtures.ts";

const DEFAULT_GAME_JSON =
  '{"table":{"width":1829,"depth":1219,"mat":"grass"},"terrain":[],"stands":[{"id":"V1StGXR8_Z5jdHi6B-myT","base":{"shape":"rect","width":25,"depth":25},"position":{"x":0,"y":0},"facing":0}],"units":[{"id":"U1nitXq8_Pw3rTz-k7Ld5","name":"Unit 1","formation":{"type":"skirmish","chain":25,"spread":229},"standIds":["V1StGXR8_Z5jdHi6B-myT"]}],"rolls":[]}';
const ZONE_ID = "Z1oneXq8_Pw3rTz-k7Ld5";
const ZONE_JSON = `{"id":"${ZONE_ID}","name":"Deployment Zone A","side":"a","outline":[{"x":-914.5,"y":304.8},{"x":914.5,"y":304.8},{"x":914.5,"y":609.5},{"x":-914.5,"y":609.5}]}`;
const LINE_ID = "L1ineXq8_Pw3rTz-k7Ld5";
const LINE_JSON = `{"id":"${LINE_ID}","from":{"x":-160,"y":-320},"to":{"x":-160,"y":320}}`;
const GAME_LINE_JSON = `{"id":"${LINE_ID}","from":{"x":0,"y":-609.5},"to":{"x":0,"y":609.5}}`;

/** The default-game JSON with `deployment` set to the given text, after `rolls`. */
function gameWithDeployment(deployment: string): string {
  return DEFAULT_GAME_JSON.replace(/\}$/, `,"deployment":${deployment}}`);
}

function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) {
    throw new Error(`${from} is not in ${text}`);
  }
  return text.replace(from, to);
}

function invalidAt(path: string) {
  return { ok: false, error: { code: "invalid-shape", path, message: expect.stringMatching(/./) } };
}

describe("deployment zone codec", () => {
  it("[deploy.zone#json] decodes a zone and encodes it back to the same text", () => {
    const decoded = decodeJson(ZoneSchema, ZONE_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value).toEqual({
      id: ZONE_ID,
      name: "Deployment Zone A",
      side: "a",
      outline: [
        { x: -914.5, y: 304.8 },
        { x: 914.5, y: 304.8 },
        { x: 914.5, y: 609.5 },
        { x: -914.5, y: 609.5 },
      ],
    });
    expect(encodeJson(ZoneSchema, decoded.value)).toBe(ZONE_JSON);
  });

  it.each([
    ["side c", '"side":"a"', '"side":"c"', "side"],
    ["an all-spaces name", '"name":"Deployment Zone A"', '"name":"   "', "name"],
    ["an outline of two points", ',{"x":914.5,"y":609.5},{"x":-914.5,"y":609.5}]', "]", "outline"],
    ["a point off the 0.1 mm grid", '"x":-914.5,"y":304.8', '"x":-914.55,"y":304.8', "outline.0.x"],
    [
      "a second point equal to the first",
      '{"x":914.5,"y":304.8}',
      '{"x":-914.5,"y":304.8}',
      "outline.1",
    ],
  ])("[deploy.zone#invalid] rejects %s at its path", (_, from, to, path) => {
    expect(decodeJson(ZoneSchema, replaced(ZONE_JSON, from, to))).toEqual(invalidAt(path));
  });

  it("rejects a last point equal to the first, at the first", () => {
    const text = replaced(ZONE_JSON, '{"x":-914.5,"y":609.5}', '{"x":-914.5,"y":304.8}');
    expect(decodeJson(ZoneSchema, text)).toEqual(invalidAt("outline.0"));
  });

  it("rejects a name over 40 characters and keeps surrounding spaces of a valid one", () => {
    const long = replaced(ZONE_JSON, '"name":"Deployment Zone A"', `"name":"${"x".repeat(41)}"`);
    expect(decodeJson(ZoneSchema, long)).toEqual(invalidAt("name"));
    const spaced = replaced(ZONE_JSON, '"name":"Deployment Zone A"', '"name":" Zone A "');
    const decoded = decodeJson(ZoneSchema, spaced);
    expect(decoded.ok ? decoded.value.name : undefined).toBe(" Zone A ");
  });

  it("has the sides a, b and neutral", () => {
    expect(ZONE_SIDES).toEqual(["a", "b", "neutral"]);
  });
});

describe("deployment line codec", () => {
  it("[deploy.line#json] decodes a line and encodes it back to the same text", () => {
    const decoded = decodeJson(DeploymentLineSchema, LINE_JSON);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value).toEqual({
      id: LINE_ID,
      from: { x: -160, y: -320 },
      to: { x: -160, y: 320 },
    });
    expect(encodeJson(DeploymentLineSchema, decoded.value)).toBe(LINE_JSON);
  });

  it("[deploy.line#invalid] rejects a line of no length at to", () => {
    const text = replaced(LINE_JSON, '"to":{"x":-160,"y":320}', '"to":{"x":-160,"y":-320}');
    expect(decodeJson(DeploymentLineSchema, text)).toEqual(invalidAt("to"));
  });
});

describe("game state deployment", () => {
  it("[deploy.state#json] decodes a game with a deployment and encodes it back exactly", () => {
    const text = gameWithDeployment(`{"zones":[],"lines":[${GAME_LINE_JSON}]}`);
    const decoded = decodeJson(GameStateSchema, text);
    if (!decoded.ok) {
      throw new Error(decoded.error.message);
    }
    expect(decoded.value.deployment?.lines.map(({ id }) => id)).toEqual([LINE_ID]);
    expect(encodeJson(GameStateSchema, decoded.value)).toBe(text);
  });

  it.each([
    ["an empty deployment", '{"zones":[],"lines":[]}', "deployment"],
    [
      "a line with the stand's ID",
      `{"zones":[],"lines":[${replaced(GAME_LINE_JSON, LINE_ID, NEW_GAME_STAND_ID)}]}`,
      "deployment.lines.0.id",
    ],
  ])("[deploy.state#invalid] rejects %s", (_, deployment, path) => {
    expect(decodeJson(GameStateSchema, gameWithDeployment(deployment))).toEqual(invalidAt(path));
  });

  it("[deploy.state#none] encodes a new game exactly as state.model#example, without deployment", () => {
    const encoded = encodeJson(GameStateSchema, newGame());
    expect(encoded).toBe(DEFAULT_GAME_JSON);
    expect(encoded).not.toContain("deployment");
  });

  it("rejects a line sharing its ID with a zone at the line", () => {
    const zone = replaced(ZONE_JSON, ZONE_ID, LINE_ID);
    const text = gameWithDeployment(`{"zones":[${zone}],"lines":[${GAME_LINE_JSON}]}`);
    expect(decodeJson(GameStateSchema, text)).toEqual(invalidAt("deployment.lines.0.id"));
  });

  it("rejects a zone sharing its ID with the stand at the zone", () => {
    const zone = replaced(ZONE_JSON, ZONE_ID, NEW_GAME_STAND_ID);
    const text = gameWithDeployment(`{"zones":[${zone}],"lines":[]}`);
    expect(decodeJson(GameStateSchema, text)).toEqual(invalidAt("deployment.zones.0.id"));
  });

  it("rejects more than 100 lines", () => {
    const lines = Array.from({ length: 101 }, () => GAME_LINE_JSON).join(",");
    const text = gameWithDeployment(`{"zones":[],"lines":[${lines}]}`);
    expect(decodeJson(GameStateSchema, text)).toEqual(invalidAt("deployment.lines"));
  });

  it("sets the field and removes it when left out, so the state equals a new game", () => {
    const deployment: Deployment = {
      zones: [],
      lines: [{ id: LINE_ID, from: { x: 0, y: -609.5 }, to: { x: 0, y: 609.5 } }],
    };
    const withOne = withDeployment(newGame(), deployment);
    expect(withOne.deployment).toEqual(deployment);

    const removed = withDeployment(withOne);
    expect(removed).not.toHaveProperty("deployment");
    expect(removed).toEqual(newGame());
  });

  it("lists zone and line IDs as in use", () => {
    const zone = {
      id: ZONE_ID,
      name: "Zone",
      side: "neutral" as const,
      outline: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 0, y: 10 },
      ],
    };
    const line = { id: LINE_ID, from: { x: 0, y: 0 }, to: { x: 0, y: 10 } };
    const ids = idsInUse(withDeployment(newGame(), { zones: [zone], lines: [line] }));
    expect([...ids].sort()).toEqual([NEW_GAME_STAND_ID, NEW_GAME_UNIT_ID, ZONE_ID, LINE_ID].sort());
  });
});
