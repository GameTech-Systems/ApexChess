import {
  legalMoves,
  moveText,
  play,
  replay,
  type GameRecord,
  type GameState,
  type Move,
  type ResolvedRuleset,
  type Side,
} from "@apexchess/engine";
import { follow } from "@apexchess/online";
import { sideName } from "./ending";

/**
 * The record with a move added, as the engine's `addMove` gives it. The position is worked out from
 * the last one instead of from the start, so a long game stays as quick as a short one.
 */
export function advance(ruleset: ResolvedRuleset, record: GameRecord, move: Move): GameRecord {
  follow(ruleset, record);
  const next = { ...record, moves: [...record.moves, moveText(move)] };
  follow(ruleset, next, record); // throws on an illegal move
  return next;
}

/** The game before the first move and after each one, so stepping through it replays nothing. */
export function gameStates(ruleset: ResolvedRuleset, record: GameRecord): GameState[] {
  const states = [replay(ruleset, { ...record, moves: [] })];
  for (const text of record.moves) {
    const game = states.at(-1)!;
    const move = legalMoves(ruleset, game.position).find((m) => moveText(m) === text);
    if (!move) throw new Error(`illegal move ${text} in record`);
    states.push(play(ruleset, game, move));
  }
  return states;
}

/** Move text is `e2-e4`, `e2xe4` for a capture, with `=queen` after a promotion. */
export const isCapture = (text: string | undefined) => text?.[2] === "x";

export const moveSquares = (text: string | undefined) =>
  text ? [text.slice(0, 2), text.slice(3, 5)] : undefined;

/** A move for the status line and screen readers: "e2 takes e4". */
export function moveWords(text: string): string {
  const [squares, piece] = text.split("=") as [string, string?];
  const words = `${squares.slice(0, 2)} ${isCapture(text) ? "takes" : "to"} ${squares.slice(3)}`;
  return piece ? `${words}, becoming a ${piece}` : words;
}

/** "Light: e2 to e4.", or nothing before the first move. */
export function lastMoveText(moves: readonly string[], first: Side): string {
  const last = moves.at(-1);
  if (!last) return "";
  const second: Side = first === "light" ? "dark" : "light";
  return `${sideName(moves.length % 2 ? first : second)}: ${moveWords(last)}.`;
}
