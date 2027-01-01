import { spawnSync } from "node:child_process";

// `yarn test` for the app runs every part; `yarn test unit` runs one, as CI does, a machine each.
// V8 coverage only works in Chromium, so the cross-engine smoke (`engines`) runs without it.
const covered = (part: string) =>
  `--coverage.enabled --coverage.reportsDirectory=../../reports/coverage/app-${part}`;
const PARTS: Record<string, string> = {
  unit: `--project unit ${covered("unit")}`,
  browser: `--project browser --project pixels ${covered("browser")}`,
  engines: "--project engines",
};

const asked = process.argv.slice(2);
const unknown = asked.filter((part) => !(part in PARTS));
if (unknown.length > 0) {
  throw new Error(`No such part: ${unknown.join(", ")}. Use ${Object.keys(PARTS).join(", ")}.`);
}

let failed = false;
for (const part of asked.length > 0 ? asked : Object.keys(PARTS)) {
  const report = `../../reports/tests/app-${part}.json`;
  const command = `yarn vitest run ${PARTS[part]} --reporter=default --reporter=json --outputFile.json=${report}`;
  const run = spawnSync(command, { shell: true, stdio: "inherit" });
  failed ||= run.status !== 0;
}
process.exit(failed ? 1 : 0);
