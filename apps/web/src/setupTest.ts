/**
 * Test a setup against others on this device: the computer plays both sides, many games at once in
 * Web Workers, with the same strength and counting as the preset study, so results compare.
 */
import {
  decodeSetup,
  encodeSetup,
  seededRandom,
  type Pieces,
  type ResolvedRuleset,
} from "@apexchess/engine";
import {
  addCounts,
  flipCount,
  lightCount,
  playGame,
  winRate,
  type Bot,
  type Count,
  type Rate,
} from "@apexchess/sim";

export interface NamedSetup {
  name: string;
  pieces: Pieces;
}

export interface TestPlan {
  mine: NamedSetup;
  against: NamedSetup[];
  /** Games against each opponent, half with each side. */
  games: number;
}

/** Games against each opponent, from quick to thorough. */
export const TEST_SIZES = [20, 100, 400] as const;

/** One opponent's games so far, from the tested setup's view. */
export interface TestTally {
  light: Count;
  dark: Count;
  /** Half-moves played, for the average length. */
  plies: number;
}

export interface TestGame {
  opponent: number;
  /** The tested setup plays light. */
  asLight: boolean;
  seed: number;
}

/** What a worker plays: plain data, so it survives structured cloning. */
export interface GameRequest {
  ruleset: ResolvedRuleset;
  light: string;
  dark: string;
  bot: Bot;
  maxPlies: number;
  seed: number;
}
export interface GameReply {
  /** Light's result. */
  count: Count;
  plies: number;
}

/** Every game of a test. Sides and opponents alternate, so a test stopped early is still even. */
export function testGames(opponents: number, games: number, seed: number): TestGame[] {
  const out: TestGame[] = [];
  for (let g = 0; g < games; g++)
    for (let opponent = 0; opponent < opponents; opponent++)
      out.push({ opponent, asLight: g % 2 === 0, seed: (seed + out.length) >>> 0 });
  return out;
}

export function playRequest(r: GameRequest): GameReply {
  const g = playGame(
    r.ruleset,
    decodeSetup(r.ruleset, r.light),
    decodeSetup(r.ruleset, r.dark),
    r.bot,
    seededRandom(r.seed),
    r.maxPlies,
  );
  return { count: lightCount(g.result), plies: g.plies };
}

export const emptyTally = (): TestTally => ({ light: [0, 0, 0], dark: [0, 0, 0], plies: 0 });

export function addGame(tally: TestTally, game: TestGame, reply: GameReply): TestTally {
  return {
    light: game.asLight ? addCounts(tally.light, reply.count) : tally.light,
    dark: game.asLight ? tally.dark : addCounts(tally.dark, flipCount(reply.count)),
    plies: tally.plies + reply.plies,
  };
}

export type Verdict = "ahead" | "behind" | "close";
/** Ahead or behind only when the whole 95% range is on that side of 50%. */
export function verdictOf(r: Rate): Verdict {
  return r.low > 0.5 ? "ahead" : r.high < 0.5 ? "behind" : "close";
}

/** How many points from 50% a win rate over this many games must be for `verdictOf` to call it. */
export function clearMargin(games: number): number {
  const z = 1.96;
  return (100 * z) / (2 * Math.sqrt(games + z * z));
}

export interface TestRow {
  opponent: string;
  count: Count;
  rate: Rate;
  light?: Rate;
  dark?: Rate;
  /** Average game length in moves (both sides moving is one). */
  moves: number;
  verdict: Verdict;
  /** The last row, which adds up the others. */
  total?: boolean;
}

function rowOf(opponent: string, t: TestTally): TestRow | undefined {
  const count = addCounts(t.light, t.dark);
  const rate = winRate(count);
  if (!rate) return undefined;
  return {
    opponent,
    count,
    rate,
    light: winRate(t.light),
    dark: winRate(t.dark),
    moves: t.plies / rate.n / 2,
    verdict: verdictOf(rate),
  };
}

/**
 * The results table: a row per opponent with a finished game and, with several, a last row that
 * adds them up (what a preset's overall win rate compares with).
 */
export function testRows(plan: TestPlan, tallies: TestTally[]): TestRow[] {
  const rows = plan.against.flatMap(({ name }, i) => rowOf(name, tallies[i]!) ?? []);
  if (rows.length < 2) return rows;
  const all = tallies.reduce((x, y) => ({
    light: addCounts(x.light, y.light),
    dark: addCounts(x.dark, y.dark),
    plies: x.plies + y.plies,
  }));
  return [...rows, { ...rowOf("All together", all)!, total: true }];
}

/** Workers for a test: all cores but one, so the page stays quick. */
export function workerCount(cores: number | undefined, games: number): number {
  return Math.max(1, Math.min((cores ?? 2) - 1, 8, games));
}

export interface TestCallbacks {
  onGame: (game: TestGame, reply: GameReply) => void;
  onDone: () => void;
  /** The browser cannot run games in the background. */
  onFail: () => void;
}

/** Play the plan's games in Web Workers. Returns a function that stops it. */
export function runTest(
  ruleset: ResolvedRuleset,
  plan: TestPlan,
  how: { bot: Bot; maxPlies: number; seed: number },
  { onGame, onDone, onFail }: TestCallbacks,
  newWorker: () => Worker = () =>
    new Worker(new URL("./setupTest.worker.ts", import.meta.url), { type: "module" }),
  cores: number | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator.hardwareConcurrency,
): () => void {
  const games = testGames(plan.against.length, plan.games, how.seed);
  const mine = encodeSetup(ruleset, plan.mine.pieces);
  const theirs = plan.against.map((s) => encodeSetup(ruleset, s.pieces));
  const workers: Worker[] = [];
  let next = 0;
  let done = 0;
  let over = false;
  const stop = () => {
    over = true;
    for (const w of workers) w.terminate();
  };
  const fail = (why: unknown) => {
    if (over) return;
    console.error("Setup test: a worker failed.", why);
    stop();
    onFail();
  };
  const give = (w: Worker) => {
    const game = games[next++];
    if (!game) return w.terminate();
    const other = theirs[game.opponent]!;
    const request: GameRequest = {
      ruleset,
      light: game.asLight ? mine : other,
      dark: game.asLight ? other : mine,
      bot: how.bot,
      maxPlies: how.maxPlies,
      seed: game.seed,
    };
    w.onmessage = (e: MessageEvent<GameReply>) => {
      if (over) return;
      onGame(game, e.data);
      if (++done === games.length) {
        stop();
        onDone();
      } else give(w);
    };
    w.postMessage(request);
  };
  try {
    for (let i = 0; i < workerCount(cores, games.length); i++) {
      const w = newWorker();
      workers.push(w);
      w.onerror = fail;
      w.onmessageerror = fail;
      give(w);
    }
  } catch (error) {
    fail(error);
  }
  return stop;
}
