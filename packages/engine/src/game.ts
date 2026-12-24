/** Check, legal moves, and results. Royal pieces, draw thresholds, and dead material come from rules data. */
import { attacks, generateMoves, moveText, type Move, type Position } from "./moves";
import type { ResolvedRuleset, Side } from "./rules";
import { parseSquare } from "./setup";

export type DrawReason = "stalemate" | "repetition" | "moveRule" | "insufficientMaterial";

export type Result =
  | { status: "ongoing" }
  | { status: "checkmate"; winner: Side }
  | { status: "draw"; reason: DrawReason };

export interface GameState {
  position: Position;
  /** Half-moves since the last capture or move by a `resetsMoveRule` piece. */
  quietPlies: number;
  /** Repetition key of every position reached, the start included. */
  history: string[];
}

const other = (side: Side): Side => (side === "light" ? "dark" : "light");

/** Whether a royal piece of `side` (default: the side to move) is attacked. */
export function inCheck(ruleset: ResolvedRuleset, pos: Position, side: Side = pos.turn): boolean {
  for (const sq in pos.squares) {
    const p = pos.squares[sq]!;
    if (p.side !== side || !ruleset.pieces.pieces[p.piece]?.royal) continue;
    if (attacks(ruleset, pos, other(side), sq)) return true;
  }
  return false;
}

/** The position after `move`; the move is not checked. */
export function makeMove(pos: Position, move: Move): Position {
  const { side, piece } = pos.squares[move.from]!;
  const moved = { side, piece: move.promotion ?? piece };
  // Built square by square: copying and then deleting leaves a slow object behind.
  const squares: Position["squares"] = {};
  for (const sq in pos.squares) if (sq !== move.from) squares[sq] = pos.squares[sq]!;
  squares[move.to] = moved;
  return {
    squares,
    turn: other(pos.turn),
    ply: pos.ply + 1,
    unmoved: pos.unmoved.filter((sq) => sq !== move.from && sq !== move.to),
  };
}

/** Pseudo-legal moves that leave no royal piece of the mover attacked. */
export function legalMoves(ruleset: ResolvedRuleset, pos: Position): Move[] {
  return generateMoves(ruleset, pos).filter((m) => !inCheck(ruleset, makeMove(pos, m), pos.turn));
}

/** Side to move and piece placement: the cheap first part of `positionKey`. */
export function placementKey(pos: Position): string {
  const pieces = Object.keys(pos.squares)
    .sort()
    .map((sq) => `${sq}:${pos.squares[sq]!.side}:${pos.squares[sq]!.piece}`);
  return [pos.turn, pieces.join(",")].join("|");
}

/**
 * Repetition key: same pieces on the same squares, same side to move, same legal moves (as in
 * FIDE 9.2.2), so unmoved pieces and first-move rules count only where they change the moves.
 * It is `placementKey(pos)`, then "|", then the sorted legal moves.
 */
export function positionKey(ruleset: ResolvedRuleset, pos: Position): string {
  const moves = legalMoves(ruleset, pos).map(moveText).sort();
  return placementKey(pos) + "|" + moves.join(",");
}

export function newGame(ruleset: ResolvedRuleset, position: Position): GameState {
  return { position, quietPlies: 0, history: [positionKey(ruleset, position)] };
}

/** Play a legal move. Throws if the game is over or the move is illegal. */
export function play(ruleset: ResolvedRuleset, game: GameState, move: Move): GameState {
  if (result(ruleset, game).status !== "ongoing") throw new Error("game is over");
  const text = moveText(move);
  const legal = legalMoves(ruleset, game.position).find((m) => moveText(m) === text);
  if (!legal) throw new Error(`illegal move ${text}`);
  const position = makeMove(game.position, legal);
  const resets = legal.captured || ruleset.pieces.pieces[legal.piece]?.resetsMoveRule;
  return {
    position,
    quietPlies: resets ? 0 : game.quietPlies + 1,
    history: [...game.history, positionKey(ruleset, position)],
  };
}

/** Non-royal pieces left match one of the ruleset's insufficient-material cases. */
export function insufficientMaterial(ruleset: ResolvedRuleset, pos: Position): boolean {
  const dead = ruleset.draws.insufficientMaterial;
  // Most positions hold a piece no such case allows: answer those without collecting anything.
  for (const sq in pos.squares) {
    const { piece } = pos.squares[sq]!;
    if (ruleset.pieces.pieces[piece]?.royal) continue;
    if (!dead.some((d) => ("pieces" in d ? d.pieces.includes(piece) : d.sameColor === piece)))
      return false;
  }
  const rest = Object.entries(pos.squares).filter(
    ([, p]) => !ruleset.pieces.pieces[p.piece]?.royal,
  );
  const pieces = rest.map(([, p]) => p.piece).sort();
  const color = (sq: string) => {
    const { file, rank } = parseSquare(ruleset.board, sq);
    return (file + rank) % 2;
  };
  return dead.some((d) =>
    "pieces" in d
      ? pieces.join() === [...d.pieces].sort().join()
      : rest.every(([, p]) => p.piece === d.sameColor) &&
        new Set(rest.map(([sq]) => color(sq))).size <= 1,
  );
}

/** Checkmate, or a draw by D8 (agreement comes from the players). Draws are automatic. */
export function result(ruleset: ResolvedRuleset, game: GameState): Result {
  const pos = game.position;
  if (!legalMoves(ruleset, pos).length) {
    return inCheck(ruleset, pos)
      ? { status: "checkmate", winner: other(pos.turn) }
      : { status: "draw", reason: "stalemate" };
  }
  const { draws } = ruleset;
  if (insufficientMaterial(ruleset, pos)) return { status: "draw", reason: "insufficientMaterial" };
  const key = game.history.at(-1);
  if (game.history.filter((k) => k === key).length >= draws.repetitions)
    return { status: "draw", reason: "repetition" };
  if (game.quietPlies >= 2 * draws.moveRule) return { status: "draw", reason: "moveRule" };
  return { status: "ongoing" };
}
