import type { ChildProcess } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { parsePort } from "#/config.ts";
import { Browser } from "./support/browser.ts";
import { lastLinkIn } from "./support/emails.ts";
import { runToExit, startServer, stopServer, waitForOutput } from "./support/spawn-server.ts";

let running: ChildProcess | undefined;

afterEach(async () => {
  if (running) {
    await stopServer(running);
    running = undefined;
  }
});

async function healthStatus(port: number): Promise<number> {
  const response = await fetch(`http://localhost:${port}/api/health`);
  return response.status;
}

describe("PORT", () => {
  // Fails, naming the port, if something else already listens on 8080.
  it("[server.port#default] listens on 8080 when PORT is unset", async () => {
    ({ child: running } = await startServer());
    expect(await healthStatus(8080)).toBe(200);
  });

  it("[server.port#env] listens on the port in PORT", async () => {
    ({ child: running } = await startServer({ port: "9090" }));
    expect(await healthStatus(9090)).toBe(200);
  });

  it("[server.port#invalid] exits non-zero naming PORT when it is not a number", async () => {
    const { code, stderr } = await runToExit({ port: "abc" });
    expect(code).not.toBe(0);
    expect(stderr).toContain('Invalid PORT "abc": expected an integer from 1 to 65535');
  });

  it.each(["0", "65536", "80.5", "-1", " 80", ""])(
    "[server.port#invalid] rejects PORT=%j",
    (value) => {
      expect(parsePort(value)).toBeUndefined();
    },
  );

  it("[server.port#default] parses an unset PORT as 8080", () => {
    expect(parsePort(undefined)).toBe(8080);
  });

  it.each([
    ["1", 1],
    ["65535", 65535],
  ])("[server.port#env] parses PORT=%j as %i", (value, port) => {
    expect(parsePort(value)).toBe(port);
  });
});

// In this file because it needs port 9090 too, and files run in parallel.
describe("settings outside production", () => {
  it("[server.settings#local] with no settings but PORT=9090, the email's link starts with http://localhost:9090/", async () => {
    const started = await startServer({ port: "9090" });
    running = started.child;
    const browser = new Browser("http://localhost:9090");

    expect((await browser.signUp("ana@example.com", "correct horse battery")).status).toBe(200);
    const output = await waitForOutput(started.output, "Confirm your email address");

    expect(lastLinkIn(output, "http://localhost:9090")).toMatch(/^http:\/\/localhost:9090\//);
  });
});
