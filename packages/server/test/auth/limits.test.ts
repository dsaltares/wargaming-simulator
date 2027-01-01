import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailLimits, type LimitSettings } from "#/auth/limits.ts";
import { parseIpAddressHeaders, readConfig } from "#/config.ts";
import { Browser } from "#test/support/browser.ts";
import { advanceMinutes, fakeDate } from "#test/support/clock.ts";
import { linkIn } from "#test/support/emails.ts";
import { startTestApp, type TestApp } from "#test/support/test-app.ts";

const PASSWORD = "correct horse battery";
const WRONG_PASSWORD = "not the right password";
const IP_HEADER = "cf-connecting-ip";
const PRODUCTION: LimitSettings = { enabled: true, ipAddressHeaders: [IP_HEADER] };
const CONFIRM = "Confirm your email address";
const NOTICE = "You already have an account";
const RESET = "Reset your password";

const running: TestApp[] = [];
let nextIp = 1;

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await Promise.all(running.splice(0).map((app) => app.close()));
});

/** A production server, with time faked so tests can move it on. */
async function startProduction(limits: LimitSettings = PRODUCTION): Promise<TestApp> {
  fakeDate();
  const app = await startTestApp({ limits });
  running.push(app);
  return app;
}

/** A browser behind the proxy, which tells the server it is at `ip`. */
function browserAt(app: TestApp, ip: string): Browser {
  return new Browser(app.url, app.publicUrl, { [IP_HEADER]: ip });
}

/** A browser at an IP address no other request in this file came from. */
function newBrowser(app: TestApp): Browser {
  const ip = `10.0.${Math.floor(nextIp / 256)}.${nextIp % 256}`;
  nextIp += 1;
  return browserAt(app, ip);
}

/** A confirmed account, made more than an hour ago so its emails count no more. */
async function createAccount(app: TestApp, email: string): Promise<void> {
  const browser = newBrowser(app);
  await browser.signUp(email, PASSWORD);
  await app.settled();
  await browser.open(linkIn(app.emails.at(-1), app.publicUrl));
  advanceMinutes(61);
}

function subjects(app: TestApp, to: string): string[] {
  return app.emails.filter((email) => email.to === to).map((email) => email.subject);
}

async function statusOf(request: Promise<Response>): Promise<number> {
  return (await request).status;
}

describe("limits on emails to one address", () => {
  it("[account.limits#address] refuses the fourth reset in a minute for an address, with or without an account, and sends again 61 minutes later", async () => {
    const app = await startProduction();
    await createAccount(app, "ana@example.com");

    const statuses: Record<string, number[]> = { "ana@example.com": [], "nobody@example.com": [] };
    for (const [email, seen] of Object.entries(statuses)) {
      for (let request = 0; request < 4; request += 1) {
        seen.push(await statusOf(newBrowser(app).requestPasswordReset(email)));
      }
    }
    await app.settled();

    expect(statuses).toEqual({
      "ana@example.com": [200, 200, 200, 429],
      "nobody@example.com": [200, 200, 200, 429],
    });
    expect(subjects(app, "ana@example.com").filter((subject) => subject === RESET)).toHaveLength(3);

    advanceMinutes(61);
    expect(await statusOf(newBrowser(app).requestPasswordReset("ana@example.com"))).toBe(200);
    await app.settled();
    expect(subjects(app, "ana@example.com").filter((subject) => subject === RESET)).toHaveLength(4);
  });

  it("[account.limits#notice] shows Check your email for four sign-ups with a taken address, and sends 3 notices", async () => {
    const app = await startProduction();
    await createAccount(app, "ana@example.com");
    const before = app.emails.length;

    const statuses: number[] = [];
    for (let request = 0; request < 4; request += 1) {
      statuses.push(await statusOf(newBrowser(app).signUp("ana@example.com", PASSWORD)));
    }
    await app.settled();

    expect(statuses).toEqual([200, 200, 200, 200]);
    expect(app.emails.slice(before).map((email) => email.subject)).toEqual([
      NOTICE,
      NOTICE,
      NOTICE,
    ]);
  });

  it("[account.limits#same] reads Sent, Sent, then Too many for a taken and a new address alike", async () => {
    const app = await startProduction();
    await createAccount(app, "ana@example.com");

    const answers: Record<string, number[]> = {};
    for (const email of ["ana@example.com", "bo@example.com"]) {
      expect(await statusOf(newBrowser(app).signUp(email, PASSWORD))).toBe(200);
      const clicks: number[] = [];
      for (let click = 0; click < 3; click += 1) {
        clicks.push(await statusOf(newBrowser(app).sendConfirmationAgain(email)));
      }
      answers[email] = clicks;
    }

    expect(answers).toEqual({
      "ana@example.com": [200, 200, 429],
      "bo@example.com": [200, 200, 429],
    });
  });

  it("compares addresses lowercased", async () => {
    const app = await startProduction();

    const statuses: number[] = [];
    for (const email of ["bo@example.com", "Bo@Example.com", "BO@EXAMPLE.COM", "bo@example.com"]) {
      statuses.push(await statusOf(newBrowser(app).requestPasswordReset(email)));
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it("logs a sign-up's refused email as a warning, without its link", async () => {
    const app = await startProduction();
    for (let request = 0; request < 4; request += 1) {
      await newBrowser(app).signUp("bo@example.com", PASSWORD);
    }
    await app.settled();

    expect(app.emails.map((email) => email.subject)).toEqual([CONFIRM, NOTICE, NOTICE]);
    expect(app.warnings).toHaveLength(1);
    expect(app.warnings[0]).toContain(NOTICE);
    expect(app.warnings.join("\n")).not.toContain(app.publicUrl);
  });
});

describe("limits on guessing", () => {
  it("[account.limits-total#sign-in] refuses the sixth sign-in in a minute from one IP address, and signs another in", async () => {
    const app = await startProduction();
    await createAccount(app, "ana@example.com");
    const guesser = newBrowser(app);

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      statuses.push(await statusOf(guesser.signIn("ana@example.com", WRONG_PASSWORD)));
    }
    statuses.push(await statusOf(guesser.signIn("ana@example.com", PASSWORD)));
    const other = newBrowser(app);
    const otherStatus = await statusOf(other.signIn("ana@example.com", PASSWORD));

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect(await guesser.user()).toBeNull();
    expect(otherStatus).toBe(200);
    expect(await other.user()).toMatchObject({ email: "ana@example.com" });
  });

  it("[account.limits-total#sign-up] refuses the sixth sign-up in a minute from one IP address, having sent 5 emails", async () => {
    const app = await startProduction();
    const browser = newBrowser(app);

    const statuses: number[] = [];
    for (let account = 1; account <= 6; account += 1) {
      statuses.push(await statusOf(browser.signUp(`player${account}@example.com`, PASSWORD)));
    }
    await app.settled();

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(app.emails.map((email) => email.subject)).toEqual(Array(5).fill(CONFIRM));
  });

  it("allows a sign-in again a minute later", async () => {
    const app = await startProduction();
    await createAccount(app, "ana@example.com");
    const browser = newBrowser(app);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await browser.signIn("ana@example.com", WRONG_PASSWORD);
    }

    advanceMinutes(1);

    expect(await statusOf(browser.signIn("ana@example.com", PASSWORD))).toBe(200);
  });

  it("never limits reading the session", async () => {
    const app = await startProduction();
    const browser = newBrowser(app);

    const statuses = new Set<number>();
    for (let request = 0; request < 120; request += 1) {
      statuses.add(await statusOf(browser.fetch("/api/auth/get-session")));
    }

    expect([...statuses]).toEqual([200]);
  });

  it("counts by the connection's address without IP_ADDRESS_HEADERS, whatever address a visitor sends", async () => {
    const app = await startProduction({ enabled: true, ipAddressHeaders: [] });
    await createAccount(app, "ana@example.com");

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const browser = new Browser(app.url, app.publicUrl, {
        [IP_HEADER]: `10.1.0.${attempt}`,
        "x-forwarded-for": `10.2.0.${attempt}`,
        "x-wargaming-connection-address": `10.3.0.${attempt}`,
      });
      statuses.push(await statusOf(browser.signIn("ana@example.com", WRONG_PASSWORD)));
    }

    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("is off outside production", async () => {
    fakeDate();
    const app = await startTestApp();
    running.push(app);
    await createAccount(app, "ana@example.com");
    const browser = newBrowser(app);

    const statuses = new Set<number>();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      statuses.add(await statusOf(browser.signIn("ana@example.com", WRONG_PASSWORD)));
      statuses.add(await statusOf(browser.requestPasswordReset("ana@example.com")));
    }

    expect([...statuses].sort()).toEqual([200, 401]);
  });
});

// 82 sign-ups hash a password each, which takes more than 5 s on a loaded machine.
describe("the daily total", { timeout: 30_000 }, () => {
  it("[account.limits-total#budget] sends no 81st confirmation in a day, logging a warning, but still sends a reset", async () => {
    const app = await startProduction();
    const addresses = Array.from({ length: 80 }, (_, index) => `player${index}@example.com`);
    await Promise.all(addresses.map((email) => newBrowser(app).signUp(email, PASSWORD)));
    await app.settled();
    expect(app.emails).toHaveLength(80);
    advanceMinutes(30);

    const signUp = await newBrowser(app).signUp("bo@example.com", PASSWORD);
    const reset = await newBrowser(app).requestPasswordReset("player0@example.com");
    await app.settled();

    expect(signUp.status).toBe(200);
    expect(subjects(app, "bo@example.com")).toEqual([]);
    expect(app.warnings).toHaveLength(1);
    expect(app.warnings[0]).toContain(CONFIRM);
    expect(app.warnings[0]).not.toContain(app.publicUrl);
    expect(reset.status).toBe(200);
    expect(subjects(app, "player0@example.com")).toEqual([CONFIRM, RESET]);
  });
});

describe("the limits' settings", () => {
  it("turns limits on in production only", () => {
    vi.stubEnv("NODE_ENV", "development");
    const development = readConfig();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "https://wargaming.example.com");
    vi.stubEnv("BETTER_AUTH_SECRET", "a-production-secret-of-32-characters-or-more");
    const production = readConfig();

    expect(development.ok && development.config.limits.enabled).toBe(false);
    expect(production.ok && production.config.limits.enabled).toBe(true);
  });

  it("reads IP_ADDRESS_HEADERS as names separated by commas, and trusts none when it is unset", () => {
    vi.stubEnv("IP_ADDRESS_HEADERS", "CF-Connecting-IP, x-real-ip");
    const config = readConfig();

    expect(config.ok && config.config.limits.ipAddressHeaders).toEqual([
      "cf-connecting-ip",
      "x-real-ip",
    ]);
    expect(parseIpAddressHeaders(undefined)).toEqual([]);
    expect(parseIpAddressHeaders(" , ")).toEqual([]);
  });

  it("counts an address trimmed and lowercased, and resets apart from confirmations", async () => {
    const limits = createEmailLimits(true);
    const answers: boolean[] = [];
    for (const email of [
      "bo@example.com",
      " Bo@Example.com ",
      "BO@EXAMPLE.COM",
      "bo@example.com",
    ]) {
      answers.push(await limits.allowRequest("reset", email));
    }

    expect(answers).toEqual([true, true, true, false]);
    expect(await limits.allowRequest("confirmation", "bo@example.com")).toBe(true);
  });
});
