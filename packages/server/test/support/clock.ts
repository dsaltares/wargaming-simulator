import { vi } from "vitest";

export const DAY_0 = new Date("2027-01-01T00:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/** Fakes only `Date`, starting at `DAY_0`, so sockets and timers still run. Undo with `vi.useRealTimers()`. */
export function fakeDate(): void {
  vi.useFakeTimers({ toFake: ["Date"], now: DAY_0 });
}

export function goToDay(day: number): void {
  vi.setSystemTime(DAY_0.getTime() + day * DAY_MS);
}

export function advanceMinutes(minutes: number): void {
  vi.setSystemTime(Date.now() + minutes * MINUTE_MS);
}
