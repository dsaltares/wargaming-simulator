import {
  DeploymentLineSchema,
  ZoneSchema,
  type ZoneSide,
} from "@wargaming/core/model/deployment.ts";
import type { Size } from "@wargaming/core/model/geometry.ts";
import { describe, expect, it } from "vitest";
import { SIDE_COLOURS } from "#/logic/side-colours.ts";
import {
  CLOSE_ENCOUNTER_ARC,
  type Layout,
  MAP_GROUPS,
  type MapDef,
  mirror,
  SIZE_PRESETS,
  withIds,
} from "#/logic/table-setup.ts";

const SIX_BY_FOUR: Size = { width: 1829, depth: 1219 };

function presetSize(id: string | undefined): Size {
  const preset = SIZE_PRESETS.find((candidate) => candidate.id === id);
  if (preset === undefined) {
    throw new Error(`No preset ${id}`);
  }
  return { width: preset.width, depth: preset.depth };
}

function findMap(groupName: string, mapName: string): { map: MapDef; size: Size } {
  const group = MAP_GROUPS.find((candidate) => candidate.name === groupName);
  const map = group?.maps.find((candidate) => candidate.name === mapName);
  if (group === undefined || map === undefined) {
    throw new Error(`No map ${mapName}`);
  }
  return { map, size: group.size === undefined ? SIX_BY_FOUR : presetSize(group.size) };
}

function layOut(groupName: string, mapName: string): Layout {
  const { map, size } = findMap(groupName, mapName);
  return map.layout(size);
}

type Pair = [number, number];

function zone(name: string, side: ZoneSide, points: Pair[]) {
  return { name, side, outline: points.map(([x, y]) => ({ x, y })) };
}

function box(name: string, side: ZoneSide, x0: number, x1: number, y0: number, y1: number) {
  return zone(name, side, [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ]);
}

function xLine(x: number, north: number) {
  return { from: { x, y: -north }, to: { x, y: north } };
}

function yLine(y: number, east: number) {
  return { from: { x: -east, y }, to: { x: east, y } };
}

function zonesOnly(...zones: ReturnType<typeof zone>[]): Layout {
  return { zones, lines: [] };
}

function counter() {
  let next = 0;
  return () => `id${String(next++).padStart(19, "0")}`;
}

describe("table size presets", () => {
  it("[setup.sizes#list] lists the seven presets with their names and sizes in order", () => {
    expect(SIZE_PRESETS.map(({ name, width, depth }) => [name, width, depth])).toEqual([
      ["6 × 4 ft", 1829, 1219],
      ["4 × 4 ft", 1219, 1219],
      ["3 × 3 ft", 914, 914],
      ["3 × 2 ft", 914, 610],
      ["2 × 2 ft", 610, 610],
      ["Battle March (44 × 30 in)", 1118, 762],
      ["Triumph! (960 × 640 mm)", 960, 640],
    ]);
  });
});

describe("the deployment catalogue", () => {
  it("[deploy.catalog#groups] holds the four groups, their maps and table sizes in order", () => {
    expect(
      MAP_GROUPS.map((group) => [
        group.name,
        group.size === undefined ? undefined : presetSize(group.size),
        group.maps.map((map) => map.name),
      ]),
    ).toEqual([
      [
        "The Old World",
        { width: 1829, depth: 1219 },
        [
          "Open Battle",
          "Flank Attack",
          "Meeting Engagement",
          "Mountain Pass",
          "Break Point",
          "Command and Control",
        ],
      ],
      [
        "Battle March",
        { width: 1118, depth: 762 },
        [
          "Pitched Battle",
          "Close Encounter",
          "Opposed Flanks",
          "Meeting Engagement",
          "Mountain Pass",
          "Outflank",
        ],
      ],
      ["Triumph!", { width: 960, depth: 640 }, ["Terrain boxes", "Deployment zones"]],
      ["Grids", undefined, ["Halves", "Thirds", "Quarters", "3 × 2", "3 × 3"]],
    ]);
  });

  it("[deploy.catalog#groups] lets exactly the five slanted or cornered maps be mirrored", () => {
    const mirrorable = MAP_GROUPS.flatMap((group) =>
      group.maps.filter((map) => map.mirrorable).map((map) => `${group.name}: ${map.name}`),
    );
    expect(mirrorable).toEqual([
      "The Old World: Meeting Engagement",
      "Battle March: Close Encounter",
      "Battle March: Opposed Flanks",
      "Battle March: Meeting Engagement",
      "Battle March: Outflank",
    ]);
  });

  it("[deploy.catalog#groups] gives every map a unique ID", () => {
    const ids = MAP_GROUPS.flatMap((group) => group.maps.map((map) => map.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("[deploy.catalog#groups] lays out every map, mirrored too, as valid zones and lines", () => {
    const newId = counter();
    const deployments = MAP_GROUPS.flatMap((group) =>
      group.maps.flatMap((map) => {
        const layout = findMap(group.name, map.name);
        const laidOut = layout.map.layout(layout.size);
        const layouts = map.mirrorable ? [laidOut, mirror(laidOut)] : [laidOut];
        return layouts.map((each) => withIds(each, newId));
      }),
    );
    expect(deployments).toHaveLength(24);
    for (const { zones, lines } of deployments) {
      expect(zones.length + lines.length).toBeGreaterThan(0);
      expect(zones.map((each) => ZoneSchema.parse(each))).toEqual(zones);
      expect(lines.map((each) => DeploymentLineSchema.parse(each))).toEqual(lines);
    }
  });
});

describe("zone layouts", () => {
  it("[deploy.zones-geometry#open-battle] lays out Open Battle and Command and Control", () => {
    const expected = zonesOnly(
      box("Deployment Zone A", "a", -914.5, 914.5, 304.8, 609.5),
      box("Deployment Zone B", "b", -914.5, 914.5, -609.5, -304.8),
    );
    expect(layOut("The Old World", "Open Battle")).toEqual(expected);
    expect(layOut("The Old World", "Command and Control")).toEqual(expected);
  });

  it("[deploy.zones-geometry#flank-attack] lays out Flank Attack's six rectangles", () => {
    expect(layOut("The Old World", "Flank Attack")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -457.3, 457.3, 304.8, 609.5),
        box("Right Flank", "a", -914.5, -457.3, 304.8, 609.5),
        box("Left Flank", "a", 457.3, 914.5, 304.8, 609.5),
        box("Deployment Zone B", "b", -457.3, 457.3, -609.5, -304.8),
        box("Left Flank", "b", -914.5, -457.3, -609.5, -304.8),
        box("Right Flank", "b", 457.3, 914.5, -609.5, -304.8),
      ),
    );
  });

  it("[deploy.zones-geometry#old-world-meeting] lays out two triangles off the diagonal", () => {
    expect(layOut("The Old World", "Meeting Engagement")).toEqual(
      zonesOnly(
        zone("Deployment Zone A", "a", [
          [-914.5, -426.4],
          [639.7, 609.5],
          [-914.5, 609.5],
        ]),
        zone("Deployment Zone B", "b", [
          [-639.7, -609.5],
          [914.5, -609.5],
          [914.5, 426.4],
        ]),
      ),
    );
  });

  it("[deploy.zones-geometry#mountain-break] lays out Mountain Pass and Break Point", () => {
    expect(layOut("The Old World", "Mountain Pass")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -914.5, -304.8, -609.5, 609.5),
        box("Deployment Zone B", "b", 304.8, 914.5, -609.5, 609.5),
      ),
    );
    expect(layOut("The Old World", "Break Point")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -685.9, 685.9, 228.6, 609.5),
        box("Deployment Zone B", "b", -685.9, 685.9, -609.5, -228.6),
      ),
    );
  });

  it("[deploy.zones-geometry#battle-march-strips] lays out Battle March's rectangles", () => {
    expect(layOut("Battle March", "Pitched Battle")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -559, 559, 190.5, 381),
        box("Deployment Zone B", "b", -559, 559, -381, -190.5),
      ),
    );
    expect(layOut("Battle March", "Meeting Engagement")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -559, 279.6, 190.5, 381),
        box("Deployment Zone B", "b", -279.6, 559, -381, -190.5),
      ),
    );
    expect(layOut("Battle March", "Mountain Pass")).toEqual(
      zonesOnly(
        box("Deployment Zone A", "a", -559, -279.4, -381, 381),
        box("Deployment Zone B", "b", 279.4, 559, -381, 381),
      ),
    );
  });

  it("[deploy.zones-geometry#slants] lays out Opposed Flanks and Outflank", () => {
    expect(layOut("Battle March", "Opposed Flanks")).toEqual(
      zonesOnly(
        zone("Deployment Zone A", "a", [
          [-559, 76.2],
          [559, 381],
          [-559, 381],
        ]),
        zone("Deployment Zone B", "b", [
          [-559, -381],
          [559, -381],
          [559, -76.2],
        ]),
      ),
    );
    expect(layOut("Battle March", "Outflank")).toEqual(
      zonesOnly(
        zone("Deployment Zone A", "a", [
          [-559, -381],
          [0, 381],
          [-559, 381],
        ]),
        zone("Deployment Zone B", "b", [
          [0, -381],
          [559, -381],
          [559, 381],
        ]),
      ),
    );
  });

  it("[deploy.zones-geometry#close-encounter] lays out zone A around the arc", () => {
    const [zoneA, zoneB] = layOut("Battle March", "Close Encounter").zones;
    expect(zoneA?.name).toBe("Deployment Zone A");
    expect(zoneA?.side).toBe("a");
    const outline = zoneA?.outline ?? [];
    expect(outline).toHaveLength(22);
    expect(outline.slice(0, 2)).toEqual([
      { x: -559, y: 381 },
      { x: -559, y: 0 },
    ]);
    expect(outline.at(-1)).toEqual({ x: 0, y: 381 });
    expect(outline).toEqual(
      expect.arrayContaining([
        { x: -190.5, y: 0 },
        { x: -134.7, y: 134.7 },
        { x: -16.6, y: 189.8 },
        { x: 0, y: 190.5 },
      ]),
    );
    expect(outline.slice(2, 21)).toEqual(CLOSE_ENCOUNTER_ARC);
    expect(zoneB).toEqual({
      name: "Deployment Zone B",
      side: "b",
      outline: outline.map(({ x, y }) => ({ x: -x || 0, y: -y || 0 })),
    });
  });

  it("[deploy.zones-geometry#close-encounter] matches the arc table to cos and sin", () => {
    const computed = Array.from({ length: 19 }, (_, index) => {
      const theta = ((180 - 5 * index) * Math.PI) / 180;
      return {
        x: Math.round(190.5 * Math.cos(theta) * 10) / 10 || 0,
        y: Math.round(190.5 * Math.sin(theta) * 10) / 10 || 0,
      };
    });
    expect(CLOSE_ENCOUNTER_ARC).toEqual(computed);
  });

  it("[deploy.zones-geometry#close-encounter] never writes -0 in zone B", () => {
    const [, zoneB] = layOut("Battle March", "Close Encounter").zones;
    const coordinates = (zoneB?.outline ?? []).flatMap(({ x, y }) => [x, y]);
    expect(coordinates.some((value) => Object.is(value, -0))).toBe(false);
  });
});

describe("line layouts", () => {
  it("[deploy.lines-geometry#triumph] lays out Terrain boxes as three lines", () => {
    expect(layOut("Triumph!", "Terrain boxes")).toEqual({
      zones: [],
      lines: [xLine(-160, 320), xLine(160, 320), yLine(0, 480)],
    });
  });

  it("[deploy.triumph-zones#layout] lays out Deployment zones as two strips and three lines", () => {
    expect(layOut("Triumph!", "Deployment zones")).toEqual({
      zones: [
        zone("Deployment Zone A", "a", [
          [-480, 160],
          [480, 160],
          [480, 320],
          [-480, 320],
        ]),
        zone("Deployment Zone B", "b", [
          [-480, -320],
          [480, -320],
          [480, -160],
          [-480, -160],
        ]),
      ],
      lines: [xLine(-160, 320), xLine(160, 320), yLine(0, 480)],
    });
  });

  it("[deploy.lines-geometry#grids] lays out each grid on a 6 × 4 ft table", () => {
    const grids = MAP_GROUPS.find((group) => group.name === "Grids");
    const lines = (grids?.maps ?? []).map((map) => map.layout(SIX_BY_FOUR));
    const x = (value: number) => xLine(value, 609.5);
    const y = (value: number) => yLine(value, 914.5);
    expect(lines).toEqual([
      { zones: [], lines: [y(0)] },
      { zones: [], lines: [x(-304.8), x(304.8)] },
      { zones: [], lines: [x(0), y(0)] },
      { zones: [], lines: [x(-304.8), x(304.8), y(0)] },
      { zones: [], lines: [x(-304.8), x(304.8), y(-203.2), y(203.2)] },
    ]);
    expect(lines[1]?.lines[0]).toEqual({
      from: { x: -304.8, y: -609.5 },
      to: { x: -304.8, y: 609.5 },
    });
  });
});

describe("mirroring", () => {
  it("[deploy.mirror#outflank] turns Outflank's points to (-x, y), keeping order and sides", () => {
    const mirrored = mirror(layOut("Battle March", "Outflank"));
    expect(mirrored).toEqual(
      zonesOnly(
        zone("Deployment Zone A", "a", [
          [559, -381],
          [0, 381],
          [559, 381],
        ]),
        zone("Deployment Zone B", "b", [
          [0, -381],
          [-559, -381],
          [-559, 381],
        ]),
      ),
    );
    const coordinates = mirrored.zones.flatMap((each) => each.outline.flatMap((p) => [p.x, p.y]));
    expect(coordinates.some((value) => Object.is(value, -0))).toBe(false);
  });

  it("[deploy.mirror#outflank] mirrors lines too", () => {
    expect(mirror({ zones: [], lines: [xLine(-160, 320)] })).toEqual({
      zones: [],
      lines: [xLine(160, 320)],
    });
  });
});

describe("side colours", () => {
  it("[deploy.render] colours sides a, b and neutral", () => {
    expect(SIDE_COLOURS).toEqual({ a: "#d64545", b: "#3d6fd6", neutral: "#9e9e9e" });
  });
});
