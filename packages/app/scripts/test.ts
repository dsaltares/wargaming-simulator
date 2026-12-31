import { spawnSync } from "node:child_process";

// `yarn test` for the app: V8 coverage only works in Chromium, so the cross-engine smoke
// (`engines`) runs in its own pass, without coverage, and writes its own report.
const REPORTS = "../../reports/tests";

const runs = [
  ["--project unit --project browser --project pixels", `${REPORTS}/app.json`],
  ["--project engines --coverage.enabled=false", `${REPORTS}/app-engines.json`],
];

let failed = false;
for (const [projects, report] of runs) {
  const command = `yarn vitest run ${projects} --reporter=default --reporter=json --outputFile.json=${report}`;
  const run = spawnSync(command, { shell: true, stdio: "inherit" });
  failed ||= run.status !== 0;
}
process.exit(failed ? 1 : 0);
