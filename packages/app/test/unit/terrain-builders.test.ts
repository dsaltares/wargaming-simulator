import { describe, expect, it } from "vitest";
import {
  type Block,
  commsTower,
  containers,
  ford,
  MODEL_BUILDERS,
  ruinedTemple,
  standingStones,
} from "#/logic/terrain-builders.ts";

const top = (block: Block) => block.lift + block.size.height;

describe("the procedural model builders", () => {
  it("[terrain.looks] builds a ruined temple from a plinth and 8 columns, 2 of them damaged", () => {
    const { parts, blocks } = ruinedTemple();
    const plinthTop = Math.max(...blocks.map(top));

    expect(blocks.every((block) => block.material === "stone")).toBe(true);
    expect(parts).toHaveLength(8);
    const files = parts.map((part) => part.file);
    expect(files.filter((file) => file.endsWith("/statue_columnDamaged.glb"))).toHaveLength(2);
    expect(files.filter((file) => file.endsWith("/statue_column.glb"))).toHaveLength(6);
    for (const { offset, lift } of parts) {
      expect(lift).toBeCloseTo(plinthTop, 9);
      expect(Math.abs(offset.x)).toBeLessThan(1);
      expect(Math.abs(offset.y)).toBeLessThan(0.7);
    }
  });

  it("[terrain.looks] rings 7 different menhirs from stone_tallA–J, each facing the centre", () => {
    const { parts, blocks } = standingStones();

    expect(blocks).toEqual([]);
    expect(parts).toHaveLength(7);
    expect(new Set(parts.map((part) => part.file)).size).toBe(7);
    for (const { file, offset, turn } of parts) {
      expect(file).toMatch(/^kenney-nature-kit\/stone_tall[A-J]\.glb$/);
      expect(Math.hypot(offset.x, offset.y)).toBeCloseTo(1, 3);
      const bearing = Math.atan2(offset.x, offset.y);
      expect(Math.abs(Math.sin(bearing - (turn / 1800) * Math.PI))).toBeLessThan(1e-3);
    }
  });

  it("[terrain.looks] puts the large dish on top of a lattice mast", () => {
    const { parts, blocks } = commsTower();
    const steel = blocks.filter((block) => block.material === "steel");

    expect(parts.map((part) => part.file)).toEqual(["kenney-space-kit/satelliteDish_large.glb"]);
    expect(parts[0]?.lift).toBeCloseTo(Math.max(...blocks.map(top)), 9);
    const legs = steel.filter((block) => block.size.height > 1);
    expect(legs).toHaveLength(4);
    expect(steel.length - legs.length).toBeGreaterThanOrEqual(8);
  });

  it("[terrain.looks] stacks two ISO containers as boxes with ribs along their sides", () => {
    const { parts, blocks } = containers();
    const shells = blocks.filter((block) => block.size.width > 6);

    expect(parts).toEqual([]);
    expect(shells.map((shell) => shell.material)).toEqual(["container-red", "container-blue"]);
    expect(shells[1]?.lift).toBeCloseTo(top(shells[0] as Block), 9);
    for (const shell of shells) {
      const ribs = blocks.filter((block) => block !== shell && block.material === shell.material);
      expect(ribs.length).toBeGreaterThan(10);
      for (const rib of ribs) {
        expect(Math.abs(rib.centre.y)).toBeGreaterThan(shell.size.depth / 2);
      }
    }
  });

  it("[terrain.looks] builds a ford from shapes: a bed three times as long as wide, stones on it", () => {
    const { parts, blocks } = ford();
    const [bed, ...stones] = blocks;

    expect(parts).toEqual([]);
    expect(bed?.material).toBe("gravel");
    expect(bed?.size.depth).toBeCloseTo(3 * (bed?.size.width ?? 0), 9);
    expect(stones.length).toBeGreaterThan(3);
    for (const stone of stones) {
      expect(stone.material).toBe("ford-stone");
      expect(stone.lift).toBeCloseTo(top(bed as Block), 9);
      expect(Math.abs(stone.centre.x) + stone.size.width / 2).toBeLessThanOrEqual(0.5);
      expect(Math.abs(stone.centre.y) + stone.size.depth / 2).toBeLessThanOrEqual(1.5);
    }
  });

  it("[terrain.looks] names a builder for each of the five procedural kinds", () => {
    expect(Object.keys(MODEL_BUILDERS).toSorted()).toEqual([
      "comms-tower",
      "containers",
      "ford",
      "ruined-temple",
      "standing-stones",
    ]);
  });
});
