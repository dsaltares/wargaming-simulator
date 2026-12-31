import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

// `yarn test` for the app. CI splits it over machines: `--browser 1/3` runs a share of the browser
// tests, `--rest` the others, and `--merge` checks the coverage of all the parts together.
const REPORTS = "../../reports/tests";
const BLOBS = "../../reports/blobs";
const COVERED = "--project unit --project browser --project pixels";

const { values: part } = parseArgs({
  options: {
    browser: { type: "string" },
    rest: { type: "boolean" },
    merge: { type: "boolean" },
  },
});

const whole = (projects: string, name: string) =>
  `${projects} --reporter=default --reporter=json --outputFile.json=${REPORTS}/${name}.json`;

// One part covers too little to pass the coverage thresholds: only `--merge` applies them.
const partial = (projects: string, name: string) =>
  `${whole(projects, name)} --reporter=blob --outputFile.blob=${BLOBS}/${name}.json ` +
  "--coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0";

// V8 coverage only works in Chromium, so the cross-engine smoke runs in its own pass, without it.
const engines = whole("--project engines --coverage.enabled=false", "app-engines");

function runsOf(): string[] {
  if (part.browser !== undefined) {
    const [index] = part.browser.split("/");
    const share = `--project browser --project pixels --shard=${part.browser}`;
    return [partial(share, `app-browser-${index}`)];
  }
  if (part.rest) {
    return [partial("--project unit", "app-unit"), engines];
  }
  if (part.merge) {
    return [`${COVERED} --merge-reports=${BLOBS} --reporter=default`];
  }
  return [whole(COVERED, "app"), engines];
}

let failed = false;
for (const args of runsOf()) {
  const run = spawnSync(`yarn vitest run ${args}`, { shell: true, stdio: "inherit" });
  failed ||= run.status !== 0;
}
process.exit(failed ? 1 : 0);
