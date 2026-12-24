/**
 * Setup studies: every setup against every other, equally often as light and as dark, counted per
 * pair (docs/decisions/0008-preset-study.md). A game's seed fixes it, so a study split over any
 * number of machines gives the same counts. The setup tester in the app counts the same way.
 */
import {
  decodeSetup,
  seededRandom,
  type Pieces,
  type ResolvedRuleset,
  type Result,
} from "@apexchess/engine";
import { playGame, type Bot, type GameOutcome, type ScheduledGame } from "./selfplay";

/** Wins, draws, losses. */
export type Count = [number, number, number];

export interface StudySetup {
  id: string;
  name: string;
  /** Setup code (written for light). */
  code: string;
}

export interface StudyConfig {
  id: string;
  ruleset: { id: string; version: string };
  /** Plays both sides. */
  bot: Bot;
  seed: number;
  /** A game this long stops and counts as a draw. */
  maxPlies: number;
  /** Games per pair of setups; half with each setup as light, so it must be even. */
  gamesPerPair: number;
  setups: StudySetup[];
}

/** One pair's games, counted from setup `a`'s view (indexes into the study's setups). */
export interface PairCount {
  a: number;
  b: number;
  /** With `a` as light, and as dark. */
  light: Count;
  dark: Count;
}

export interface StudyCounts {
  pairs: PairCount[];
  games: number;
  /** Total half-moves, for the average length. */
  plies: number;
  /** Games stopped at `maxPlies`. */
  capped: number;
}

export type StudyResult = StudyConfig & StudyCounts;

export const addCounts = (x: Count, y: Count): Count => [x[0] + y[0], x[1] + y[1], x[2] + y[2]];
/** The same games from the other side's view. */
export const flipCount = ([w, d, l]: Count): Count => [l, d, w];

/** The games of a study, numbered; game i uses seed `seed + i`. */
export function studySchedule(
  setups: number,
  gamesPerPair: number,
  seed: number,
): (ScheduledGame & { pair: number })[] {
  if (gamesPerPair % 2) throw new Error("games per pair must be even: half with each side");
  const out: (ScheduledGame & { pair: number })[] = [];
  for (let g = 0; g < gamesPerPair; g++) {
    let pair = 0;
    for (let a = 0; a < setups; a++)
      for (let b = a + 1; b < setups; b++, pair++) {
        const [light, dark] = g % 2 ? [b, a] : [a, b];
        out.push({ index: out.length, light, dark, seed: seed + out.length, pair });
      }
  }
  return out;
}

/** Light's result as a count. A capped game is a draw. */
export function lightCount(r: Result): Count {
  return r.status !== "checkmate" ? [0, 1, 0] : r.winner === "light" ? [1, 0, 0] : [0, 0, 1];
}

export function emptyStudyCounts(setups: number): StudyCounts {
  const pairs: PairCount[] = [];
  for (let a = 0; a < setups; a++)
    for (let b = a + 1; b < setups; b++) pairs.push({ a, b, light: [0, 0, 0], dark: [0, 0, 0] });
  return { pairs, games: 0, plies: 0, capped: 0 };
}

/** The games of shard `shard` of `shards` (every `shards`-th game), counted. */
export function runStudyShard(
  ruleset: ResolvedRuleset,
  config: StudyConfig,
  shard: number,
  shards: number,
  onGame?: (g: ScheduledGame & GameOutcome) => void,
): StudyCounts {
  const pool: Pieces[] = config.setups.map((s) => decodeSetup(ruleset, s.code));
  const counts = emptyStudyCounts(pool.length);
  for (const s of studySchedule(pool.length, config.gamesPerPair, config.seed)) {
    if (s.index % shards !== shard) continue;
    const g = playGame(
      ruleset,
      pool[s.light]!,
      pool[s.dark]!,
      config.bot,
      seededRandom(s.seed),
      config.maxPlies,
    );
    const pair = counts.pairs[s.pair]!;
    const result = lightCount(g.result);
    if (s.light === pair.a) pair.light = addCounts(pair.light, result);
    else pair.dark = addCounts(pair.dark, flipCount(result));
    counts.games++;
    counts.plies += g.plies;
    if (g.capped) counts.capped++;
    onGame?.({ ...s, ...g });
  }
  return counts;
}

/** The study's result from all its parts. Throws unless every scheduled game was counted. */
export function mergeStudy(config: StudyConfig, parts: StudyCounts[]): StudyResult {
  const n = config.setups.length;
  const total = emptyStudyCounts(n);
  for (const part of parts) {
    if (part.pairs.length !== total.pairs.length) throw new Error("a part is from another study");
    part.pairs.forEach((p, i) => {
      const t = total.pairs[i]!;
      t.light = addCounts(t.light, p.light);
      t.dark = addCounts(t.dark, p.dark);
    });
    total.games += part.games;
    total.plies += part.plies;
    total.capped += part.capped;
  }
  const half = config.gamesPerPair / 2;
  for (const p of total.pairs)
    for (const side of [p.light, p.dark])
      if (side.reduce((x, y) => x + y, 0) !== half)
        throw new Error(
          `pair ${p.a}-${p.b} has ${side.reduce((x, y) => x + y, 0)} games on a side, not ${half}`,
        );
  return { ...config, ...total };
}

/** Setup `a`'s games against `b`, as light and as dark; undefined for a setup against itself. */
export function versus(
  study: Pick<StudyCounts, "pairs">,
  a: number,
  b: number,
): { light: Count; dark: Count } | undefined {
  for (const p of study.pairs) {
    if (p.a === a && p.b === b) return { light: p.light, dark: p.dark };
    if (p.a === b && p.b === a) return { light: flipCount(p.dark), dark: flipCount(p.light) };
  }
  return undefined;
}

/** All of setup `a`'s games in the study, as light and as dark. */
export function overall(
  study: Pick<StudyResult, "pairs" | "setups">,
  a: number,
): { light: Count; dark: Count } {
  let light: Count = [0, 0, 0];
  let dark: Count = [0, 0, 0];
  study.setups.forEach((_, b) => {
    const v = versus(study, a, b);
    if (!v) return;
    light = addCounts(light, v.light);
    dark = addCounts(dark, v.dark);
  });
  return { light, dark };
}

export interface Rate {
  n: number;
  /** Win rate with a draw as half a win, 0 to 1. */
  rate: number;
  /** 95% range (Wilson; a little wide when there are draws, and still honest with few games). */
  low: number;
  high: number;
}

/** The win rate of a count; undefined with no games. */
export function winRate([w, d, l]: Count): Rate | undefined {
  const n = w + d + l;
  if (!n) return undefined;
  const p = (w + d / 2) / n;
  const z = 1.96;
  const den = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { n, rate: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}
