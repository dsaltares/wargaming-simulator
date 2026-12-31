import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// `yarn dev` (design §6): the server on 8080 with `node --watch`, and Vite on 5173, which proxies `/api` to
// it. Ctrl+C, or either one exiting, stops both.
const MAIN = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const ENV_FILE = fileURLToPath(new URL("../../../.env", import.meta.url));

const children: ChildProcess[] = [
  spawn(
    process.execPath,
    ["--watch", ...(existsSync(ENV_FILE) ? [`--env-file=${ENV_FILE}`] : []), MAIN],
    {
      stdio: "inherit",
      env: { ...process.env, PORT: "8080", BETTER_AUTH_URL: "http://localhost:5173" },
    },
  ),
  spawn("yarn workspace @wargaming/app dev", { shell: true, stdio: "inherit" }),
];

let stopping = false;

function stopAll(code: number): void {
  if (stopping) {
    return;
  }
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGTERM");
    }
  }
}

for (const child of children) {
  child.once("exit", (code) => stopAll(code ?? 1));
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => stopAll(0));
}
