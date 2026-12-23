import { describe, expect, it } from "vitest";
import { mulberry32 } from "#/logic/terrain-scatter.ts";
import { TRIUMPH_TERRAIN, type TriumphTerrainKind } from "#/logic/triumph/terrain.ts";
import {
  allowedKinds,
  coastAllowed,
  coastBox,
  hasShape,
  largeMost,
  numberedCount,
  type PiecesChoices,
  pickPieces,
  pieceKinds,
  piecesFor,
  piecesProblem,
  startingChoices,
  streamBox,
  TOPOGRAPHIES,
  TOPOGRAPHY_NAMES,
  TOPOGRAPHY_TYPES,
  type Topography,
  withWater,
} from "#/logic/triumph/terrain-rules.ts";

const SCORES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function seeded(seed: number): () => number {
  const random = mulberry32(seed);
  return () => Math.floor(random() * 2 ** 32);
}

function withKinds(choices: PiecesChoices, ...kinds: PiecesChoices["pieces"][number]["kind"][]) {
  return {
    ...choices,
    pieces: choices.pieces.map((piece, i) => ({ ...piece, kind: kinds[i] ?? null })),
  };
}

const named = (kinds: readonly string[]) =>
  kinds.map((kind) => TRIUMPH_TERRAIN[kind as keyof typeof TRIUMPH_TERRAIN].name);

describe("Triumph! terrain score", () => {
  it("[tgen.table#counts] gives each topography's number of pieces for the scores 2 to 12", () => {
    const counts = (topography: Topography) => SCORES.map((score) => piecesFor(topography, score));
    const few = [1, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5];
    const many = [2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6];
    const middle = [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6];
    expect(counts("steppe")).toEqual(few);
    expect(counts("dry")).toEqual(few);
    expect(counts("forest")).toEqual(many);
    expect(counts("marsh")).toEqual(many);
    expect(counts("arable")).toEqual(middle);
    expect(counts("hilly")).toEqual(middle);
    expect(counts("delta")).toEqual(middle);
  });

  it("[tgen.table#counts] allows a coast at the scores 4, 7 and 10 only", () => {
    expect(SCORES.filter(coastAllowed)).toEqual([4, 7, 10]);
  });
});

describe("Triumph! topography types", () => {
  it("[tgen.types#table] lists every topography's compulsory and optional types", () => {
    const listed = TOPOGRAPHIES.map((topography) => {
      const { compulsory, optional } = TOPOGRAPHY_TYPES[topography];
      return `${TOPOGRAPHY_NAMES[topography]}: ${named([compulsory]).join("")}; ${named(optional).join(", ")}.`;
    });
    expect(listed.join(" ")).toBe(
      "Arable: Village; Stream, Steep hill, Gentle hill, Woods, Wooded hill, Coast, Rough, Ploughed field. " +
        "Forest: Woods; Stream, Marsh, Wooded hill. Hilly: Steep hill; Stream, Woods, Wooded hill. " +
        "Steppe: Gentle hill; Stream, Rough, Woods. Dry: Rough; Dunes, Steep hill, Oasis. " +
        "Marsh: Marsh; Woods, Stream, Coast. Delta: Coast; Marsh, Dunes, Village.",
    );
  });

  it("[tgen.types#table] limits Village, Oasis, Gentle hill if Arable and Woods if Steppe to one, counting the others", () => {
    const arable = withKinds(startingChoices("arable", 9), "village", "hill");
    expect(allowedKinds("arable", arable, 0)).toContain("village");
    expect(allowedKinds("arable", arable, 2)).not.toContain("village");
    expect(allowedKinds("arable", arable, 2)).not.toContain("hill");
    expect(allowedKinds("arable", arable, 1)).toContain("hill");
    const steppe = withKinds(startingChoices("steppe", 8), "hill", "hill", "wood");
    expect(allowedKinds("steppe", steppe, 1)).toContain("hill");
    expect(allowedKinds("steppe", steppe, 0)).not.toContain("wood");
    const dry = withKinds(startingChoices("dry", 8), "rough", "oasis");
    expect(allowedKinds("dry", dry, 2)).toEqual(["rough", "dunes", "steep-hill"]);
    const hilly = withKinds(startingChoices("hilly", 9), "steep-hill", "wood", "wood");
    expect(allowedKinds("hilly", hilly, 3)).toEqual(["steep-hill", "wood", "wooded-hill"]);
  });
});

describe("Triumph! pieces step", () => {
  it("starts with piece 1 as the compulsory type, Marsh for Delta, and a fixed coast for Delta", () => {
    expect(startingChoices("arable", 10)).toEqual({
      pieces: [
        { kind: "village", shape: "ordinary" },
        { kind: null, shape: "ordinary" },
        { kind: null, shape: "ordinary" },
        { kind: null, shape: "ordinary" },
        { kind: null, shape: "ordinary" },
      ],
      large: 0,
      water: null,
    });
    const delta = startingChoices("delta", 5);
    expect(delta.pieces.map((piece) => piece.kind)).toEqual(["marsh", null, null]);
    expect(coastBox("delta", 5, delta)).toEqual({ checked: true, enabled: false });
    expect(streamBox("delta", 5, delta).enabled).toBe(false);
  });

  it("numbers one piece fewer with a stream, and none fewer with a coast", () => {
    const start = startingChoices("marsh", 7);
    const stream = withWater("marsh", 7, start, "stream");
    expect(stream.pieces).toHaveLength(4);
    expect(coastBox("marsh", 7, stream)).toEqual({ checked: false, enabled: false });
    expect(streamBox("marsh", 7, stream)).toEqual({ checked: true, enabled: true });
    const coast = withWater("marsh", 7, withWater("marsh", 7, stream, null), "coast");
    expect(coast.pieces).toHaveLength(5);
    expect(streamBox("marsh", 7, coast)).toEqual({ checked: false, enabled: false });
    expect(coastBox("marsh", 7, coast)).toEqual({ checked: true, enabled: true });
    expect(numberedCount("marsh", 7, "coast")).toBe(5);
  });

  it("offers a coast only where the topography has one and the score allows it", () => {
    const off = { checked: false, enabled: false };
    expect(coastBox("arable", 4, startingChoices("arable", 4)).enabled).toBe(true);
    expect(coastBox("arable", 5, startingChoices("arable", 5))).toEqual(off);
    expect(coastBox("forest", 7, startingChoices("forest", 7))).toEqual(off);
  });

  it("disables the stream with one piece or a topography without one", () => {
    expect(streamBox("arable", 2, startingChoices("arable", 2)).enabled).toBe(false);
    expect(streamBox("dry", 12, startingChoices("dry", 12)).enabled).toBe(false);
    expect(streamBox("arable", 3, startingChoices("arable", 3)).enabled).toBe(true);
  });

  it("allows up to half of all the pieces to be Large, and a Shape for pieces 1 and 5", () => {
    expect(largeMost("arable", 10)).toBe(2);
    expect(largeMost("steppe", 2)).toBe(0);
    expect([0, 1, 2, 3, 4, 5].filter(hasShape)).toEqual([0, 4]);
  });

  it("offers the topography's types but Stream and Coast to each piece", () => {
    expect(pieceKinds("arable")).toEqual([
      "village",
      "steep-hill",
      "hill",
      "wood",
      "wooded-hill",
      "rough",
      "field",
    ]);
    expect(pieceKinds("delta")).toEqual(["marsh", "dunes", "village"]);
  });

  it("is complete once every piece has a type, the limits hold and the compulsory type is there", () => {
    const forest = startingChoices("forest", 4);
    expect(piecesProblem("forest", withKinds(forest, "marsh", "marsh"))).toBe(
      "Every piece needs a type.",
    );
    expect(piecesProblem("forest", withKinds(forest, "marsh", "marsh", "wooded-hill"))).toBe(
      "At least one piece must be Woods.",
    );
    expect(piecesProblem("forest", withKinds(forest, "marsh", "marsh", "wood"))).toBeNull();
    const arable = startingChoices("arable", 4);
    expect(piecesProblem("arable", withKinds(arable, "village", "village"))).toBe(
      "At most one piece may be Village.",
    );
    expect(piecesProblem("delta", withKinds(startingChoices("delta", 2), "dunes"))).toBeNull();
  });
});

const LIMITED: Record<Topography, readonly string[]> = {
  arable: ["village", "oasis", "hill"],
  forest: ["village", "oasis"],
  hilly: ["village", "oasis"],
  steppe: ["village", "oasis", "wood"],
  dry: ["village", "oasis"],
  marsh: ["village", "oasis"],
  delta: ["village", "oasis"],
};

function waterBreaks(topography: Topography, score: number, choices: PiecesChoices): string[] {
  const { optional } = TOPOGRAPHY_TYPES[topography];
  const total = piecesFor(topography, score);
  const legal: Record<string, boolean> = {
    "a stream only where the topography has one and there are two pieces or more":
      choices.water !== "stream" || (optional.includes("river") && total > 1),
    "a coast only where the topography has one and the score allows it":
      choices.water !== "coast" ||
      topography === "delta" ||
      (optional.includes("coast") && coastAllowed(score)),
    "a coast always for Delta": topography !== "delta" || choices.water === "coast",
    "a stream counts as a piece":
      choices.pieces.length === total - (choices.water === "stream" ? 1 : 0),
  };
  return Object.keys(legal).filter((rule) => !legal[rule]);
}

function pieceBreaks(topography: Topography, score: number, choices: PiecesChoices): string[] {
  const { compulsory, optional } = TOPOGRAPHY_TYPES[topography];
  const kinds = choices.pieces.map((piece) => piece.kind);
  const typed: readonly TriumphTerrainKind[] = optional.filter(
    (kind) => kind !== "river" && kind !== "coast",
  );
  const legal: Record<string, boolean> = {
    "the topography's types": kinds.every(
      (kind) => kind !== null && (kind === compulsory || typed.includes(kind)),
    ),
    "the compulsory type": compulsory === "coast" || kinds.includes(compulsory),
    "the limits": LIMITED[topography].every(
      (limited) => kinds.filter((kind) => kind === limited).length <= 1,
    ),
    "Large pieces":
      choices.large >= 0 && choices.large <= Math.floor(piecesFor(topography, score) / 2),
    "Shapes for pieces 1 and 5 only": choices.pieces.every(
      (piece, i) => piece.shape === "ordinary" || i === 0 || i === 4,
    ),
  };
  return Object.keys(legal).filter((rule) => !legal[rule]);
}

const WATER_KINDS = { stream: "river", coast: "coast" } as const;

function typesOf(choices: PiecesChoices): string[] {
  const kinds = choices.pieces.map((piece) => piece.kind as string);
  return choices.water ? [...kinds, WATER_KINDS[choices.water]] : kinds;
}

describe("Pick for me", () => {
  it.each(TOPOGRAPHIES)(
    "[tgen.pick#legal] 200 picks for each score of %s are legal and complete, and every type comes up",
    (topography) => {
      const random = seeded(TOPOGRAPHIES.indexOf(topography) + 1);
      const seen = new Set<string>();
      for (const score of SCORES) {
        for (let i = 0; i < 200; i++) {
          const choices = pickPieces(topography, score, random);
          expect(waterBreaks(topography, score, choices)).toEqual([]);
          expect(pieceBreaks(topography, score, choices)).toEqual([]);
          expect(piecesProblem(topography, choices)).toBeNull();
          for (const kind of typesOf(choices)) {
            seen.add(kind);
          }
        }
      }
      const { compulsory, optional } = TOPOGRAPHY_TYPES[topography];
      expect([...seen].sort()).toEqual([compulsory, ...optional].sort());
    },
  );

  it("[tgen.pick#legal] brings up every count of Large pieces, each Shape and each water", () => {
    const random = seeded(99);
    const picks = Array.from({ length: 400 }, () => pickPieces("arable", 10, random));
    expect(new Set(picks.map((pick) => pick.large))).toEqual(new Set([0, 1, 2]));
    expect(new Set(picks.map((pick) => pick.water))).toEqual(new Set([null, "stream", "coast"]));
    const shapes = (i: number) => new Set(picks.map((pick) => pick.pieces[i]?.shape));
    expect(shapes(0)).toEqual(new Set(["ordinary", "edge"]));
    expect(shapes(4)).toEqual(new Set(["ordinary", "edge", undefined]));
  });

  it("[tgen.pick#legal] with one piece, picks no stream and no Large piece, and the compulsory type or any of Delta's", () => {
    const random = seeded(7);
    for (let i = 0; i < 50; i++) {
      const steppe = pickPieces("steppe", 2, random);
      expect(steppe).toMatchObject({ water: null, large: 0, pieces: [{ kind: "hill" }] });
    }
    const delta = new Set(
      Array.from({ length: 50 }, () => {
        const pick = pickPieces("delta", 2, random);
        expect(pick).toMatchObject({ water: "coast", large: 0 });
        return pick.pieces[0]?.kind;
      }),
    );
    expect(delta).toEqual(new Set(["marsh", "dunes", "village"]));
  });
});
