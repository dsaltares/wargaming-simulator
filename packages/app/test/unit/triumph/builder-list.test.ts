import { ArmyListSchema, halfPointsOf } from "@wargaming/core/triumph/army.ts";
import { ARMY_LISTS } from "@wargaming/core/triumph/army-lists.ts";
import { TroopSchema } from "@wargaming/core/triumph/troop.ts";
import { describe, expect, it } from "vitest";
import { BUILDER_TROOP_CODES } from "#/logic/triumph/builder-codes.ts";
import { type BuilderList, readBuilderList } from "#/logic/triumph/builder-list.ts";
import FANTASY from "#test/fixtures/triumph-army-builder/fantasy-list.en.json.txt?raw";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

function read(text: string): BuilderList {
  const result = readBuilderList(text);
  if (!result.ok) {
    throw new Error(`Expected a list, got ${result.error}`);
  }
  return result.list;
}

function errorOf(text: string): unknown {
  const result = readBuilderList(text);
  return result.ok ? "ok" : result.error;
}

function sampleWith(pattern: RegExp | string, replacement: string): string {
  const text = SAMPLE.replace(pattern, replacement);
  expect(text).not.toBe(SAMPLE);
  return text;
}

const withListName = (name: string) =>
  sampleWith('"listName": "Kish at dawn"', `"listName": "${name}"`);
const withCardsBefore = (cards: string) =>
  sampleWith('"battleCards": [', `"battleCards": [${cards}`);

describe("reading a list from Triumph! Army Builder", () => {
  it('[army.read#sample] reads the faction 1b, the name "Kish at dawn" and the cards DD, FC, SF and SS', () => {
    const list = read(SAMPLE);

    expect([list.faction, list.name, list.cards]).toEqual([
      "1b",
      "Kish at dawn",
      ["DD", "FC", "SF", "SS"],
    ]);
  });

  it("[army.read#sample] ignores an extra field at any level", () => {
    const text = SAMPLE.replaceAll("{\n", '{"extra": 1,\n');

    expect(text.match(/"extra"/g)?.length).toBeGreaterThan(20);
    expect(read(text)).toEqual(read(SAMPLE));
  });

  it("accepts every faction ID as a key", () => {
    const factions = ARMY_LISTS.map(
      ({ id }) => read(SAMPLE.replace('"key": "1b"', `"key": "${id}"`)).faction,
    );

    expect(factions).toEqual(ARMY_LISTS.map(({ id }) => id));
  });

  it("trims the list name and cuts it to 80 characters", () => {
    const long = `${"a".repeat(79)} b`;

    expect(read(withListName("  Kish  ")).name).toBe("Kish");
    expect(read(withListName(long)).name).toBe("a".repeat(79));
    expect(read(withListName("b".repeat(90))).name).toBe("b".repeat(80));
  });

  it("names the army after armyName when the list name is empty", () => {
    expect(read(withListName("")).name).toBe("Fixture Builder Army");
    expect(read(withListName("   ")).name).toBe("Fixture Builder Army");
  });

  it("can't read a list with neither a list name nor an army name", () => {
    const text = sampleWith('"armyName": "Fixture Builder Army"', '"armyName": " "');

    expect(errorOf(text.replace('"listName": "Kish at dawn"', '"listName": ""'))).toBe(
      "unreadable",
    );
  });

  it("leaves out unknown battle cards, and takes a card in both battleCards and camp once", () => {
    const unknown = '{"code": "ZZ", "stands": 0, "attachedTo": []},';
    const list = read(
      withCardsBefore(unknown).replace(
        '"camp": [\n      "FC"\n    ]',
        '"camp": ["FC", "PT", "YY"]',
      ),
    );

    expect(list.cards).toEqual(["DD", "FC", "PT", "SF", "SS"]);
  });

  it("reads a list and troops that core's schemas accept", () => {
    const list = read(SAMPLE);

    expect(ArmyListSchema.safeParse({ name: list.name, cards: list.cards }).success).toBe(true);
    expect(list.troops.every((troop) => TroopSchema.safeParse(troop).success)).toBe(true);
  });
});

describe("the stands of a list", () => {
  it("[army.read-stands#sample] reads 12 stands in the order of the list", () => {
    const chariots = {
      type: "chariots",
      halfPoints: 10,
      battleLine: "all",
      note: "Chariots with 2 crew",
    };
    const knights = { type: "knights", halfPoints: 7, battleLine: "half", note: "Noble knights" };
    const raiders = { type: "raiders", note: "Seasonal raiders" };
    const horde = { type: "horde", battleLine: "all" };

    expect(read(SAMPLE).troops).toEqual([
      { ...chariots, general: true },
      chariots,
      chariots,
      { type: "light-foot", note: "Hill and marsh dwellers" },
      { type: "rabble", note: "Hill and marsh dwellers" },
      raiders,
      raiders,
      knights,
      knights,
      knights,
      horde,
      horde,
    ]);
  });

  it("[army.read-stands#ally] gives ally: true to the stands of an allied contingent only", () => {
    const troops = read(sampleWith('"kind": "optional"', '"kind": "allied"')).troops;

    expect(troops.filter((troop) => troop.ally === true)).toEqual([
      { type: "horde", ally: true, battleLine: "all" },
      { type: "horde", ally: true, battleLine: "all" },
    ]);
    expect(troops.slice(10).map(({ type }) => type)).toEqual(["horde", "horde"]);
  });

  it("[army.read-stands#codes] reads every troop type code of the builder", () => {
    const types = BUILDER_TROOP_CODES.map(({ code }) => [
      code,
      read(SAMPLE.replaceAll('"troopType": "CHT"', `"troopType": "${code}"`)).troops[0]?.type,
    ]);

    expect(types).toEqual([
      ["ARC", "archers"],
      ["ART", "artillery"],
      ["BAD", "bad-horse"],
      ["BLV", "bow-levy"],
      ["BTX", "battle-taxi"],
      ["CAT", "cataphracts"],
      ["CHT", "chariots"],
      ["ECV", "elite-cavalry"],
      ["EFT", "elite-foot"],
      ["ELE", "elephants"],
      ["HBW", "horse-bow"],
      ["HFT", "heavy-foot"],
      ["HRD", "horde"],
      ["JCV", "javelin-cavalry"],
      ["KNT", "knights"],
      ["LFT", "light-foot"],
      ["LSP", "light-spear"],
      ["PAV", "pavisiers"],
      ["PIK", "pike"],
      ["RBL", "rabble"],
      ["RDR", "raiders"],
      ["SKM", "skirmishers"],
      ["SPR", "spear"],
      ["WBD", "warband"],
      ["WRR", "warriors"],
      ["WWG", "war-wagons"],
    ]);
  });

  it("makes no stand the general when no line has one", () => {
    const troops = read(sampleWith('"general": true', '"general": false')).troops;

    expect(troops.some(({ general }) => general === true)).toBe(false);
  });

  it("makes the first stand of the first general line the general, even after other lines", () => {
    const text = sampleWith(/("troopType": "CHT",[\s\S]*?"general": )true/, "$1false").replace(
      /("troopType": "RDR",[\s\S]*?"general": )false/,
      "$1true",
    );

    const troops = read(text).troops;

    expect(troops.flatMap(({ general }, index) => (general === true ? [index] : []))).toEqual([5]);
  });

  it("cuts a note to 120 characters and trims it", () => {
    const description = `${"n".repeat(119)} more`;
    const troops = read(
      sampleWith(/"description": "Seasonal raiders"/, `"description": "  ${description}"`),
    ).troops;

    expect(troops[5]?.note).toBe("n".repeat(119));
  });
});

describe("cards that change what a stand is worth", () => {
  it("[army.read-points#sample] makes the Chariots worth 5 points, the Knights 3.5 and the 12 stands 42.5", () => {
    const troops = read(SAMPLE).troops;
    const points = (type: string) =>
      troops.filter((troop) => troop.type === type).map((t) => halfPointsOf(t) / 2);

    expect(points("chariots")).toEqual([5, 5, 5]);
    expect(points("knights")).toEqual([3.5, 3.5, 3.5]);
    expect(troops.reduce((sum, troop) => sum + halfPointsOf(troop), 0) / 2).toBe(42.5);
  });

  it("[army.read-points#unmatched] leaves the Chariots without halfPoints and reports SS as not matched", () => {
    const list = read(sampleWith(/("code": "SS",[\s\S]*?"stands": )3/, "$12"));

    expect(
      list.troops.filter(({ type }) => type === "chariots").map((troop) => troop.halfPoints),
    ).toEqual([undefined, undefined, undefined]);
    expect(
      list.troops
        .filter(({ type }) => type === "chariots")
        .every((troop) => !("halfPoints" in troop)),
    ).toBe(true);
    expect(list.unmatched).toEqual(["SS"]);
  });

  it("reports nothing as not matched in the sample list", () => {
    expect(read(SAMPLE).unmatched).toEqual([]);
  });

  it("makes AC and CC worth 3, PL 4, and adds 1 for SS on top", () => {
    const card = (code: string) =>
      `{"code": "${code}", "stands": 2, "attachedTo": ["Seasonal raiders"]},`;
    const worth = (cards: string) =>
      read(withCardsBefore(cards))
        .troops.filter(({ type }) => type === "raiders")
        .map((troop) => halfPointsOf(troop) / 2);

    expect(worth(card("AC"))).toEqual([3, 3]);
    expect(worth(card("CC"))).toEqual([3, 3]);
    expect(worth(card("PL"))).toEqual([4, 4]);
    expect(read(withCardsBefore(card("PL"))).troops[5]).not.toHaveProperty("halfPoints");
    expect(worth(card("PL") + card("SS"))).toEqual([5, 5]);
  });

  it("counts a card's stands over every option it is attached to", () => {
    const both =
      '{"code": "SS", "stands": 4, "attachedTo": ["Seasonal raiders", "Hill and marsh dwellers"]},';

    const list = read(withCardsBefore(both));

    expect(list.troops.slice(3, 7).map((troop) => halfPointsOf(troop) / 2)).toEqual([4, 3, 5, 5]);
    expect(list.unmatched).toEqual([]);
  });

  it("reports a card once however often it fails to match", () => {
    const wrong = '{"code": "AC", "stands": 9, "attachedTo": ["Seasonal raiders"]},';

    expect(read(withCardsBefore(wrong + wrong)).unmatched).toEqual(["AC"]);
  });
});

describe("lists that can't be read", () => {
  it("tells apart each error, in the order of the messages", () => {
    expect(errorOf("Kish")).toBe("not-builder");
    expect(errorOf('{"format":"other"}')).toBe("not-builder");
    expect(errorOf(sampleWith('"version": 1', '"version": 2'))).toBe("newer");
    expect(errorOf(FANTASY)).toBe("fantasy");
    expect(readBuilderList(sampleWith('"key": "1b"', '"key": "999z"'))).toEqual({
      ok: false,
      error: "unknown-faction",
      armyName: "Fixture Builder Army",
    });
    expect(errorOf(SAMPLE.replaceAll('"troopType": "CHT"', '"troopType": "XXX"'))).toBe(
      "unreadable",
    );
    expect(errorOf(sampleWith(/("troopType": "LFT",[\s\S]*?"stands": )1/, "$10"))).toBe(
      "unreadable",
    );
    expect(
      errorOf(sampleWith(/"contingents": \[[\s\S]*\],(\s*"battleCards")/, '"contingents": [],$1')),
    ).toBe("no-troops");
  });

  it("can't read text that isn't JSON or lacks fields, and never throws", () => {
    const texts = ["", "null", "[]", '"list"', "42", '{"format":"triumph-army-builder"}'];
    const lacking = [
      '{"format":"triumph-army-builder","version":1}',
      '{"format":"triumph-army-builder","version":1,"game":"triumph"}',
      '{"format":"triumph-army-builder","version":1,"game":"triumph","list":{}}',
      '{"format":"triumph-army-builder","version":1,"game":"triumph","list":{"key":"1b","armyName":"A"}}',
    ];

    expect(texts.map(errorOf)).toEqual([
      "not-builder",
      "not-builder",
      "not-builder",
      "not-builder",
      "not-builder",
      "unreadable",
    ]);
    expect(lacking.map(errorOf)).toEqual(["unreadable", "unreadable", "unreadable", "unreadable"]);
  });

  it("can't read a version or game it doesn't know", () => {
    expect(errorOf(sampleWith('"version": 1', '"version": "1"'))).toBe("unreadable");
    expect(errorOf(sampleWith('"version": 1', '"version": 0'))).toBe("unreadable");
    expect(errorOf(sampleWith('"version": 1', '"version": 1.5'))).toBe("unreadable");
    expect(errorOf(sampleWith('"game": "triumph"', '"game": "chess"'))).toBe("unreadable");
  });

  it("can't read a line of more than 100 or part of a stand", () => {
    expect(errorOf(sampleWith(/("troopType": "LFT",[\s\S]*?"stands": )1/, "$1101"))).toBe(
      "unreadable",
    );
    expect(errorOf(sampleWith(/("troopType": "LFT",[\s\S]*?"stands": )1/, "$11.5"))).toBe(
      "unreadable",
    );
    expect(
      read(sampleWith(/("troopType": "LFT",[\s\S]*?"stands": )1/, "$1100")).troops,
    ).toHaveLength(111);
  });

  it("reports an unknown faction before fields it can't read", () => {
    const text =
      '{"format":"triumph-army-builder","version":1,"game":"triumph","list":{"key":"0","armyName":"Nobody"}}';

    expect(readBuilderList(text)).toEqual({
      ok: false,
      error: "unknown-faction",
      armyName: "Nobody",
    });
  });
});
