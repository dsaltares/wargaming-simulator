import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

const MAIN = fileURLToPath(new URL("../../src/main.ts", import.meta.url));
const SEED = fileURLToPath(new URL("../../scripts/seed.ts", import.meta.url));
const MIGRATE_DOWN = fileURLToPath(new URL("../../scripts/migrate-down.ts", import.meta.url));
const STARTUP_TIMEOUT_MS = 10_000;

/** The server's environment, by the names of its variables. */
export type Env = {
  port?: string;
  databaseUrl?: string;
  nodeEnv?: string;
  betterAuthUrl?: string;
  betterAuthSecret?: string;
  resendApiKey?: string;
  emailFrom?: string;
  googleClientId?: string;
  googleClientSecret?: string;
};

const VARIABLES: Record<keyof Env, string> = {
  port: "PORT",
  databaseUrl: "DATABASE_URL",
  nodeEnv: "NODE_ENV",
  betterAuthUrl: "BETTER_AUTH_URL",
  betterAuthSecret: "BETTER_AUTH_SECRET",
  resendApiKey: "RESEND_API_KEY",
  emailFrom: "EMAIL_FROM",
  googleClientId: "GOOGLE_CLIENT_ID",
  googleClientSecret: "GOOGLE_CLIENT_SECRET",
};
/** A server's output so far, which keeps growing while it runs. */
export type Output = { stdout: string; stderr: string };
export type Started = { child: ChildProcess; stdout: string; stderr: string; output: Output };
export type Exited = { code: number | null; stdout: string; stderr: string };
/** Modules Node loads before `main.ts`, as `node --import` does. */
export type Preloads = string[];

/**
 * Runs `main.ts` in a fresh Node process whose environment holds only `env`, with `DATABASE_URL` in a
 * temporary folder of its own unless `env` names one. Resolves with the child and its output once it prints its
 * listening line; rejects with its error output if it exits first, for example because the port is busy.
 */
export function startServer(env: Env = {}, preloads: Preloads = []): Promise<Started> {
  const child = runMain(env, preloads);
  const output: Output = { stdout: "", stderr: "" };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`main.ts did not start within ${STARTUP_TIMEOUT_MS} ms`));
    }, STARTUP_TIMEOUT_MS);
    child.stderr?.on("data", (chunk) => {
      output.stderr += String(chunk);
    });
    child.stdout?.on("data", (chunk) => {
      output.stdout += String(chunk);
      if (output.stdout.includes("Listening on")) {
        clearTimeout(timer);
        resolve({ child, stdout: output.stdout, stderr: output.stderr, output });
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(
        new Error(`main.ts exited with code ${code} before listening: ${output.stderr.trim()}`),
      );
    });
  });
}

/** Runs `main.ts` to completion, as `startServer` does, and returns its exit code and output. */
export function runToExit(env: Env = {}): Promise<Exited> {
  return outputOf(runMain(env));
}

/** Runs `yarn seed`'s script to completion with only `env` as its environment. */
export function runSeed(env: Env): Promise<Exited> {
  return outputOf(spawnScript(SEED, env));
}

/** Runs `yarn migrate:down`'s script to completion with only `env` as its environment. */
export function runMigrateDown(env: Env): Promise<Exited> {
  return outputOf(spawnScript(MIGRATE_DOWN, env));
}

/** Resolves with the server's output once its standard output holds `text`. */
export async function waitForOutput(output: Output, text: string): Promise<string> {
  await vi.waitFor(
    () => {
      if (!output.stdout.includes(text)) {
        throw new Error(`The output never held "${text}": ${output.stdout}`);
      }
    },
    { timeout: STARTUP_TIMEOUT_MS },
  );
  return output.stdout;
}

function outputOf(child: ChildProcess): Promise<Exited> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.once("exit", (code) => resolve({ code, stdout, stderr }));
  });
}

/** Stops a server started with `startServer` and waits for it to exit. */
export function stopServer(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null) {
      resolve();
      return;
    }
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
  });
}

/** A port nothing listens on at the moment. */
export function freePort(): Promise<number> {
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

/** A new temporary folder; the caller removes it. */
export function temporaryFolder(): string {
  return mkdtempSync(join(tmpdir(), "wargaming-server-"));
}

function runMain(env: Env, preloads: Preloads = []): ChildProcess {
  if (env.databaseUrl !== undefined) {
    return spawnScript(MAIN, env, preloads);
  }
  const folder = temporaryFolder();
  const child = spawnScript(MAIN, { ...env, databaseUrl: join(folder, "db.sqlite") }, preloads);
  child.once("exit", () => rmSync(folder, { recursive: true, force: true }));
  return child;
}

function spawnScript(script: string, env: Env, preloads: Preloads = []): ChildProcess {
  const variables = Object.entries(env).map(([name, value]) => [
    VARIABLES[name as keyof Env],
    value,
  ]);
  const imports = preloads.flatMap((preload) => ["--import", preload]);
  return spawn(process.execPath, [...imports, script], {
    env: Object.fromEntries(variables),
    stdio: ["ignore", "pipe", "pipe"],
  });
}
