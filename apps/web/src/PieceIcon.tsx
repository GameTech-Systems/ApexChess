import {
  mdiChessBishop,
  mdiChessKing,
  mdiChessKnight,
  mdiChessPawn,
  mdiChessQueen,
  mdiChessRook,
} from "@mdi/js";

/** Third-party chess figures (Material Design Icons, Apache-2.0), drawn in a 24 by 24 box. */
const FIGURES: Record<string, string> = {
  king: mdiChessKing,
  queen: mdiChessQueen,
  rook: mdiChessRook,
  bishop: mdiChessBishop,
  knight: mdiChessKnight,
  pawn: mdiChessPawn,
};

const LETTERS: Record<string, string> = { knight: "N" };
const letter = (piece: string) => LETTERS[piece] ?? piece.charAt(0).toUpperCase();

/** Board units per icon unit: the figure stays inside the turned square. */
const SCALE = 1.36 / 24;

/** How pieces are drawn: figures, or a letter in a disc. */
export type PieceStyle = "figures" | "letters";

/** A piece centered on (x, y). A piece with no figure, from a future piece set, gets its letter. */
export function PieceIcon({
  piece,
  x,
  y,
  look = "figures",
}: {
  piece: string;
  x: number;
  y: number;
  look?: PieceStyle;
}) {
  const figure = look === "figures" ? FIGURES[piece] : undefined;
  if (figure)
    return (
      <path d={figure} transform={`translate(${x} ${y}) scale(${SCALE}) translate(-12 -12)`} />
    );
  return (
    <>
      <circle cx={x} cy={y} r={0.62} />
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central">
        {letter(piece)}
      </text>
    </>
  );
}
