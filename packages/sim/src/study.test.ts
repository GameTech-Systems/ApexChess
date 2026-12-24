import { catalog, resolveRuleset } from "@apexchess/engine";
import { describe, expect, it } from "vitest";
import {
  mergeStudy,
  overall,
  runStudyShard,
  studySchedule,
  versus,
  winRate,
  type StudyConfig,
} from "./study";

const ruleset = resolveRuleset(catalog, "standard");
const config: StudyConfig = {
  id: "test",
  ruleset: { id: ruleset.id, version: ruleset.version },
  bot: { depth: 1, maxNodes: 60 },
  seed: 7,
  maxPlies: 16,
  gamesPerPair: 4,
  setups: [
    { id: "a", name: "A", code: "K/BR/RQB/PPPP/PPNPP/5N" },
    { id: "b", name: "B", code: "K/RB/RQB/PPPP/NPPPN/2P3" },
    { id: "c", name: "C", code: "K/RR/NQN/PPPP/PPBPP/3B2" },
  ],
};

describe("studySchedule", () => {
  it("plays each pair equally often on each side, with one seed per game", () => {
    const games = studySchedule(3, 4, 100);
    expect(games).toHaveLength(12);
    expect(games.map((g) => g.seed)).toEqual(games.map((_, i) => 100 + i));
    const sides = new Map<string, number>();
    for (const g of games) {
      const key = `${g.light}-${g.dark}`;
      sides.set(key, (sides.get(key) ?? 0) + 1);
    }
    expect(sides.size).toBe(6);
    expect([...sides.values()].every((n) => n === 2)).toBe(true);
  });
  it("refuses an odd number, which would favor a side", () => {
    expect(() => studySchedule(2, 3, 1)).toThrow(/even/);
  });
});

describe("a study", () => {
  const whole = mergeStudy(config, [runStudyShard(ruleset, config, 0, 1)]);

  it("gives the same counts however it is split", () => {
    const parts = [0, 1, 2, 3, 4].map((i) => runStudyShard(ruleset, config, i, 5));
    expect(mergeStudy(config, parts)).toEqual(whole);
    expect(whole.games).toBe(12);
  });
  it("throws when a part is missing", () => {
    expect(() => mergeStudy(config, [runStudyShard(ruleset, config, 0, 2)])).toThrow(/games/);
  });
  it("reads a pair from either setup's view", () => {
    const ab = versus(whole, 0, 1)!;
    const ba = versus(whole, 1, 0)!;
    expect(ab.light).toEqual([...ba.dark].reverse());
    expect(ab.dark).toEqual([...ba.light].reverse());
    expect(versus(whole, 1, 1)).toBeUndefined();
  });
  it("adds up a setup's games against every other", () => {
    const all = [0, 1, 2].map((i) => overall(whole, i));
    for (const o of all) expect([...o.light, ...o.dark].reduce((x, y) => x + y)).toBe(8);
    const points = all.map(
      (o) =>
        winRate([o.light[0] + o.dark[0], o.light[1] + o.dark[1], o.light[2] + o.dark[2]])!.rate,
    );
    expect(points.reduce((x, y) => x + y)).toBeCloseTo(1.5);
  });
});

describe("winRate", () => {
  it("counts a draw as half a win", () => {
    expect(winRate([4, 2, 4])!.rate).toBe(0.5);
  });
  it("keeps a range even when every game was won", () => {
    const r = winRate([10, 0, 0])!;
    expect(r.rate).toBe(1);
    expect(r.low).toBeGreaterThan(0.6);
    expect(r.low).toBeLessThan(0.8);
    expect(r.high).toBeCloseTo(1);
  });
  it("narrows with more games", () => {
    const few = winRate([10, 0, 10])!;
    const many = winRate([500, 0, 500])!;
    expect(few.high - few.low).toBeGreaterThan(0.35);
    expect(many.high - many.low).toBeLessThan(0.065);
  });
  it("is undefined without games", () => {
    expect(winRate([0, 0, 0])).toBeUndefined();
  });
});
