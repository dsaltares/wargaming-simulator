import { type ChildProcess, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAIN = fileURLToPath(new URL("../../src/main.ts", import.meta.url));
const STARTUP_TIMEOUT_MS = 10_000;

export type Exited = { code: number | null; stderr: string };

/**
 * Runs `main.ts` in a fresh Node process whose environment holds only `PORT` (unset when
 * `port` is undefined). Resolves with the child once it prints its listening line; rejects with its error
 * output if it exits first, for example because the port is busy.
 */
export function startServer(port: string | undefined): Promise<ChildProcess> {
  const child = runMain(port);
  return new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`main.ts did not start within ${STARTUP_TIMEOUT_MS} ms`));
    }, STARTUP_TIMEOUT_MS);
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.stdout?.on("data", (chunk) => {
      if (String(chunk).includes("Listening on")) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`main.ts exited with code ${code} before listening: ${stderr.trim()}`));
    });
  });
}

/** Runs `main.ts` to completion and returns its exit code and error output. */
export function runToExit(port: string | undefined): Promise<Exited> {
  const child = runMain(port);
  return new Promise((resolve) => {
    let stderr = "";
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.once("exit", (code) => resolve({ code, stderr }));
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

function runMain(port: string | undefined): ChildProcess {
  const env = Object.fromEntries(port === undefined ? [] : [["PORT", port]]);
  return spawn(process.execPath, [MAIN], { env, stdio: ["ignore", "pipe", "pipe"] });
}
