import { describe, expect, it } from "vitest";
import { loadSnap, SNAP_STORAGE_KEY, saveSnap } from "#/logic/snap-choice.ts";

function storageWith(text: string | null): () => Pick<Storage, "getItem"> {
  return () => ({ getItem: (key) => (key === SNAP_STORAGE_KEY ? text : null) });
}

const blocked = (): Storage => {
  throw new Error("blocked");
};

describe("the saved snap choice", () => {
  it("[snap.storage#format] reads JSON true and false", () => {
    expect(loadSnap(storageWith("true"))).toBe(true);
    expect(loadSnap(storageWith("false"))).toBe(false);
  });

  it('[snap.storage#garbage] treats "false" with quotes, and 0, as on', () => {
    expect(loadSnap(storageWith('"false"'))).toBe(true);
    expect(loadSnap(storageWith("0"))).toBe(true);
  });

  it("is on with no saved choice or a blocked storage", () => {
    expect(loadSnap(storageWith(null))).toBe(true);
    expect(loadSnap(blocked)).toBe(true);
  });

  it("[snap.storage#format] writes the choice as JSON text", () => {
    const written: [string, string][] = [];
    const storage: Pick<Storage, "setItem"> = {
      setItem: (key, value) => {
        written.push([key, value]);
      },
    };
    saveSnap(() => storage, false);
    saveSnap(() => storage, true);
    expect(written).toEqual([
      [SNAP_STORAGE_KEY, "false"],
      [SNAP_STORAGE_KEY, "true"],
    ]);
  });

  it("ignores a storage that refuses writes or is blocked", () => {
    const refusing: Pick<Storage, "setItem"> = {
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(() => saveSnap(() => refusing, false)).not.toThrow();
    expect(() => saveSnap(blocked, false)).not.toThrow();
  });
});
