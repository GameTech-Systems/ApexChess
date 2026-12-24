/**
 * Text a player can paste into any AI chat to get a plain-language readout of setup results. It
 * holds the whole question: what the game is, the setups, the table, and how far to trust it.
 */
import { chordOf, encodeSetup, type Pieces, type ResolvedRuleset } from "@apexchess/engine";
import { addCounts, overall, percent, versus, winRate, type StudyResult } from "@apexchess/sim";
import type { NamedSetup, TestPlan, TestRow } from "./setupTest";

const range = (r: { low: number; high: number }) => `${percent(r.low)} to ${percent(r.high)}`;
/** Names are typed by players: keep them on one line and out of the table's syntax. */
const plain = (name: string) => name.replace(/[\s|`]+/g, " ").trim();

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");

const GAME = `Apex Chess is a chess variant. The board is the usual 8 by 8 board turned 45 degrees, so each player looks along a long diagonal from their own corner: light's king starts on h1 and dark's on a8. A row of squares from side to side is called a chord, and straight ahead is called a ray. King, queen, rook, bishop and knight move as in chess, so bishops run along chords and rays and rooks run on the slant. Pawns step straight ahead toward the far corner, capture one square forward and to the side, and promote only on the far corner. There is no castling and no en passant.
Each player arranges their own 16 pieces before the game: the king in its corner, the next four chords full (2, 3, 4 and 5 squares; the last is the front chord), and one piece alone on the chord beyond.`;

const READING = `How to read the numbers: a win rate counts a draw as half a win, so 50% is even. The 95% range is where the true rate most likely lies; if it includes 50%, the difference could be luck.`;

const ASK = `Please keep it short and plain, for someone who knows chess but not statistics. Do not use statistics terms without explaining them. Only draw conclusions the table supports, and say when it cannot tell. Remember that these games were played by a simple computer player against itself, so they describe that player, not people. If you explain why a setup does well or badly from where its pieces stand, say that this part is your guess.`;

/** A setup in words, chord by chord from the king. */
export function describeSetup(ruleset: ResolvedRuleset, pieces: Pieces): string {
  const chords: string[][] = [];
  for (const [sq, piece] of Object.entries(pieces).sort(([a], [b]) => (a < b ? -1 : 1)))
    (chords[chordOf(ruleset.board, "light", sq)] ??= []).push(`${piece} ${sq}`);
  const { frontChord } = ruleset.setup.constraints;
  return chords
    .map((list, i) => {
      const where =
        i === 0
          ? "corner"
          : i === frontChord
            ? "front chord"
            : i > frontChord
              ? "beyond it"
              : `chord ${i}`;
      return `${where}: ${list.join(", ")}`;
    })
    .join("; ");
}

const setupLines = (ruleset: ResolvedRuleset, setups: NamedSetup[]) =>
  setups
    .map(
      (s) =>
        `- ${plain(s.name)} (code ${encodeSetup(ruleset, s.pieces)}): ${describeSetup(ruleset, s.pieces)}`,
    )
    .join("\n");

/** The prompt for a player's own test. */
export function testPrompt(
  ruleset: ResolvedRuleset,
  plan: TestPlan,
  rows: TestRow[],
  bot: { depth: number },
): string {
  const mine = plain(plan.mine.name);
  const played = plan.against.filter((s) => rows.some((r) => r.opponent === s.name));
  const games = rows.reduce((n, r) => (r.total ? n : n + r.rate.n), 0);
  return `I tested a starting setup for a chess variant by having a computer play it against other setups. Explain the results to me in plain language.

THE GAME
${GAME}

THE SETUPS (squares as light; dark's are the same, turned around the center of the board)
${setupLines(ruleset, [plan.mine, ...played])}

THE TEST
${games} games of "${mine}" against ${played.length === 1 ? `"${plain(played[0]!.name)}"` : `${played.length} other setups`}. The same computer player, looking ${bot.depth} turns ahead, played both sides. Each setup played light in about half of the games. All results are from the side of "${mine}".

${table(
  [
    "Against",
    "Games",
    "Won",
    "Drawn",
    "Lost",
    "Win rate",
    "95% range",
    "As light",
    "As dark",
    "Moves per game",
  ],
  rows.map((r) => [
    plain(r.opponent),
    String(r.rate.n),
    ...r.count.map(String),
    percent(r.rate.rate),
    range(r.rate),
    r.light ? percent(r.light.rate) : "none played",
    r.dark ? percent(r.dark.rate) : "none played",
    r.moves.toFixed(0),
  ]),
)}

${READING}

WHAT I WANT TO KNOW
1. In one or two sentences: is "${mine}" a strong setup, a weak one, or about even, and how sure can I be?
2. Which opponents is it clearly ahead of or behind, and which are too close to call?
3. Does it matter whether it plays light or dark?
4. Which part of the arrangement might explain this, and what one change would you try next?
5. Were enough games played? If not, how many more would settle it?

${ASK}`;
}

/** The prompt for the preset study's table. */
export function studyPrompt(
  ruleset: ResolvedRuleset,
  s: StudyResult,
  setups: NamedSetup[],
): string {
  const n = s.setups.length;
  const total = (c: ReturnType<typeof overall>) => winRate(addCounts(c.light, c.dark))!;
  const spread = Math.max(...s.pairs.map((p) => total(p).high - total(p).low)) / 2;
  return `Below are results for ${n} starting setups of a chess variant, from a computer playing them against each other. Explain them to me in plain language.

THE GAME
${GAME}

THE SETUPS (squares as light; dark's are the same, turned around the center of the board)
${setupLines(ruleset, setups)}

THE STUDY
${s.games} games: ${s.gamesPerPair} for each pair of setups, half with each one as light. The same computer player, looking ${s.bot.depth} turns ahead, played both sides.

Each setup against all the others:

${table(
  ["Setup", "Win rate", "95% range", "As light", "As dark"],
  s.setups.map((x, i) => {
    const o = overall(s, i);
    const r = total(o);
    return [
      x.name,
      percent(r.rate, 1),
      `${percent(r.low, 1)} to ${percent(r.high, 1)}`,
      percent(winRate(o.light)!.rate, 1),
      percent(winRate(o.dark)!.rate, 1),
    ];
  }),
)}

Each setup against each other one (the row's win rate against the column, about ${Math.ceil(100 * spread)} points either way):

${table(
  ["Setup", ...s.setups.map((x) => x.name)],
  s.setups.map((x, i) => [
    x.name,
    ...s.setups.map((_, j) => {
      const v = versus(s, i, j);
      return v ? percent(total(v).rate) : "";
    }),
  ]),
)}

${READING}

WHAT I WANT TO KNOW
1. Which setups are clearly stronger or weaker, and which are about even?
2. Are there surprises, such as a setup that beats a stronger one?
3. Does playing light or dark matter?
4. Which setups would make a fair game between two friends, and which suit a stronger player giving a weaker one a head start?

${ASK}`;
}
