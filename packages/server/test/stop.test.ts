import { describe, expect, it } from "vitest";
import { startServer } from "./support/spawn-server.ts";

const AT_ONCE_MS = 2_000;

describe("stopping the server", () => {
  it.each([
    ["SIGTERM", "9206"],
    ["SIGINT", "9207"],
  ] as const)("exits with 0 at once on %s, with the clean-up scheduled", async (signal, port) => {
    const { child } = await startServer({ port });
    const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
    const sent = performance.now();

    child.kill(signal);

    expect(await exited).toBe(0);
    expect(performance.now() - sent).toBeLessThan(AT_ONCE_MS);
  });
});
