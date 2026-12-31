import { describe, expect, it } from "vitest";
import { resolveTheme } from "#/logic/theme.ts";
import { loadThemeChoice, saveThemeChoice, THEME_STORAGE_KEY } from "#/theme/theme-choice.ts";

function storageWith(text: string | null): () => Pick<Storage, "getItem"> {
  return () => ({ getItem: (key) => (key === THEME_STORAGE_KEY ? text : null) });
}

describe("resolveTheme", () => {
  it("follows the OS for System and ignores it for a fixed choice", () => {
    expect(resolveTheme("system", { osPrefersDark: true })).toBe("dark");
    expect(resolveTheme("system", { osPrefersDark: false })).toBe("light");
    expect(resolveTheme("light", { osPrefersDark: true })).toBe("light");
    expect(resolveTheme("dark", { osPrefersDark: false })).toBe("dark");
  });
});

describe("loadThemeChoice", () => {
  it("[theme.choice#default-system] with no saved choice and a dark OS, is System, applied dark", () => {
    const choice = loadThemeChoice(storageWith(null));

    expect(choice).toBe("system");
    expect(resolveTheme(choice, { osPrefersDark: true })).toBe("dark");
  });

  it("reads each valid encoding", () => {
    expect(loadThemeChoice(storageWith('"light"'))).toBe("light");
    expect(loadThemeChoice(storageWith('"dark"'))).toBe("dark");
    expect(loadThemeChoice(storageWith('"system"'))).toBe("system");
  });

  it("[theme.persist#garbage] treats an unknown JSON string as System", () => {
    expect(loadThemeChoice(storageWith('"purple"'))).toBe("system");
  });

  it("[theme.persist#not-json] treats text that is not JSON as System", () => {
    expect(loadThemeChoice(storageWith("dark"))).toBe("system");
  });

  it("treats a missing or unreadable value as System", () => {
    expect(loadThemeChoice(storageWith(null))).toBe("system");
    const throwing: Pick<Storage, "getItem"> = {
      getItem: () => {
        throw new Error("denied");
      },
    };
    expect(loadThemeChoice(() => throwing)).toBe("system");
    const blocked = (): Storage => {
      throw new DOMException("site data blocked", "SecurityError");
    };
    expect(loadThemeChoice(blocked)).toBe("system");
  });
});

describe("saveThemeChoice", () => {
  it("[theme.storage#format] writes the choice as a JSON string", () => {
    const saved: Record<string, string> = {};
    const storage: Pick<Storage, "setItem"> = {
      setItem: (key, value) => {
        saved[key] = value;
      },
    };
    saveThemeChoice(() => storage, "light");
    expect(saved).toEqual({ "wargaming.theme": '"light"' });
  });

  it("ignores a storage that refuses writes or is blocked", () => {
    const refusing: Pick<Storage, "setItem"> = {
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(() => saveThemeChoice(() => refusing, "dark")).not.toThrow();
    const blocked = (): Storage => {
      throw new DOMException("site data blocked", "SecurityError");
    };
    expect(() => saveThemeChoice(blocked, "dark")).not.toThrow();
  });
});
