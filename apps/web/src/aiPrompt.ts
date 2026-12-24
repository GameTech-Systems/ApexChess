/**
 * Text a player can paste into any AI chat: to get a plain-language readout of setup results, or to
 * have the AI play the test games itself. Each prompt holds the whole question, because the AI
 * knows nothing about this game.
 */
import {
  chordOf,
  encodeSetup,
  legalMoves,
  makeMove,
  squareName,
  startPosition,
  type Pieces,
  type PlacedPiece,
  type Position,
  type ResolvedRuleset,
} from "@apexchess/engine";
import { addCounts, overall, percent, versus, winRate, type StudyResult } from "@apexchess/sim";
import { clearMargin, type NamedSetup, type TestPlan, type TestRow } from "./setupTest";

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

/** The presets' overall win rates in the study, best first: "Outrider 63%, Wing Rooks 54%". */
function presetRanking(s: StudyResult): string {
  return s.setups
    .map((x, i) => {
      const { light, dark } = overall(s, i);
      return { name: x.name, rate: winRate(addCounts(light, dark))!.rate };
    })
    .sort((a, b) => b.rate - a.rate)
    .map((x) => `${x.name} ${percent(x.rate)}`)
    .join(", ");
}

/** The prompt that explains a player's own test. */
export function testPrompt(
  ruleset: ResolvedRuleset,
  plan: TestPlan,
  rows: TestRow[],
  bot: { depth: number },
  study: StudyResult,
): string {
  const mine = plain(plan.mine.name);
  const played = plan.against.filter((s) => rows.some((r) => r.opponent === s.name));
  const games = rows.reduce((n, r) => (r.total ? n : n + r.rate.n), 0);
  const [only] = played.length === 1 ? played : [];
  const ranking = only
    ? ""
    : `

For comparison, the presets' own win rates against each other, from ${study.games} games by the same computer player: ${presetRanking(study)}. Compare them with the "All together" row.`;
  const questions = only
    ? [
        `In one or two sentences: is "${mine}" or "${plain(only.name)}" the stronger setup, or are they about even, and how sure can I be?`,
        `Does it matter which of them plays light?`,
        `Which part of the two arrangements might explain this, and what one change to "${mine}" would you try next?`,
        `Were enough games played? If not, how many more would settle it?`,
      ]
    : [
        `In one or two sentences: is "${mine}" a strong setup, a weak one, or about even, and how sure can I be?`,
        `Which opponents is it clearly ahead of or behind, and which are too close to call?`,
        `Where would "${mine}" rank among the presets?`,
        `Does it matter whether it plays light or dark?`,
        `Which part of the arrangement might explain this, and what one change would you try next?`,
        `Were enough games played? If not, how many more would settle it?`,
      ];
  return `I tested a starting setup for a chess variant by having a computer play it against other setups. Explain the results to me in plain language.

THE GAME
${GAME}

THE SETUPS (squares as light; dark's are the same, turned around the center of the board)
${setupLines(ruleset, [plan.mine, ...played])}

THE TEST
${games} games of "${mine}" against ${only ? `"${plain(only.name)}"` : `${played.length} other setups`}. The same computer player, looking ${bot.depth} turns ahead, played both sides. Each setup played light in about half of the games. All results are from the side of "${mine}".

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
)}${ranking}

${READING}

WHAT I WANT TO KNOW
${questions.map((q, i) => `${i + 1}. ${q}`).join("\n")}

${ASK}`;
}

/** The rules in enough detail to program them. Written for ruleset 1.0.0; a test fails when they change. */
const RULES_TEXT = `Squares have their ordinary chess names, files a to h and ranks 1 to 8. The turned board changes how it looks, not how squares are named.
- Light moves first. Light's king starts on h1 and dark's on a8.
- King, queen, rook, bishop and knight move and capture exactly as in standard chess. There is no castling and no en passant.
- A light pawn moves one square diagonally toward a8, one file left and one rank up (h5 to g6), and only onto an empty square. It captures one square to the left or one square up (from h5: g5 or h6), never on the square diagonally ahead. It has no two-square first move.
- On file a or rank 8 that diagonal leaves the board. There a light pawn moves one square along the edge toward a8 (a5 to a6, e8 to d8), and that same square is also the only one it can capture on.
- Dark's pawns are the same, turned around: one file right and one rank down (a4 to b3), capturing one square right or one square down (from a4: b4 or a3), and on file h or rank 1 moving and capturing along the edge toward h1.
- A pawn gives check only to a king on a square it could capture on.
- A pawn is promoted only on the far corner, a8 for light and h1 for dark, to a queen, rook, bishop or knight. It stays a pawn on every other square, including the rest of the far edges.
- Check, checkmate and pinned pieces work as in standard chess.
- The game is a draw at once by stalemate, when the same position with the same side to move comes up for the third time, after 50 moves by each side in a row without a capture or a pawn move, or when only these are left: two kings; two kings and one knight; or two kings and any number of bishops that all stand on one color.`;

/** A made-up position with pawns on the far edges, promotions, and a king just ahead of a pawn. */
const CHECK_POSITION: Position["squares"] = Object.fromEntries(
  [
    ["light", { e3: "king", c2: "rook", f4: "bishop", g1: "knight" }, ["a5", "b7", "e8", "h5"]],
    ["dark", { g6: "king", f7: "rook", a6: "bishop" }, ["d1", "g2", "h4"]],
  ].flatMap(([side, pieces, pawns]) =>
    [
      ...Object.entries(pieces as Pieces),
      ...(pawns as string[]).map((sq): [string, string] => [sq, "pawn"]),
    ].map(([sq, piece]): [string, PlacedPiece] => [
      sq,
      { side: side as PlacedPiece["side"], piece },
    ]),
  ),
);

/** Move sequences of 1, 2, ... `depth` half-moves from a position: the usual check of a rules program. */
export function positionCounts(ruleset: ResolvedRuleset, pos: Position, depth: number): number[] {
  const counts = Array<number>(depth).fill(0);
  const walk = (at: Position, ply: number) => {
    const moves = legalMoves(ruleset, at);
    counts[ply]! += moves.length;
    if (ply + 1 < depth) for (const m of moves) walk(makeMove(at, m), ply + 1);
  };
  walk(pos, 0);
  return counts;
}

/** The position in FEN, the notation chess programs read; light is White. */
export function fen(ruleset: ResolvedRuleset, pos: Position): string {
  const { files, ranks } = ruleset.board;
  const rows = Array.from({ length: ranks }, (_, i) => {
    const rank = ranks - 1 - i;
    return Array.from({ length: files }, (_, file) => {
      const p = pos.squares[squareName({ file, rank })];
      if (!p) return " ";
      const { letter } = ruleset.pieces.pieces[p.piece]!;
      return p.side === "light" ? letter : letter.toLowerCase();
    })
      .join("")
      .replace(/ +/g, (gap) => String(gap.length));
  });
  return `${rows.join("/")} ${pos.turn === "light" ? "w" : "b"} - - 0 1`;
}

/** The prompt that asks an AI to play the test itself: for a chat that can run code. */
export function requestPrompt(
  ruleset: ResolvedRuleset,
  tested: NamedSetup,
  against: NamedSetup[],
): string {
  const mine = plain(tested.name);
  const [first] = against;
  const one = against.length === 1;
  const others = one ? `"${plain(first!.name)}"` : `${against.length} other setups`;
  const games = one ? 200 : 40;
  const check = (pos: Position) =>
    `FEN ${fen(ruleset, pos)}
${positionCounts(ruleset, pos, 3)
  .map((n) => n.toLocaleString("en"))
  .join(", then ")}`;
  return `Test a starting setup for a chess variant: write a program that plays "${mine}" against ${others}, run it, and tell me in plain language how the setup did.

BEFORE YOU START
If you cannot run code, say so in your first sentence and do not give any win rates, game counts or results. Made-up numbers are worse than none. You may then compare the setups by eye, as long as you call it a guess. If you can run code, report only numbers that your program printed.

THE GAME
Apex Chess is played on the usual 8 by 8 board turned 45 degrees, so each player looks along the long diagonal from their own corner. Each player arranges their own 16 pieces before the game.

THE RULES IN FULL
${RULES_TEXT}

THE SETUPS
These are the squares when the setup plays light. When it plays dark, turn the board halfway around: file a becomes h, b becomes g and so on, and rank 1 becomes 8, 2 becomes 7 and so on (h1 becomes a8, f3 becomes c6).
${setupLines(ruleset, [tested, ...against])}

CHECK YOUR PROGRAM FIRST
Count the move sequences of 1, 2 and 3 half-moves from these two positions (light is White, light to move). If a count differs, a rule is programmed wrongly: fix it before you play any games.
"${mine}" as light against "${plain(first!.name)}" as dark:
${check(startPosition(ruleset, tested.pieces, first!.pieces))}
Pawns on the edges and promotion:
${check({ squares: CHECK_POSITION, turn: "light", ply: 2, unmoved: [] })}

THE TEST
- Use the same computer player for both sides. A simple one is enough: look 2 half-moves ahead or more, follow captures to their end, and count material (queen 9, rook 5, bishop 3, knight 3, pawn 1, a little more for a pawn near its promotion corner).
- Make the games differ: for the first 8 half-moves, pick at random among the moves that score within a fifth of a pawn of the best one.
- Play at least ${games} games${one ? "" : " against each setup"}, with "${mine}" as light in half of them. Stop a game after 400 half-moves and count it as a draw. If time runs short, play fewer games and tell me how many.
- If you can download from GitHub, you can use the game's own rules and computer player instead of writing them: https://github.com/GameTech-Systems/ApexChess (packages/engine and packages/sim).

WHAT TO TELL ME
1. In one or two sentences: ${one ? `is "${mine}" or ${others} the stronger setup, or are they about even` : `is "${mine}" a strong setup, a weak one, or about even`}, and how sure can I be?
2. A table with these columns: Against, Games, Won, Drawn, Lost, Win rate, 95% range, As light, As dark. All of it from the side of "${mine}". A win rate counts a draw as half a win.
3. ${one ? "Does it matter which of them plays light?" : "Which setups is it clearly ahead of or behind, and which are too close to call?"}
4. Which part of the arrangement might explain this, and what one change would you try next?
5. Whether both counts matched, how far ahead the player looked, and whether more games are needed.

${ASK}`;
}

/** The prompt for the preset study's table. */
export function studyPrompt(
  ruleset: ResolvedRuleset,
  s: StudyResult,
  setups: NamedSetup[],
  deeper: StudyResult,
): string {
  const n = s.setups.length;
  const deepIndex = s.setups.map((x) => deeper.setups.findIndex((d) => d.code === x.code));
  const total = (c: ReturnType<typeof overall>) => winRate(addCounts(c.light, c.dark))!;
  const pairs = (
    r: StudyResult,
  ) => `${r.gamesPerPair} games for each pair, about ${Math.round(clearMargin(r.gamesPerPair))} points either way:

${table(
  ["Setup", ...r.setups.map((x) => x.name)],
  r.setups.map((x, i) => [
    x.name,
    ...r.setups.map((_, j) => {
      const v = versus(r, i, j);
      return v ? percent(total(v).rate) : "";
    }),
  ]),
)}`;
  return `Below are results for ${n} starting setups of a chess variant, from a computer playing them against each other. Explain them to me in plain language.

THE GAME
${GAME}

THE SETUPS (squares as light; dark's are the same, turned around the center of the board)
${setupLines(ruleset, setups)}

THE STUDY
${s.games} games: ${s.gamesPerPair} for each pair of setups, half with each one as light. The same computer player, looking ${s.bot.depth} turns ahead, played both sides. A stronger computer player, looking ${deeper.bot.depth} turns ahead, then repeated it with ${deeper.games} games, so its rates are less exact.

Each setup against all the others:

${table(
  ["Setup", "Win rate", "95% range", "As light", "As dark", "Win rate, stronger computer"],
  s.setups.map((x, i) => {
    const o = overall(s, i);
    const r = total(o);
    const d = deepIndex[i]!;
    return [
      x.name,
      percent(r.rate, 1),
      `${percent(r.low, 1)} to ${percent(r.high, 1)}`,
      percent(winRate(o.light)!.rate, 1),
      percent(winRate(o.dark)!.rate, 1),
      d < 0 ? "not played" : percent(total(overall(deeper, d)).rate, 1),
    ];
  }),
)}

Each setup against each other one, in the two tables below: the row's win rate against the column.

The first computer player, ${pairs(s)}

The stronger computer player, ${pairs(deeper)}

${READING}

WHAT I WANT TO KNOW
1. Which setups are clearly stronger or weaker, and which are about even?
2. Which setups do better or worse when the computer is stronger, and are there other surprises, such as a setup that beats a stronger one?
3. Does playing light or dark matter?
4. Which setups would make a fair game between two friends, and which suit a stronger player giving a weaker one a head start?

${ASK}`;
}
