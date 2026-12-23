import type { Ending, Result, Side } from "@apexchess/engine";
import type { End } from "@apexchess/online";

type DrawEnd = Extract<End, { status: "draw" }>;

const DRAWS: Partial<Record<DrawEnd["reason"], string>> = {
  moveRule: "the fifty-move rule",
  insufficientMaterial: "insufficient material",
  repetition: "threefold repetition",
};

export function drawText({ reason }: DrawEnd): string {
  if (reason === "time" || reason === "abandoned")
    return `Draw: ${reason === "time" ? "time ran out" : "a player left"}, but the other side could not checkmate.`;
  return `Draw by ${DRAWS[reason] ?? reason}.`;
}

export const sideName = (side: Side) => (side === "light" ? "Light" : "Dark");

const LOST = { resigned: "resigned", time: "ran out of time", abandoned: "left the game" };

/** How a game ended, naming the sides: for one screen, the replay, and shared games. */
export function outcomeText(end: End | Result): string {
  if (end.status === "ongoing" || end.status === "noShow") return "";
  if (end.status === "draw") return drawText(end);
  const wins = `${sideName(end.winner)} wins.`;
  if (end.status === "checkmate") return `Checkmate. ${wins}`;
  return `${sideName(end.winner === "light" ? "dark" : "light")} ${LOST[end.status]}. ${wins}`;
}

/** The part of an ending that the moves do not show, to keep with a saved or shared game. */
export function offBoard(end: End | undefined): Ending | undefined {
  if (!end) return undefined;
  if (end.status === "resigned" || end.status === "time" || end.status === "abandoned") return end;
  if (
    end.status === "draw" &&
    (end.reason === "agreement" || end.reason === "time" || end.reason === "abandoned")
  )
    return { status: "draw", reason: end.reason };
  return undefined;
}
