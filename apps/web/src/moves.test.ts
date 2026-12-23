import { describe, expect, it } from "vitest";
import {
  addMove,
  catalog,
  legalMoves,
  newRecord,
  replay,
  resolveRuleset,
  type GameRecord,
} from "@apexchess/engine";
import { advance, gameStates, isCapture, lastMoveText, moveWords } from "./moves";

const ruleset = resolveRuleset(catalog, "standard");
const d = ruleset.setup.default.pieces;

function played(n: number): GameRecord {
  let rec = newRecord(ruleset, d, d);
  for (let i = 0; i < n; i++) {
    const moves = legalMoves(ruleset, replay(ruleset, rec).position);
    rec = addMove(ruleset, rec, moves[(i * 7) % moves.length]!);
  }
  return rec;
}

describe("playing on from a record", () => {
  it("adds a move exactly as a full replay would", () => {
    const rec = played(6);
    const move = legalMoves(ruleset, replay(ruleset, rec).position)[0]!;
    expect(advance(ruleset, rec, move)).toEqual(addMove(ruleset, rec, move));
  });
  it("refuses an illegal move", () => {
    expect(() => advance(ruleset, played(0), { from: "a1", to: "a8" } as never)).toThrow();
  });
  it("gives the state after every move, the same as replaying each one", () => {
    const rec = played(8);
    const states = gameStates(ruleset, rec);
    expect(states).toHaveLength(9);
    states.forEach((state, n) =>
      expect(state).toEqual(replay(ruleset, { ...rec, moves: rec.moves.slice(0, n) })),
    );
  });
});

describe("move words", () => {
  it("knows a capture by the move itself, not by how many pieces are left", () => {
    expect(isCapture("e2xe4")).toBe(true);
    expect(isCapture("b8xa8=queen")).toBe(true);
    expect(isCapture("e2-e4")).toBe(false);
    expect(isCapture(undefined)).toBe(false);
  });
  it("says a move aloud", () => {
    expect(moveWords("e2-e4")).toBe("e2 to e4");
    expect(moveWords("e2xe4")).toBe("e2 takes e4");
    expect(moveWords("b8-a8=queen")).toBe("b8 to a8, becoming a queen");
  });
  it("names the last mover, whichever side moves first", () => {
    expect(lastMoveText([], "light")).toBe("");
    expect(lastMoveText(["e2-e4"], "light")).toBe("Light: e2 to e4.");
    expect(lastMoveText(["e2-e4", "d7xe4"], "light")).toBe("Dark: d7 takes e4.");
    expect(lastMoveText(["e2-e4"], "dark")).toBe("Dark: e2 to e4.");
  });
});
