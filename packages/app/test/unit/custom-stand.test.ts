import { describe, expect, it } from "vitest";
import { customBase, isValidSize, sizeFields } from "../../src/logic/custom-stand.ts";

describe("custom stand sizes", () => {
  it("[add.custom#invalid] rejects 0, 12.5, 301 and an empty value", () => {
    expect(["0", "12.5", "301", ""].map(isValidSize)).toEqual([false, false, false, false]);
  });

  it("[add.custom#invalid] rejects signs, spaces and exponents", () => {
    expect(["-5", "+5", " 5", "5 ", "1e2", "0x10"].map(isValidSize)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("[add.custom#invalid] accepts whole numbers from 1 to 300", () => {
    expect(["1", "40", "300", "007"].map(isValidSize)).toEqual([true, true, true, true]);
  });

  it("[add.custom#invalid] gives no base while a field of the shape is invalid", () => {
    expect(customBase("rect", { width: "301", depth: "30", diameter: "" })).toBeNull();
    expect(customBase("round", { width: "40", depth: "30", diameter: "0" })).toBeNull();
  });

  it("[add.custom#rect] a rectangle takes Width and Depth", () => {
    expect(sizeFields("rect")).toEqual(["width", "depth"]);
    expect(customBase("rect", { width: "40", depth: "30", diameter: "" })).toEqual({
      shape: "rect",
      width: 40,
      depth: 30,
    });
  });

  it("[add.custom#round] a round base takes only Diameter", () => {
    expect(sizeFields("round")).toEqual(["diameter"]);
    expect(customBase("round", { width: "", depth: "", diameter: "45" })).toEqual({
      shape: "round",
      diameter: 45,
    });
  });

  it("an oval takes Width and Depth", () => {
    expect(customBase("oval", { width: "42", depth: "75", diameter: "" })).toEqual({
      shape: "oval",
      width: 42,
      depth: 75,
    });
  });
});
