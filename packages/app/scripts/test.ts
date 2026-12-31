import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { parseArgs } from "node:util";

// `yarn test` for the app. CI gives each part of PARTS its own machine (`--part unit`), then
// `--merge` checks the coverage of them all together.
const REPORTS = "../../reports/tests";
const BLOBS = "../../reports/blobs";
const BROWSER = "--project browser --project pixels";
const COVERED = `--project unit ${BROWSER}`;

const whole = (selection: string, name: string) =>
  `${selection} --reporter=default --reporter=json --outputFile.json=${REPORTS}/${name}.json`;

// One part covers too little to pass the coverage thresholds: only `--merge` applies them.
const partial = (selection: string, name: string) =>
  `${whole(selection, name)} --reporter=blob --outputFile.blob=${BLOBS}/${name}.json ` +
  "--coverage.thresholds.lines=0 --coverage.thresholds.functions=0 --coverage.thresholds.branches=0";

// V8 coverage only works in Chromium, so the cross-engine smoke runs in its own pass, without it.
const engines = whole("--project engines --coverage.enabled=false", "app-engines");

// The folders of test/browser with a machine of their own; `browser-app` runs all the rest.
const AREAS = ["units", "terrain", "triumph"];
const outsideAreas = readdirSync("test/browser", { withFileTypes: true })
  .filter((entry) =>
    entry.isDirectory() ? !AREAS.includes(entry.name) : /\.test\.tsx?$/.test(entry.name),
  )
  .map((entry) => `test/browser/${entry.name}${entry.isDirectory() ? "/" : ""}`)
  .join(" ");

const PARTS: Record<string, string> = {
  unit: partial("--project unit", "app-unit"),
  engines,
  "browser-app": partial(`${BROWSER} ${outsideAreas}`, "app-browser-app"),
  ...Object.fromEntries(
    AREAS.map((area) => [
      `browser-${area}`,
      partial(`${BROWSER} test/browser/${area}/`, `app-browser-${area}`),
    ]),
  ),
};

const { values } = parseArgs({
  options: { part: { type: "string" }, merge: { type: "boolean" } },
});

function runs(): string[] {
  if (values.merge) {
    return [`${COVERED} --merge-reports=${BLOBS} --reporter=default`];
  }
  if (values.part === undefined) {
    return [whole(COVERED, "app"), engines];
  }
  const part = PARTS[values.part];
  if (part === undefined) {
    throw new Error(`No part "${values.part}": use one of ${Object.keys(PARTS).join(", ")}`);
  }
  return [part];
}

let failed = false;
for (const args of runs()) {
  const run = spawnSync(`yarn vitest run ${args}`, { shell: true, stdio: "inherit" });
  failed ||= run.status !== 0;
}
process.exit(failed ? 1 : 0);
