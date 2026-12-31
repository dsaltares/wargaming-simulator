import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = readFileSync(
  fileURLToPath(new URL("../../../.github/deploy/deploy.sh", import.meta.url)),
  "utf8",
);
const SERVICE = "wargaming-simulator";

// First in PATH, so the script runs it in place of Docker. It reads all of its
// standard input, as `docker compose exec` would, records where and how it ran,
// and answers from the environment the test gives it.
const FAKE_DOCKER = `#!/bin/sh
cat > /dev/null
printf '%s\\t%s\\n' "$(pwd -P)" "$*" >> "$DOCKER_CALLS"
case "$*" in
  "compose pull "*)
    if [ -n "$PULL_ERROR" ]; then echo "$PULL_ERROR" >&2; exit 1; fi ;;
  "compose up "*)
    if [ -n "$CONTAINER_LOG" ]; then echo "container $SERVICE exited (1)" >&2; exit 1; fi ;;
  "compose logs "*) printf '%s\\n' "$CONTAINER_LOG" ;;
  "compose ps "*) echo c0ffee ;;
  "inspect "*) echo "$IMAGE_REVISION" ;;
esac
`;

type Host = { folder: string; imageRevision: string; pullError?: string; containerLog?: string };
type Release = { status: number | null; stdout: string; stderr: string; calls: Call[] };
type Call = { folder: string; args: string };

const folders: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function temporaryFolder(prefix: string): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  folders.push(folder);
  return folder;
}

function host(overrides: Partial<Host> = {}): Host {
  return { folder: temporaryFolder("release-"), imageRevision: "bbb222", ...overrides };
}

function release(state: Host, args: string[]): Release {
  const bin = temporaryFolder("fake-docker-");
  const docker = join(bin, "docker");
  writeFileSync(docker, FAKE_DOCKER);
  chmodSync(docker, 0o755);
  const callsFile = join(bin, "calls");
  const result = spawnSync("bash", ["-s", "--", ...args], {
    input: SCRIPT,
    encoding: "utf8",
    cwd: tmpdir(),
    env: Object.fromEntries([
      ["PATH", `${bin}:/usr/bin:/bin`],
      ["DOCKER_CALLS", callsFile],
      ["SERVICE", SERVICE],
      ["IMAGE_REVISION", state.imageRevision],
      ["PULL_ERROR", state.pullError ?? ""],
      ["CONTAINER_LOG", state.containerLog ?? ""],
    ]),
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    calls: calls(callsFile),
  };
}

function calls(file: string): Call[] {
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [folder = "", args = ""] = line.split("\t");
      return { folder, args };
    });
}

const composeCalls = (result: Release) =>
  result.calls.filter((call) => call.args.startsWith("compose ")).map((call) => call.args);

describe("release script", () => {
  it("[release.rollout#success] pulls, restarts and checks only the service, in the folder", () => {
    const state = host();
    const result = release(state, [state.folder, SERVICE, "bbb222"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`${SERVICE} is running bbb222`);
    expect(composeCalls(result).slice(0, 2)).toEqual([
      `compose pull ${SERVICE}`,
      `compose up -d --wait --wait-timeout 120 ${SERVICE}`,
    ]);
    expect(composeCalls(result).every((args) => args.endsWith(` ${SERVICE}`))).toBe(true);
    expect(result.calls.every((call) => call.folder === state.folder)).toBe(true);
  });

  it("[release.rollout#success] finishes although Docker reads all of its standard input", () => {
    const state = host();
    const result = release(state, [state.folder, SERVICE, "bbb222"]);
    expect(result.calls.map((call) => call.args.split(" ")[0])).toContain("inspect");
    expect(result.stdout.trim().endsWith(`${SERVICE} is running bbb222`)).toBe(true);
  });

  it("[release.rollout#wrong-commit] fails naming both commits when the old image is still there", () => {
    const state = host({ imageRevision: "aaa111" });
    const result = release(state, [state.folder, SERVICE, "bbb222"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("aaa111");
    expect(result.stderr).toContain("bbb222");
  });

  it("[release.unhealthy#log] waits 120 seconds, then fails with the service's log", () => {
    const state = host({ containerLog: 'Invalid PORT "abc": expected an integer from 1 to 65535' });
    const result = release(state, [state.folder, SERVICE, "bbb222"]);
    expect(composeCalls(result)).toContain(`compose up -d --wait --wait-timeout 120 ${SERVICE}`);
    expect(composeCalls(result)).toContain(`compose logs --no-color --tail 50 ${SERVICE}`);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(SERVICE);
    expect(result.stderr).toContain('Invalid PORT "abc"');
  });

  it("[release.untouched#pull] fails without restarting when the image can't be pulled", () => {
    const state = host({ pullError: "Error response from daemon: denied" });
    const result = release(state, [state.folder, SERVICE, "bbb222"]);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("denied");
    expect(composeCalls(result)).toEqual([`compose pull ${SERVICE}`]);
  });

  it.each([[[]], [["folder"]], [["folder", SERVICE]]])(
    "[release.untouched#arguments] prints its usage and runs no Docker command for %j",
    (args: string[]) => {
      const state = host();
      const result = release(
        state,
        args.map((arg) => (arg === "folder" ? state.folder : arg)),
      );
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain("Usage: deploy.sh <compose folder> <service> <commit>");
      expect(result.calls).toEqual([]);
    },
  );
});
