import { describe, expect, it, vi } from "vitest";
import { catalog, resolveRuleset } from "@apexchess/engine";
import { winRate } from "@apexchess/sim";
import {
  addGame,
  clearMargin,
  emptyTally,
  playRequest,
  runTest,
  testGames,
  testRows,
  verdictOf,
  workerCount,
  type GameReply,
  type GameRequest,
  type TestPlan,
} from "./setupTest";

const ruleset = resolveRuleset(catalog, "standard");
const [a, b, c] = catalog.setups;
const plan: TestPlan = {
  mine: { name: "Mine", pieces: b!.pieces },
  against: [
    { name: "One", pieces: a!.pieces },
    { name: "Two", pieces: c!.pieces },
  ],
  games: 4,
};
const how = { bot: { depth: 1, maxNodes: 50 }, maxPlies: 10, seed: 5 };

describe("testGames", () => {
  it("gives every opponent the same games on each side, each with its own seed", () => {
    const games = testGames(2, 4, 0xffffffff);
    expect(games).toHaveLength(8);
    for (const o of [0, 1])
      expect(games.filter((g) => g.opponent === o && g.asLight)).toHaveLength(2);
    expect(new Set(games.map((g) => g.seed)).size).toBe(8);
    expect(games.every((g) => g.seed >= 0 && g.seed < 2 ** 32)).toBe(true);
  });
});

describe("clearMargin", () => {
  it("is how far from 50% a result must be to count as clear", () => {
    for (const games of [200, 1000]) {
      const at = (points: number) => {
        const wins = Math.round((games * (50 + points)) / 100);
        return verdictOf(winRate([wins, 0, games - wins])!);
      };
      expect(at(clearMargin(games) + 0.5)).toBe("ahead");
      expect(at(clearMargin(games) - 0.5)).toBe("close");
    }
  });
});

describe("counting", () => {
  it("counts from the tested setup's view on either side", () => {
    let t = emptyTally();
    const lightWins: GameReply = { count: [1, 0, 0], plies: 60 };
    t = addGame(t, { opponent: 0, asLight: true, seed: 1 }, lightWins);
    t = addGame(t, { opponent: 0, asLight: false, seed: 2 }, lightWins);
    expect(t).toEqual({ light: [1, 0, 0], dark: [0, 0, 1], plies: 120 });
    const [row, ...rest] = testRows(plan, [t, emptyTally()]);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ opponent: "One", count: [1, 0, 1], moves: 30, verdict: "close" });
    expect(row!.light!.rate).toBe(1);
    expect(row!.dark!.rate).toBe(0);
  });
  it("adds a last row over several opponents, for comparing with a preset's overall rate", () => {
    const rows = testRows(plan, [
      { light: [2, 0, 0], dark: [1, 0, 1], plies: 200 },
      { light: [0, 0, 2], dark: [0, 2, 0], plies: 400 },
    ]);
    expect(rows.map((r) => r.opponent)).toEqual(["One", "Two", "All together"]);
    expect(rows[2]).toMatchObject({ count: [3, 2, 3], moves: 37.5, total: true });
    expect(rows.slice(0, 2).some((r) => r.total)).toBe(false);
  });
  it("calls a result only when the whole range is on one side", () => {
    expect(verdictOf({ n: 100, rate: 0.6, low: 0.501, high: 0.69 })).toBe("ahead");
    expect(verdictOf({ n: 100, rate: 0.4, low: 0.31, high: 0.499 })).toBe("behind");
    expect(verdictOf({ n: 20, rate: 0.7, low: 0.48, high: 0.85 })).toBe("close");
  });
});

describe("workerCount", () => {
  it("leaves a core free and never starts idle workers", () => {
    expect(workerCount(8, 100)).toBe(7);
    expect(workerCount(32, 100)).toBe(8);
    expect(workerCount(1, 100)).toBe(1);
    expect(workerCount(undefined, 100)).toBe(1);
    expect(workerCount(8, 2)).toBe(2);
  });
});

/** A worker that plays on the next tick, on this thread. */
class FakeWorker {
  static live = 0;
  onmessage: ((e: { data: GameReply }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onmessageerror = null;
  dead = false;
  constructor(private broken = false) {
    FakeWorker.live++;
  }
  postMessage(r: GameRequest) {
    setTimeout(() => {
      if (this.dead) return;
      if (this.broken) this.onerror?.("no module workers");
      else this.onmessage?.({ data: playRequest(structuredClone(r)) });
    }, 0);
  }
  terminate() {
    if (!this.dead) FakeWorker.live--;
    this.dead = true;
  }
}
const make =
  (broken = false) =>
  () =>
    new FakeWorker(broken) as unknown as Worker;

describe("runTest", () => {
  it("plays every game once, then ends its workers", async () => {
    const seen: string[] = [];
    await new Promise<void>((onDone, onFail) =>
      runTest(
        ruleset,
        plan,
        how,
        { onGame: (g) => seen.push(`${g.opponent}${g.asLight}`), onDone, onFail },
        make(),
        4,
      ),
    );
    expect(seen).toHaveLength(8);
    expect(FakeWorker.live).toBe(0);
  });
  it("stops when asked", async () => {
    const onGame = vi.fn();
    const onDone = vi.fn();
    const stop = runTest(ruleset, plan, how, { onGame, onDone, onFail: vi.fn() }, make(), 3);
    stop();
    await new Promise((r) => setTimeout(r, 30));
    expect(onGame).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(FakeWorker.live).toBe(0);
  });
  it("says so once when the browser cannot run workers", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onFail = vi.fn();
    runTest(ruleset, plan, how, { onGame: vi.fn(), onDone: vi.fn(), onFail }, make(true), 4);
    await new Promise((r) => setTimeout(r, 30));
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(FakeWorker.live).toBe(0);
    runTest(
      ruleset,
      plan,
      how,
      { onGame: vi.fn(), onDone: vi.fn(), onFail },
      () => {
        throw new Error("Worker is not defined");
      },
      4,
    );
    expect(onFail).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
