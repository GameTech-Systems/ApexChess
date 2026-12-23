/** Features of a setup, driven by the ruleset's army and constraints. */
import { chordOf, parseSquare, type Pieces, type ResolvedRuleset } from "@apexchess/engine";

/**
 * Features of a setup (written for light), unchanged by its mirror image: the pieces beyond the
 * front chord and on chord 1, each piece's count on the front chord, the chord of each single
 * piece, and whether a paired piece starts on one square color.
 */
export function setupFeatures(ruleset: ResolvedRuleset, pieces: Pieces): Record<string, string> {
  const { board, army } = ruleset;
  const { cornerPiece, frontChord } = ruleset.setup.constraints;
  const placed = Object.entries(pieces).map(([sq, piece]) => ({
    sq,
    piece,
    chord: chordOf(board, "light", sq),
  }));
  const names = (list: typeof placed) =>
    list
      .map((p) => p.piece)
      .sort()
      .join("+") || "none";
  const out: Record<string, string> = {
    beyond: names(placed.filter((p) => p.chord > frontChord)),
    chord1: names(placed.filter((p) => p.chord === 1)),
  };
  for (const piece of Object.keys(army).sort()) {
    if (piece === cornerPiece) continue;
    const mine = placed.filter((p) => p.piece === piece);
    out[`front.${piece}`] = String(mine.filter((p) => p.chord === frontChord).length);
    if (army[piece] === 1) out[`chord.${piece}`] = String(mine[0]?.chord);
    if (army[piece] === 2) {
      const colors = mine.map((p) => {
        const s = parseSquare(board, p.sq);
        return (s.file + s.rank) % 2;
      });
      out[`sameColor.${piece}`] = colors[0] === colors[1] ? "yes" : "no";
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}
