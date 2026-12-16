import { z } from "zod";
import { applyCommand } from "./apply-command.ts";
import { decodeJson, encodeJson } from "./codec.ts";
import { CommandSchema } from "./commands/command.ts";
import type { Replayed } from "./game-store.ts";
import type { History } from "./history.ts";
import { type GameState, GameStateSchema } from "./model/game-state.ts";

const FORMAT = "wargaming-game";
const VERSION = 1;

// req: file.format
export const GameFileSchema = z
  .strictObject({
    format: z.literal(FORMAT),
    version: z.literal(VERSION),
    initial: GameStateSchema,
    commands: z.array(CommandSchema),
    step: z.int().min(0),
  })
  .refine(({ step, commands }) => step <= commands.length, {
    path: ["step"],
    message: "The step is past the last command",
  });
export type GameFile = z.infer<typeof GameFileSchema>;

// req: autosave.storage
export const AutosaveSchema = z
  .strictObject({ file: GameFileSchema, saved: z.int().min(0).nullable() })
  .refine(({ file, saved }) => saved === null || saved <= file.commands.length, {
    path: ["saved"],
    message: "The saved step is past the last command",
  });

// req: file.load-errors
export type ReadError =
  { code: "not-a-game" | "unsupported-version" } | { code: "damaged"; step: number };
export type ReadResult = { ok: true; replayed: Replayed } | { ok: false; error: ReadError };

const VersionProbeSchema = z.looseObject({ format: z.literal(FORMAT), version: z.unknown() });
const AutosaveVersionProbeSchema = z
  .looseObject({ file: VersionProbeSchema })
  .transform(({ file }) => file);

function gameFileOf({ initial, commands, step }: History): GameFile {
  return { format: FORMAT, version: VERSION, initial, commands: [...commands], step };
}

// req: file.format
export function encodeGameFile(history: History): string {
  return encodeJson(GameFileSchema, gameFileOf(history));
}

// req: autosave.storage
export function encodeAutosave(history: History): string {
  return encodeJson(AutosaveSchema, { file: gameFileOf(history), saved: history.saved });
}

// req: file.load-errors
/** Decodes a game file and replays its commands; the file's step becomes the saved step. */
export function readGameFile(text: string): ReadResult {
  if (isOtherVersion(decodeJson(VersionProbeSchema, text))) {
    return failure("unsupported-version");
  }
  const decoded = decodeJson(GameFileSchema, text);
  return decoded.ok ? replay(decoded.value, decoded.value.step) : failure("not-a-game");
}

// req: autosave.storage
/** Decodes an autosave and replays its game file, keeping the autosave's saved step. */
export function readAutosave(text: string): ReadResult {
  if (isOtherVersion(decodeJson(AutosaveVersionProbeSchema, text))) {
    return failure("unsupported-version");
  }
  const decoded = decodeJson(AutosaveSchema, text);
  return decoded.ok ? replay(decoded.value.file, decoded.value.saved) : failure("not-a-game");
}

function isOtherVersion(probe: { ok: true; value: { version: unknown } } | { ok: false }) {
  return probe.ok && probe.value.version !== VERSION;
}

function failure(code: "not-a-game" | "unsupported-version"): ReadResult {
  return { ok: false, error: { code } };
}

// req: file.load-errors
function replay({ initial, commands, step }: GameFile, saved: number | null): ReadResult {
  const states: GameState[] = [initial];
  let state = initial;
  for (const [index, command] of commands.entries()) {
    const result = applyCommand(state, command);
    if (!result.ok) {
      return { ok: false, error: { code: "damaged", step: index + 1 } };
    }
    state = result.state;
    states.push(state);
  }
  return { ok: true, replayed: { history: { initial, commands, step, saved }, states } };
}
