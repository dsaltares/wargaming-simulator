import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MAIN = fileURLToPath(new URL("../../src/main.ts", import.meta.url));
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
};

const VARIABLES: Record<keyof Env, string> = {
  port: "PORT",
  databaseUrl: "DATABASE_URL",
  nodeEnv: "NODE_ENV",
  betterAuthUrl: "BETTER_AUTH_URL",
  betterAuthSecret: "BETTER_AUTH_SECRET",
  resendApiKey: "RESEND_API_KEY",
  emailFrom: "EMAIL_FROM",
};
export type Started = { child: ChildProcess; stdout: string; stderr: string };
export type Exited = { code: number | null; stdout: string; stderr: string };

/**
 * Runs `main.ts` in a fresh Node process whose environment holds only `env`, with `DATABASE_URL` in a
 * temporary folder of its own unless `env` names one. Resolves with the child and its output once it prints its
 * listening line; rejects with its error output if it exits first, for example because the port is busy.
 */
export function startServer(env: Env = {}): Promise<Started> {
  const child = runMain(env);
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`main.ts did not start within ${STARTUP_TIMEOUT_MS} ms`));
    }, STARTUP_TIMEOUT_MS);
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.stdout?.on("data", (chunk) => {
      stdout += String(chunk);
      if (stdout.includes("Listening on")) {
        clearTimeout(timer);
        resolve({ child, stdout, stderr });
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`main.ts exited with code ${code} before listening: ${stderr.trim()}`));
    });
  });
}

/** Runs `main.ts` to completion, as `startServer` does, and returns its exit code and output. */
export function runToExit(env: Env = {}): Promise<Exited> {
  const child = runMain(env);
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

/** A new temporary folder; the caller removes it. */
export function temporaryFolder(): string {
  return mkdtempSync(join(tmpdir(), "wargaming-server-"));
}

function runMain(env: Env): ChildProcess {
  if (env.databaseUrl !== undefined) {
    return spawnMain(env);
  }
  const folder = temporaryFolder();
  const child = spawnMain({ ...env, databaseUrl: join(folder, "db.sqlite") });
  child.once("exit", () => rmSync(folder, { recursive: true, force: true }));
  return child;
}

function spawnMain(env: Env): ChildProcess {
  const variables = Object.entries(env).map(([name, value]) => [
    VARIABLES[name as keyof Env],
    value,
  ]);
  return spawn(process.execPath, [MAIN], {
    env: Object.fromEntries(variables),
    stdio: ["ignore", "pipe", "pipe"],
  });
}
