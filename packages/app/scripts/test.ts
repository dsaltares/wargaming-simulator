import { spawnSync } from "node:child_process";

// `yarn test` for the app runs every part; `yarn test unit` runs one, as CI does, a machine each.
// Only the unit tests count towards coverage: they must prove the logic on their own.
const PARTS: Record<string, string> = {
  unit: "--project unit",
  browser: "--project browser --project pixels --coverage.enabled=false",
  engines: "--project engines --coverage.enabled=false",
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
