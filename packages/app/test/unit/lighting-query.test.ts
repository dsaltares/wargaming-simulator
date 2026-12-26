import { describe, expect, it } from "vitest";
import { advancedLightingOf } from "#/logic/lighting-query.ts";

describe("the lighting query", () => {
  it("[sky.mats] bakes the sky unless the query string asks for ?lighting=basic", () => {
    expect(advancedLightingOf("")).toBe(true);
    expect(advancedLightingOf("?lighting=full")).toBe(true);
    expect(advancedLightingOf("?thumbnail=hill")).toBe(true);
    expect(advancedLightingOf("?lighting=basic")).toBe(false);
    expect(advancedLightingOf("?x=1&lighting=basic")).toBe(false);
  });
});
