import { spawnSync } from "node:child_process";

// `yarn start` (design §10): builds the app, then runs the server in this process. A Node
// script rather than `yarn build && node …` so it behaves the same on Windows, macOS and Linux.
const build = spawnSync("yarn build", { shell: true, stdio: "inherit" });
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}
await import("../src/main.ts");
