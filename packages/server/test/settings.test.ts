import { afterEach, describe, expect, it } from "vitest";
import { missingGoogleSettings, readAuthSettings } from "#/config.ts";
import { Browser } from "./support/browser.ts";
import { lastLinkIn } from "./support/emails.ts";
import { signInOptionsOf } from "./support/sign-in-options.ts";
import {
  type Env,
  runToExit,
  type Started,
  startServer,
  stopServer,
} from "./support/spawn-server.ts";

const VALID_URL = "https://wargames.example";
const VALID_SECRET = "a-production-secret-of-32-characters-or-more";
const SHORT_SECRET = "s".repeat(31);
const PRODUCTION = { port: 8080, production: true };
const PASSWORD = "correct horse battery";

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

describe("Google's settings", () => {
  let running: Started | undefined;

  afterEach(async () => {
    if (running) {
      await stopServer(running.child);
      running = undefined;
    }
  });

  it("[server.google#half] a production server with only GOOGLE_CLIENT_SECRET starts, warns naming GOOGLE_CLIENT_ID without the secret, and offers no Google sign-in", async () => {
    running = await startServer({
      port: "9208",
      nodeEnv: "production",
      betterAuthUrl: "http://localhost:9208",
      betterAuthSecret: VALID_SECRET,
      googleClientSecret: "secret1",
    });
    const options = await signInOptionsOf(new Browser("http://localhost:9208"));

    expect(running.stderr).toContain("GOOGLE_CLIENT_ID");
    expect(running.stdout + running.stderr).not.toContain("secret1");
    expect(options).toEqual({ google: false });
  });

  it("[server.google#unset] a server with neither starts without a warning about Google, offers no Google sign-in, and a password signs in", async () => {
    const url = "http://localhost:9209";
    running = await startServer({ port: "9209" });
    const browser = new Browser(url);
    expect((await browser.signUp("ana@example.com", PASSWORD)).status).toBe(200);
    await expect.poll(() => running?.output.stdout).toContain("Email to ana@example.com");
    await browser.open(lastLinkIn(running.output.stdout, url));

    const options = await signInOptionsOf(browser);
    const other = new Browser(url);
    const signIn = await other.signIn("ana@example.com", PASSWORD);

    expect(options).toEqual({ google: false });
    expect(signIn.status).toBe(200);
    expect((await other.user())?.email).toBe("ana@example.com");
    const lines = `${running.output.stdout}\n${running.output.stderr}`.split("\n");
    const aboutGoogle = lines.filter(
      (line) => /google/i.test(line) && !line.startsWith("Applied migration"),
    );
    expect(aboutGoogle).toEqual([]);
  });

  it("names the missing one only when one of the two is set", () => {
    const none = { clientId: undefined, clientSecret: undefined };
    expect(missingGoogleSettings(none)).toEqual([]);
    expect(missingGoogleSettings({ clientId: "id1", clientSecret: "secret1" })).toEqual([]);
    expect(missingGoogleSettings({ ...none, clientId: "id1" })).toEqual(["GOOGLE_CLIENT_SECRET"]);
    expect(missingGoogleSettings({ ...none, clientSecret: "secret1" })).toEqual([
      "GOOGLE_CLIENT_ID",
    ]);
  });
});
