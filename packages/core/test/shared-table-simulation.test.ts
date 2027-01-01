import { describe, expect, it } from "vitest";
import type { Command } from "#/commands/command.ts";
import type { GameState } from "#/model/game-state.ts";
import type { Change, ChangeId } from "#/shared/change.ts";
import {
  applyChange,
  type Refusal,
  type SharedHistory,
  sharedState,
  startSharedHistory,
} from "#/shared/shared-history.ts";
import { hashState } from "#/shared/state-hash.ts";
import type { Step } from "#/shared/step.ts";
import { pick, seededRandom } from "./seeded-random.ts";
import {
  changeId,
  commandChange,
  moveCommand,
  playersChange,
  redoOf,
  STAND_A,
  STAND_B,
  STAND_C,
  threeStands,
  undoOf,
} from "./shared-fixtures.ts";

const BROWSERS = ["Ana", "Bo", "Cy"] as const;
const CHANGES_EACH = 40;
const DROP_RATE = 0.15;
const MAX_DELAY_MS = 60;
const RESEND_AFTER_MS = 60;
const STANDS = [STAND_A, STAND_B, STAND_C];

type Answer = { accepted: true; seq: number } | { accepted: false; refusal: Refusal };

type Browser = {
  name: string;
  confirmed: SharedHistory;
  pending: Change[];
  answered: Set<ChangeId>;
  sending: number | null;
  sends: number;
  stepsAt: number;
  applied: ChangeId[];
};

type Server = { history: SharedHistory; log: Step[]; answers: Map<ChangeId, Answer> };

type Event = { at: number; order: number; run: () => void };

/** A network of three browsers and a server, driven by a seeded clock of delayed messages. */
function simulation(seed: number) {
  const random = seededRandom(seed);
  const problems: string[] = [];
  const events: Event[] = [];
  let now = 0;
  let order = 0;
  let dropRate = DROP_RATE;
  const counts = { resent: 0, refused: 0 };
  const server: Server = {
    history: startSharedHistory(threeStands()),
    log: [],
    answers: new Map(),
  };
  const browsers: Browser[] = BROWSERS.map((name) => ({
    name,
    confirmed: startSharedHistory(threeStands()),
    pending: [],
    answered: new Set(),
    sending: null,
    sends: 0,
    stepsAt: 0,
    applied: [],
  }));

  const at = (afterMs: number, action: () => void) => {
    events.push({ at: now + afterMs, order: order++, run: action });
  };
  const delay = () => 1 + pick(random, MAX_DELAY_MS);
  const dropped = () => random() < dropRate;

  const broadcast = (step: Step) => {
    for (const browser of browsers) {
      if (dropped()) {
        continue;
      }
      browser.stepsAt = Math.max(browser.stepsAt, now + delay());
      at(browser.stepsAt - now, () => receiveStep(browser, step));
    }
  };

  const serverReceives = (change: Change, by: string): Answer => {
    const earlier = server.answers.get(change.id);
    if (earlier !== undefined) {
      counts.resent += 1;
      return earlier;
    }
    const result = applyChange(server.history, change);
    if (!result.ok) {
      counts.refused += 1;
      return { accepted: false, refusal: result.refusal };
    }
    server.history = result.history;
    const step = {
      seq: result.history.seq,
      change,
      by,
      hash: hashState(sharedState(result.history)),
    };
    server.log.push(step);
    const answer: Answer = { accepted: true, seq: step.seq };
    server.answers.set(change.id, answer);
    broadcast(step);
    return answer;
  };

  const resume = (browser: Browser) => {
    at(delay(), () => {
      const missed = server.log.slice(browser.confirmed.seq);
      at(delay(), () => {
        for (const step of missed) {
          receiveStep(browser, step);
        }
      });
    });
  };

  const receiveStep = (browser: Browser, step: Step) => {
    if (step.seq <= browser.confirmed.seq) {
      return;
    }
    if (step.seq > browser.confirmed.seq + 1) {
      resume(browser);
      return;
    }
    const result = applyChange(browser.confirmed, step.change);
    if (!result.ok) {
      problems.push(`${browser.name} could not apply step ${step.seq}: ${result.refusal}`);
      return;
    }
    browser.confirmed = result.history;
    browser.applied.push(step.change.id);
    browser.pending = browser.pending.filter(({ id }) => id !== step.change.id);
    if (hashState(sharedState(result.history)) !== step.hash) {
      problems.push(`${browser.name} has another hash after step ${step.seq}`);
    }
  };

  const receiveAnswers = (browser: Browser, send: number, changes: Change[], answers: Answer[]) => {
    changes.forEach((change, index) => {
      browser.answered.add(change.id);
      if (answers[index]?.accepted === false) {
        browser.pending = browser.pending.filter(({ id }) => id !== change.id);
      }
    });
    if (browser.sending === send) {
      browser.sending = null;
      flush(browser);
    }
  };

  // One send in flight, holding every unanswered change in order; resent when no answer comes.
  const flush = (browser: Browser) => {
    const unanswered = browser.pending.filter(({ id }) => !browser.answered.has(id));
    if (browser.sending !== null || unanswered.length === 0) {
      return;
    }
    const send = ++browser.sends;
    browser.sending = send;
    at(RESEND_AFTER_MS, () => {
      if (browser.sending === send) {
        browser.sending = null;
        flush(browser);
      }
    });
    if (dropped()) {
      return;
    }
    at(delay(), () => {
      const answers = unanswered.map((change) => serverReceives(change, browser.name));
      if (!dropped()) {
        at(delay(), () => receiveAnswers(browser, send, unanswered, answers));
      }
    });
  };

  const makeChange = (browser: Browser, index: number) => {
    const shown = shownHistory(browser);
    const change = changeFor(random, shown, changeId(browser.name, index));
    if (change !== undefined) {
      browser.pending.push(change);
      flush(browser);
    }
  };

  const runAll = () => {
    while (events.length > 0) {
      events.sort((a, b) => a.at - b.at || a.order - b.order);
      const next = events.shift();
      if (next !== undefined) {
        now = next.at;
        next.run();
      }
    }
  };

  return {
    server,
    browsers,
    problems,
    counts,
    play() {
      for (const browser of browsers) {
        for (let index = 0; index < CHANGES_EACH; index++) {
          at(pick(random, CHANGES_EACH * 20), () => makeChange(browser, index));
        }
      }
      runAll();
      dropRate = 0;
      for (const browser of browsers) {
        flush(browser);
        resume(browser);
      }
      runAll();
    },
  };
}

function shownHistory(browser: Browser): SharedHistory {
  return browser.pending.reduce((history, change) => {
    const result = applyChange(history, change);
    return result.ok ? result.history : history;
  }, browser.confirmed);
}

function changeFor(random: () => number, shown: SharedHistory, id: ChangeId): Change | undefined {
  const choice = pick(random, 20);
  if (choice < 3) {
    return undoOf(shown, id);
  }
  if (choice < 5) {
    return redoOf(shown, id);
  }
  if (choice < 6) {
    return renamePlayers(random, sharedState(shown), id);
  }
  return commandChange(id, commandFor(random, choice));
}

function commandFor(random: () => number, choice: number): Command {
  const standId = STANDS[pick(random, STANDS.length)] ?? STAND_A;
  if (choice < 7) {
    return { type: "stands.remove", args: { standIds: [standId] } };
  }
  if (choice < 11) {
    return { type: "stand.rotate", args: { standId, facing: pick(random, 3600) } };
  }
  return moveCommand(standId, pick(random, 1600) - 800, pick(random, 1000) - 500);
}

function renamePlayers(random: () => number, shown: GameState, id: ChangeId): Change {
  const suffix = pick(random, 1000);
  return playersChange(id, shown, [
    { seat: 1, name: `Red ${suffix}`, colour: "red" },
    { seat: 2, name: `Blue ${suffix}`, colour: "blue" },
  ]);
}

const SEEDS = [
  ...Array.from({ length: 30 }, (_, index) => index + 1),
  Math.floor(Math.random() * 2 ** 31),
];

describe("the shared history over an unreliable network", () => {
  it.each(SEEDS)(
    "[online.order#both] ends with the same hash everywhere, each change applied once, seed %i",
    (seed) => {
      const game = simulation(seed);
      game.play();

      expect(game.problems, `seed ${seed}`).toEqual([]);
      const serverHash = hashState(sharedState(game.server.history));
      const logIds = game.server.log.map(({ change }) => change.id);
      expect(new Set(logIds).size, `seed ${seed}`).toBe(logIds.length);
      expect(
        game.server.log.map(({ seq }) => seq),
        `seed ${seed}`,
      ).toEqual(logIds.map((_, index) => index + 1));
      expect(game.server.log.length, `seed ${seed}`).toBeGreaterThan(CHANGES_EACH / 2);
      for (const browser of game.browsers) {
        expect(hashState(sharedState(browser.confirmed)), `seed ${seed}, ${browser.name}`).toBe(
          serverHash,
        );
        expect(browser.applied, `seed ${seed}, ${browser.name}`).toEqual(logIds);
        expect(browser.pending, `seed ${seed}, ${browser.name}`).toEqual([]);
      }
      expect(game.counts.resent, `seed ${seed}`).toBeGreaterThan(0);
      expect(game.counts.refused, `seed ${seed}`).toBeGreaterThan(0);
    },
  );
});
