import { describe, expect, it } from "vitest";
import { decodeJson, encodeJson } from "#/codec.ts";
import { TerrainPieceSchema, type TerrainSize } from "#/model/terrain.ts";
import {
  CATEGORIES,
  categoryOf,
  hasFlatSide,
  OUTLINES,
  TERRAIN_KINDS,
  type TerrainKindDefinition,
  THEMES,
} from "#/model/terrain-kinds.ts";

const HILL_JSON =
  '{"id":"H1llXq8_Pw3rTz-k7Ld5A","kind":"hill","position":{"x":-300,"y":150},"facing":450,"size":{"type":"area","outline":"oval","width":305,"depth":203,"height":38}}';
const RIVER_JSON =
  '{"id":"R1verXq8_Pw3rTz-k7Ld5","kind":"river","position":{"x":0,"y":0},"facing":0,"size":{"type":"path","width":102,"points":[{"x":-600,"y":-100},{"x":0,"y":50},{"x":600,"y":-20}]}}';
const PIECE_START = '{"id":"AAAAAAAAAAAAAAAAAAAAA","position":{"x":0,"y":0},"facing":0,';

/** A piece's JSON with the given kind and size text. */
function piece(kind: string, size: string): string {
  return `${PIECE_START}"kind":"${kind}","size":${size}}`;
}

/** `text` with `from` replaced by `to`; fails the test if `from` is not in it. */
function replaced(text: string, from: string, to: string): string {
  if (!text.includes(from)) {
    throw new Error(`${from} is not in ${text}`);
  }
  return text.replace(from, to);
}

/** The size a piece of the kind gets by default; a path gets two points. */
function defaultSize({ type, size }: TerrainKindDefinition): TerrainSize {
  switch (type) {
    case "area":
      return { type, ...size };
    case "path":
      return {
        type,
        ...size,
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      };
    case "model":
      return { type };
  }
}

function decodeError(text: string) {
  const result = decodeJson(TerrainPieceSchema, text);
  return result.ok ? undefined : result.error;
}

function invalidShapeAt(path: string) {
  return { code: "invalid-shape", path, message: expect.stringMatching(/./) };
}

function roundTrip(text: string): string {
  const decoded = decodeJson(TerrainPieceSchema, text);
  if (!decoded.ok) {
    throw new Error(decoded.error.message);
  }
  return encodeJson(TerrainPieceSchema, decoded.value);
}

describe("terrain pieces", () => {
  it("[terrain.piece#json] decodes a hill and encodes it back to the same text", () => {
    expect(roundTrip(HILL_JSON)).toBe(HILL_JSON);
  });

  it("[terrain.piece#wrong-type] rejects an area size on a house at size.type", () => {
    const text = piece("house", '{"type":"area","outline":"oval","width":100,"depth":100}');
    expect(decodeError(text)).toEqual(invalidShapeAt("size.type"));
  });

  it("[terrain.piece#unknown-kind] rejects the kind volcano at kind", () => {
    const text = replaced(HILL_JSON, '"kind":"hill"', '"kind":"volcano"');
    expect(decodeError(text)).toEqual(invalidShapeAt("kind"));
  });

  it("rejects a facing of 3600 and a fractional position", () => {
    expect(decodeError(replaced(HILL_JSON, '"facing":450', '"facing":3600'))?.path).toBe("facing");
    expect(decodeError(replaced(HILL_JSON, '"x":-300', '"x":-300.5'))?.path).toBe("position.x");
  });

  it("rejects a model size with a width at size.width", () => {
    expect(decodeError(piece("house", '{"type":"model","width":100}'))?.path).toBe("size.width");
  });
});

describe("terrain sizes", () => {
  it("[terrain.size#path] decodes a river and encodes it back to the same text", () => {
    expect(roundTrip(RIVER_JSON)).toBe(RIVER_JSON);
  });

  it("decodes a house with a model size", () => {
    const text = piece("house", '{"type":"model"}');
    expect(decodeJson(TerrainPieceSchema, text).ok).toBe(true);
  });

  it("[terrain.size#hill-height] rejects a hill without a height and a wood with one at size.height", () => {
    const hill = piece("hill", '{"type":"area","outline":"oval","width":305,"depth":203}');
    const wood = piece(
      "wood",
      '{"type":"area","outline":"oval","width":254,"depth":203,"height":40}',
    );
    expect(decodeError(hill)).toEqual(invalidShapeAt("size.height"));
    expect(decodeError(wood)).toEqual(invalidShapeAt("size.height"));
  });

  it.each([
    ["an area width of 19", replaced(HILL_JSON, '"width":305', '"width":19'), "size.width"],
    ["an area depth of 3601", replaced(HILL_JSON, '"depth":203', '"depth":3601'), "size.depth"],
    ["a hill height of 153", replaced(HILL_JSON, '"height":38', '"height":153'), "size.height"],
    ["a path width of 9", replaced(RIVER_JSON, '"width":102', '"width":9'), "size.width"],
    [
      "a path with 1 point",
      replaced(RIVER_JSON, '{"x":-600,"y":-100},{"x":0,"y":50},', ""),
      "size.points",
    ],
    [
      "a path whose 2nd and 3rd points are equal",
      replaced(RIVER_JSON, '{"x":600,"y":-20}', '{"x":0,"y":50}'),
      "size.points.2",
    ],
  ])("[terrain.size#ranges] rejects %s", (_, text, path) => {
    expect(decodeError(text)).toEqual(invalidShapeAt(path));
  });

  it.each([
    ["an area width of 20", replaced(HILL_JSON, '"width":305', '"width":20')],
    ["an area depth of 3600", replaced(HILL_JSON, '"depth":203', '"depth":3600')],
    ["a hill height of 152", replaced(HILL_JSON, '"height":38', '"height":152')],
    ["a path width of 305", replaced(RIVER_JSON, '"width":102', '"width":305')],
    ["a path whose 1st and 3rd points are equal", replaced(RIVER_JSON, '"y":-20', '"y":-100')],
  ])("accepts %s", (_, text) => {
    expect(decodeJson(TerrainPieceSchema, text).ok).toBe(true);
  });

  it("[terrain.size#hill-height] asks a height of steep and wooded hills, which are hills", () => {
    const steep = piece("steep-hill", '{"type":"area","outline":"oval","width":254,"depth":203}');
    const wooded = piece(
      "wooded-hill",
      '{"type":"area","outline":"oval","width":254,"depth":203,"height":38}',
    );
    expect(decodeError(steep)).toEqual(invalidShapeAt("size.height"));
    expect(decodeJson(TerrainPieceSchema, wooded).ok).toBe(true);
  });

  it("rejects a path with 101 points at size.points", () => {
    const points = Array.from({ length: 101 }, (_, x) => `{"x":${x},"y":0}`).join(",");
    const text = piece("road", `{"type":"path","width":51,"points":[${points}]}`);
    expect(decodeError(text)?.path).toBe("size.points");
  });
});

describe("outlines with a flat side", () => {
  it("[terrain.flat-side#kinds] rejects a marsh that is a shore and a coast that is an oval at size.outline", () => {
    const marsh = piece("marsh", '{"type":"area","outline":"shore","width":254,"depth":203}');
    const coast = piece("coast", '{"type":"area","outline":"oval","width":640,"depth":60}');
    expect(decodeError(marsh)).toEqual(invalidShapeAt("size.outline"));
    expect(decodeError(coast)).toEqual(invalidShapeAt("size.outline"));
  });

  it("[terrain.flat-side] accepts a coast that is a shore and a marsh that is a half oval", () => {
    const coast = piece("coast", '{"type":"area","outline":"shore","width":640,"depth":60}');
    const marsh = piece("marsh", '{"type":"area","outline":"half-oval","width":240,"depth":100}');
    expect(decodeJson(TerrainPieceSchema, coast).ok).toBe(true);
    expect(decodeJson(TerrainPieceSchema, marsh).ok).toBe(true);
  });

  it("[terrain.flat-side] says which outlines have a flat side", () => {
    expect(OUTLINES.filter(hasFlatSide)).toEqual(["half-oval", "shore"]);
  });
});

describe("terrain kinds", () => {
  it("[terrain.categories#lookup] gives the categories of some kinds", () => {
    const kinds = ["hill", "rocks", "river", "bridge-short", "chapel", "barricade"] as const;
    expect(kinds.map(categoryOf)).toEqual([
      "hill",
      "impassable",
      "water",
      "road",
      "building",
      "obstacle",
    ]);
  });

  it("lists the nine categories and gives every kind one of them", () => {
    expect(CATEGORIES).toEqual([
      "hill",
      "wood",
      "field",
      "rough",
      "impassable",
      "water",
      "obstacle",
      "building",
      "road",
    ]);
    for (const { category } of Object.values(TERRAIN_KINDS)) {
      expect(CATEGORIES).toContain(category);
    }
  });

  it("[terrain.catalog] holds 42 kinds, grouped by theme in theme order", () => {
    const themes = Object.values(TERRAIN_KINDS).map(({ theme }) => theme);
    expect(themes).toHaveLength(42);
    expect(themes.map((theme) => THEMES.indexOf(theme))).toEqual(
      themes.map((theme) => THEMES.indexOf(theme)).toSorted((a, b) => a - b),
    );
  });

  it("gives each kind a default size its own type of size accepts", () => {
    for (const [kind, definition] of Object.entries(TERRAIN_KINDS)) {
      const result = TerrainPieceSchema.safeParse({
        id: "AAAAAAAAAAAAAAAAAAAAA",
        kind,
        position: { x: 0, y: 0 },
        facing: 0,
        size: defaultSize(definition),
      });
      expect(result.success, kind).toBe(true);
    }
  });
});
