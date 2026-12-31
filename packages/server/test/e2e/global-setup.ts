import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import type { TestProject } from "vitest/node";
import { startServer, stopServer } from "#test/support/spawn-server.ts";

declare module "vitest" {
  interface ProvidedContext {
    baseUrl: string;
  }
}

function buildApp(): void {
  const build = spawnSync("yarn workspace @wargaming/app build", {
    shell: true,
    stdio: "inherit",
  });
  if (build.status !== 0) {
    throw new Error(`Building the app failed with exit code ${build.status}`);
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

/** Builds the app once and serves it with the production server (`main.ts`) on a free port. */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  buildApp();
  const port = await freePort();
  const { child: server } = await startServer({ port: String(port) });
  project.provide("baseUrl", `http://localhost:${port}`);
  return () => stopServer(server);
}
