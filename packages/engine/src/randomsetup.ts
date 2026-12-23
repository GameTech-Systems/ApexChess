/** Random Player's Choice setups, driven by the ruleset's army and setup constraints. */
import type { Random } from "./ai";
import type { ResolvedRuleset } from "./rules";
import { checkSetup, chordOf, type Pieces } from "./setup";
import { setupArea } from "./setupcode";

function shuffle<T>(items: T[], random: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * A random setup (written for light) the ruleset accepts: the corner piece on the corner, a random
 * feasible count of pieces beyond the front chord, and the rest of the army shuffled onto the squares.
 */
export function randomSetup(ruleset: ResolvedRuleset, random: Random): Pieces {
  const { board, army } = ruleset;
  const { cornerPiece, frontChord, beyondFrontChord } = ruleset.setup.constraints;
  const corner = board.sides.light.corner;
  const chord = (sq: string) => chordOf(board, "light", sq);
  const area = setupArea(ruleset);
  const home = area.filter((sq) => sq !== corner && chord(sq) <= frontChord);
  const beyond = area.filter((sq) => beyondFrontChord.chords.includes(chord(sq)));
  const rest: string[] = [];
  for (const [piece, n] of Object.entries(army))
    for (let i = piece === cornerPiece ? 1 : 0; i < n; i++) rest.push(piece);
  const counts: number[] = [];
  for (let k = 0; k <= Math.min(beyondFrontChord.maxPieces, beyond.length, rest.length); k++)
    if (rest.length - k <= home.length) counts.push(k);
  if (!counts.length || army[cornerPiece] === undefined)
    throw new Error("the setup constraints leave no legal arrangement");
  const k = counts[Math.floor(random() * counts.length)]!;
  const squares = [
    ...shuffle(home, random).slice(0, rest.length - k),
    ...shuffle(beyond, random).slice(0, k),
  ];
  const pieces: Pieces = { [corner]: cornerPiece };
  shuffle(rest, random).forEach((piece, i) => (pieces[squares[i]!] = piece));
  const errors = checkSetup(ruleset, "light", pieces);
  if (errors.length) throw new Error(`random setup is illegal: ${errors[0]!.message}`);
  return pieces;
}
