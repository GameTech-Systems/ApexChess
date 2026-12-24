/** Pseudo-legal moves from movement data, board data, and resolved parameters. No castling, no en passant. */
import type { Board, Movement, ResolvedRuleset, Side } from "./rules";
import { parseSquare, placeSetup, squareName, type Pieces, type Square } from "./setup";

export interface PlacedPiece {
  side: Side;
  piece: string;
}

export interface Position {
  squares: Record<string, PlacedPiece>;
  turn: Side;
  /** Half-moves played since the start; plies 0 and 1 are each side's first move. */
  ply: number;
  /** Squares whose piece has not moved yet. */
  unmoved: string[];
}

export interface Move {
  from: string;
  to: string;
  piece: string;
  captured?: string;
  promotion?: string;
}

/** Both setups (written for light) placed for their sides, first side to move, nothing moved. */
export function startPosition(ruleset: ResolvedRuleset, light: Pieces, dark: Pieces): Position {
  const squares: Position["squares"] = {};
  for (const [side, setup] of [
    ["light", light],
    ["dark", dark],
  ] as const) {
    for (const [sq, piece] of Object.entries(placeSetup(ruleset.board, side, setup)))
      squares[sq] = { side, piece };
  }
  return { squares, turn: ruleset.firstToMove, ply: 0, unmoved: Object.keys(squares) };
}

/** "h5-g6", "e4xd4", "b7-a8=queen". */
export function moveText(m: Move): string {
  return m.from + (m.captured ? "x" : "-") + m.to + (m.promotion ? "=" + m.promotion : "");
}

function onFarEdge(board: Board, side: Side, sq: Square): boolean {
  return board.sides[side].farEdges.some((e) =>
    "file" in e ? sq.file === e.file.charCodeAt(0) - 97 : sq.rank === e.rank - 1,
  );
}

function applies(m: Movement, edge: boolean, unmoved: boolean, params: Record<string, string>) {
  if (m.onFarEdge !== undefined && m.onFarEdge !== edge) return false;
  if (m.firstMove && !unmoved) return false;
  return Object.entries(m.when ?? {}).every(([k, v]) => params[k] === v);
}

/** One direction of one movement entry from a square: the squares it passes on an empty board, nearest first. */
interface Line {
  movement: Movement;
  squares: string[];
}

interface Lines {
  lines: Line[];
  /** Every square a capture-capable line passes: what the piece could attack on an empty board. */
  attacks: Set<string>;
}

/** Lines by piece, then square. */
type LineTable = Record<string, Record<string, Lines>>;

/** Lines per ruleset, side, and whether the piece has moved; worked out on first use. */
const lineCache = new WeakMap<
  ResolvedRuleset,
  Record<Side, { moved: LineTable; unmoved: LineTable }>
>();

function linesFrom(
  ruleset: ResolvedRuleset,
  { side, piece }: PlacedPiece,
  from: string,
  unmoved: boolean,
): Lines {
  let cache = lineCache.get(ruleset);
  if (!cache) {
    cache = { light: { moved: {}, unmoved: {} }, dark: { moved: {}, unmoved: {} } };
    lineCache.set(ruleset, cache);
  }
  const table = unmoved ? cache[side].unmoved : cache[side].moved;
  const bySquare = (table[piece] ??= {});
  const hit = bySquare[from];
  if (hit) return hit;
  const { board, parameters } = ruleset;
  const rules = ruleset.pieces.pieces[piece];
  if (!rules) throw new Error(`piece ${piece} has no movement data`);
  const flip = board.sides[side].mirror === "rotate180" ? -1 : 1;
  const at = parseSquare(board, from);
  const edge = onFarEdge(board, side, at);
  const lines: Line[] = [];
  for (const m of rules.moves) {
    if (!applies(m, edge, unmoved, parameters)) continue;
    for (const [df, dr] of m.steps) {
      const squares: string[] = [];
      for (let n = 1; n <= (m.range ?? Infinity); n++) {
        const file = at.file + df * flip * n;
        const rank = at.rank + dr * flip * n;
        if (file < 0 || rank < 0 || file >= board.files || rank >= board.ranks) break;
        squares.push(squareName({ file, rank }));
      }
      if (squares.length) lines.push({ movement: m, squares });
    }
  }
  const attacks = new Set(
    lines.filter((l) => l.movement.mode !== "move").flatMap((l) => l.squares),
  );
  return (bySquare[from] = { lines, attacks });
}

/** Every pseudo-legal move for the side to move (own-king safety is not checked). */
export function generateMoves(ruleset: ResolvedRuleset, pos: Position): Move[] {
  const side = pos.turn;
  const { promotionSquares } = ruleset.board.sides[side];
  // D7: with firstMoveCaptures "forbidden", neither side captures on its first move.
  const captures = !(ruleset.parameters.firstMoveCaptures === "forbidden" && pos.ply < 2);
  const moves: Move[] = [];

  for (const from in pos.squares) {
    const placed = pos.squares[from]!;
    if (placed.side !== side) continue;
    const { piece } = placed;
    const promotesTo = ruleset.pieces.pieces[piece]?.promotesTo;
    // Two movement entries can reach the same square; the move counts once.
    const seen = new Set<string>();
    const add = (to: string, captured?: string) => {
      if (seen.has(to)) return;
      seen.add(to);
      const promos = promotesTo && promotionSquares.includes(to) ? promotesTo : [];
      for (const promotion of promos.length ? promos : [undefined]) {
        const m: Move = { from, to, piece };
        if (captured) m.captured = captured;
        if (promotion) m.promotion = promotion;
        moves.push(m);
      }
    };
    for (const { movement, squares } of linesFrom(ruleset, placed, from, pos.unmoved.includes(from))
      .lines) {
      for (const to of squares) {
        const target = pos.squares[to];
        if (!target) {
          if (movement.mode !== "capture") add(to);
          continue;
        }
        if (target.side !== side && movement.mode !== "move" && captures) add(to, target.piece);
        break;
      }
    }
  }
  return moves;
}

/**
 * Squares the pieces of `by` attack: every square a capture-capable entry reaches, occupied or not.
 * D7 does not apply: under firstMoveCaptures "forbidden", attacks still give check (owner, 2026-10-21).
 */
export function attackedSquares(ruleset: ResolvedRuleset, pos: Position, by: Side): Set<string> {
  const attacked = new Set<string>();
  for (const from in pos.squares) {
    const placed = pos.squares[from]!;
    if (placed.side !== by) continue;
    for (const { movement, squares } of linesFrom(ruleset, placed, from, pos.unmoved.includes(from))
      .lines) {
      if (movement.mode === "move") continue;
      for (const to of squares) {
        attacked.add(to);
        if (pos.squares[to]) break;
      }
    }
  }
  return attacked;
}

/** Whether the pieces of `by` attack `square`: the same answer as `attackedSquares`, sooner. */
export function attacks(
  ruleset: ResolvedRuleset,
  pos: Position,
  by: Side,
  square: string,
): boolean {
  for (const from in pos.squares) {
    const placed = pos.squares[from]!;
    if (placed.side !== by) continue;
    const reach = linesFrom(ruleset, placed, from, pos.unmoved.includes(from));
    if (!reach.attacks.has(square)) continue;
    for (const { movement, squares } of reach.lines) {
      if (movement.mode === "move") continue;
      for (const to of squares) {
        if (to === square) return true;
        if (pos.squares[to]) break;
      }
    }
  }
  return false;
}
