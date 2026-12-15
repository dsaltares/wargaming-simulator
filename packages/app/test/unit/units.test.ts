import { describe, expect, it } from "vitest";
import { formatDistance, loadUnits, saveUnits, UNITS_STORAGE_KEY } from "../../src/logic/units.ts";

function storageWith(text: string | null): () => Pick<Storage, "getItem"> {
  return () => ({ getItem: (key) => (key === UNITS_STORAGE_KEY ? text : null) });
}

const blocked = (): Storage => {
  throw new DOMException("site data blocked", "SecurityError");
};

describe("formatDistance", () => {
  it("[measure.format#values] formats 0, 89, 304.8 and 1000 mm in inches and centimetres", () => {
    const mm = [0, 89, 304.8, 1000];
    expect(mm.map((d) => formatDistance(d, "in"))).toEqual(['0.0"', '3.5"', '12.0"', '39.4"']);
    expect(mm.map((d) => formatDistance(d, "cm"))).toEqual([
      "0.0 cm",
      "8.9 cm",
      "30.5 cm",
      "100.0 cm",
    ]);
  });
});

describe("loadUnits", () => {
  it("reads each valid encoding", () => {
    expect(loadUnits(storageWith('"in"'))).toBe("in");
    expect(loadUnits(storageWith('"cm"'))).toBe("cm");
  });

  it('[measure.units-storage#garbage] treats "mm" and an unquoted cm as Inches', () => {
    expect(loadUnits(storageWith('"mm"'))).toBe("in");
    expect(loadUnits(storageWith("cm"))).toBe("in");
  });

  it("treats a missing or unreadable value as Inches", () => {
    expect(loadUnits(storageWith(null))).toBe("in");
    expect(loadUnits(blocked)).toBe("in");
  });
});

describe("saveUnits", () => {
  it("[measure.units-storage#format] writes the choice as a JSON string", () => {
    const saved: Record<string, string> = {};
    const storage: Pick<Storage, "setItem"> = {
      setItem: (key, value) => {
        saved[key] = value;
      },
    };
    saveUnits(() => storage, "cm");
    expect(saved).toEqual({ "wargaming.units": '"cm"' });
    saveUnits(() => storage, "in");
    expect(saved).toEqual({ "wargaming.units": '"in"' });
  });

  it("ignores a storage that refuses writes or is blocked", () => {
    const refusing: Pick<Storage, "setItem"> = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(() => saveUnits(() => refusing, "cm")).not.toThrow();
    expect(() => saveUnits(blocked, "cm")).not.toThrow();
  });
});
