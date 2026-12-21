import { describe, expect, it } from "vitest";
import {
  loadShowDeployment,
  readShowDeployment,
  SHOW_DEPLOYMENT_STORAGE_KEY,
  saveShowDeployment,
} from "#/logic/show-deployment.ts";

const blocked = (): Storage => {
  throw new Error("blocked");
};

describe("the saved Show deployment choice", () => {
  it("[deploy.show#toggle] reads JSON false as hidden and true as shown", () => {
    expect(readShowDeployment("false")).toBe(false);
    expect(readShowDeployment("true")).toBe(true);
  });

  it('[deploy.show#toggle] reads nothing, "false" with quotes, 0 and garbage as shown', () => {
    for (const text of [null, '"false"', "0", "{", ""]) {
      expect(readShowDeployment(text)).toBe(true);
    }
  });

  it("[deploy.show#toggle] writes the choice as JSON text under its key", () => {
    const written: [string, string][] = [];
    const storage: Pick<Storage, "setItem"> = {
      setItem: (key, value) => {
        written.push([key, value]);
      },
    };
    saveShowDeployment(() => storage, false);
    saveShowDeployment(() => storage, true);
    expect(written).toEqual([
      ["wargaming.show-deployment", "false"],
      ["wargaming.show-deployment", "true"],
    ]);
    expect(SHOW_DEPLOYMENT_STORAGE_KEY).toBe("wargaming.show-deployment");
  });

  it("shows with a blocked storage and ignores a storage that refuses writes", () => {
    expect(loadShowDeployment(blocked)).toBe(true);
    const refusing: Pick<Storage, "setItem"> = {
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => saveShowDeployment(() => refusing, false)).not.toThrow();
    expect(() => saveShowDeployment(blocked, false)).not.toThrow();
  });
});
