import { spawnSync } from "node:child_process";
import { appendFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { GOOGLE_SETTINGS } from "#test/support/fake-google.ts";
import {
  freePort,
  runSeed,
  startServer,
  stopServer,
  temporaryFolder,
} from "#test/support/spawn-server.ts";

declare module "vitest" {
  interface ProvidedContext {
    baseUrl: string;
    /** A file holding everything the server has printed so far, its emails included. */
    serverOutputFile: string;
  }
}

const FAKE_GOOGLE = new URL("../support/fake-google-preload.ts", import.meta.url).href;

function buildApp(): void {
  const build = spawnSync("yarn workspace @wargaming/app build", {
    shell: true,
    stdio: "inherit",
  });
  if (build.status !== 0) {
    throw new Error(`Building the app failed with exit code ${build.status}`);
  }
}

/** Adds `yarn seed`'s two accounts, Ana and Bo, to the database at `databaseUrl`. */
async function seed(databaseUrl: string): Promise<void> {
  const seeded = await runSeed({ databaseUrl });
  if (seeded.code !== 0) {
    throw new Error(`Seeding the e2e database failed: ${seeded.stderr.trim()}`);
  }
}

/**
 * Builds the app once and serves it with the production server (`main.ts`) on a free port, with its
 * database, holding `yarn seed`'s accounts, in a temporary folder, and Google sign-in answered by the fake Google. Tests run in other processes, so they read its output from a file.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  buildApp();
  const port = await freePort();
  const baseUrl = `http://localhost:${port}`;
  const folder = temporaryFolder();
  const outputFile = join(folder, "server-output.txt");
  const databaseUrl = join(folder, "db.sqlite");
  await seed(databaseUrl);
  const { child: server, stdout } = await startServer(
    {
      port: String(port),
      betterAuthUrl: baseUrl,
      databaseUrl,
      googleClientId: GOOGLE_SETTINGS.clientId,
      googleClientSecret: GOOGLE_SETTINGS.clientSecret,
    },
    [FAKE_GOOGLE],
  );
  writeFileSync(outputFile, stdout);
  server.stdout?.on("data", (chunk) => appendFileSync(outputFile, String(chunk)));
  project.provide("baseUrl", baseUrl);
  project.provide("serverOutputFile", outputFile);
  return async () => {
    await stopServer(server);
    rmSync(folder, { recursive: true, force: true });
  };
}
