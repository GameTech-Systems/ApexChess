import { describe, expect, it } from "vitest";
import { offBoard, outcomeText } from "./ending";

describe("how a game ended, for anyone reading it", () => {
  it("says every ending in plain words, starting with a capital", () => {
    expect(outcomeText({ status: "checkmate", winner: "dark" })).toBe("Checkmate. Dark wins.");
    expect(outcomeText({ status: "resigned", winner: "dark" })).toBe("Light resigned. Dark wins.");
    expect(outcomeText({ status: "time", winner: "light" })).toBe(
      "Dark ran out of time. Light wins.",
    );
    expect(outcomeText({ status: "abandoned", winner: "light" })).toBe(
      "Dark left the game. Light wins.",
    );
    expect(outcomeText({ status: "draw", reason: "moveRule" })).toBe(
      "Draw by the fifty-move rule.",
    );
    expect(outcomeText({ status: "draw", reason: "insufficientMaterial" })).toBe(
      "Draw by insufficient material.",
    );
    expect(outcomeText({ status: "draw", reason: "repetition" })).toBe(
      "Draw by threefold repetition.",
    );
    expect(outcomeText({ status: "draw", reason: "time" })).toContain("time ran out");
    expect(outcomeText({ status: "ongoing" })).toBe("");
  });

  it("keeps only the endings a replay cannot see on the board", () => {
    expect(offBoard({ status: "resigned", winner: "dark" })).toEqual({
      status: "resigned",
      winner: "dark",
    });
    expect(offBoard({ status: "draw", reason: "agreement" })).toEqual({
      status: "draw",
      reason: "agreement",
    });
    expect(offBoard({ status: "checkmate", winner: "dark" })).toBeUndefined();
    expect(offBoard({ status: "draw", reason: "stalemate" })).toBeUndefined();
    expect(offBoard({ status: "noShow" })).toBeUndefined();
    expect(offBoard(undefined)).toBeUndefined();
  });
});
