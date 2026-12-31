import { describe, expect, it } from "vitest";
import { readAuthSettings } from "#/config.ts";
import { type Env, runToExit } from "./support/spawn-server.ts";

const VALID_URL = "https://wargames.example";
const VALID_SECRET = "a-production-secret-of-32-characters-or-more";
const SHORT_SECRET = "s".repeat(31);
const PRODUCTION = { port: 8080, production: true };

describe("production settings", () => {
  it.each<[string, Env, string]>([
    ["without BETTER_AUTH_URL", { betterAuthSecret: VALID_SECRET }, "BETTER_AUTH_URL"],
    [
      "with BETTER_AUTH_URL=wargames",
      { betterAuthUrl: "wargames", betterAuthSecret: VALID_SECRET },
      "BETTER_AUTH_URL",
    ],
    ["without BETTER_AUTH_SECRET", { betterAuthUrl: VALID_URL }, "BETTER_AUTH_SECRET"],
    [
      "with a 31-character BETTER_AUTH_SECRET",
      { betterAuthUrl: VALID_URL, betterAuthSecret: SHORT_SECRET },
      "BETTER_AUTH_SECRET",
    ],
  ])("[server.settings#missing] exits non-zero %s, naming it", async (_case, env, variable) => {
    const { code, stdout, stderr } = await runToExit({
      port: "9195",
      nodeEnv: "production",
      ...env,
    });

    expect(code).not.toBe(0);
    expect(stderr).toContain(variable);
    expect(stdout + stderr).not.toContain(VALID_SECRET);
    expect(stdout + stderr).not.toContain(SHORT_SECRET);
  });

  it.each([
    "https://wargames.example/play",
    "ftp://wargames.example",
    "https://wargames.example?a=1",
    "https://user:pass@wargames.example",
    "",
  ])("[server.settings#missing] refuses BETTER_AUTH_URL=%j in production", (url) => {
    const result = readAuthSettings({ url, secret: VALID_SECRET }, PRODUCTION);

    expect(result).toMatchObject({
      ok: false,
      message: expect.stringContaining("BETTER_AUTH_URL"),
    });
  });

  it.each([
    ["https://wargames.example", "https://wargames.example"],
    ["https://wargames.example/", "https://wargames.example"],
    ["http://localhost:8080", "http://localhost:8080"],
  ])("accepts BETTER_AUTH_URL=%j in production as %j", (url, publicUrl) => {
    expect(readAuthSettings({ url, secret: VALID_SECRET }, PRODUCTION)).toEqual({
      ok: true,
      settings: { publicUrl, secret: VALID_SECRET },
    });
  });

  it("[server.settings#missing] accepts a 32-character secret and never names it when refusing", () => {
    const secret = "s".repeat(32);
    expect(readAuthSettings({ url: VALID_URL, secret }, PRODUCTION).ok).toBe(true);
    const refused = readAuthSettings({ url: VALID_URL, secret: SHORT_SECRET }, PRODUCTION);
    expect(refused.ok).toBe(false);
    expect(refused.ok ? "" : refused.message).not.toContain(SHORT_SECRET);
  });

  it("needs neither outside production", () => {
    const result = readAuthSettings(
      { url: undefined, secret: undefined },
      { port: 9090, production: false },
    );
    expect(result).toMatchObject({ ok: true, settings: { publicUrl: "http://localhost:9090" } });
  });
});
