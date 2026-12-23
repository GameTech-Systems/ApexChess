import { describe, expect, it } from "vitest";
import { seededRandom } from "./ai";
import { catalog } from "./catalog";
import { randomSetup } from "./randomsetup";
import { resolveRuleset, type ResolvedRuleset } from "./rules";
import { checkSetup, chordOf } from "./setup";
import { canonicalSetupId } from "./setupcode";

const ruleset = resolveRuleset(catalog, "standard");
const { board } = ruleset;
const { frontChord } = ruleset.setup.constraints;

function withConstraints(c: Partial<ResolvedRuleset["setup"]["constraints"]>): ResolvedRuleset {
  return {
    ...ruleset,
    setup: { ...ruleset.setup, constraints: { ...ruleset.setup.constraints, ...c } },
  };
}

describe("randomSetup", () => {
  it("draws setups the ruleset accepts, with the constrained number beyond the front chord", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const pieces = randomSetup(ruleset, seededRandom(seed));
      expect(checkSetup(ruleset, "light", pieces)).toEqual([]);
      const beyond = Object.keys(pieces).filter((sq) => chordOf(board, "light", sq) > frontChord);
      expect(beyond).toHaveLength(ruleset.setup.constraints.beyondFrontChord.maxPieces);
    }
  });

  it("is deterministic per seed and varies across seeds", () => {
    expect(randomSetup(ruleset, seededRandom(7))).toEqual(randomSetup(ruleset, seededRandom(7)));
    const ids = new Set(
      Array.from({ length: 20 }, (_, i) =>
        canonicalSetupId(ruleset, randomSetup(ruleset, seededRandom(i))),
      ),
    );
    expect(ids.size).toBeGreaterThan(15);
  });

  it("puts every non-corner piece beyond the front chord at some seed", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const pieces = randomSetup(ruleset, seededRandom(seed));
      for (const [sq, piece] of Object.entries(pieces))
        if (chordOf(board, "light", sq) > frontChord) seen.add(piece);
    }
    expect([...seen].sort()).toEqual(["bishop", "knight", "pawn", "queen", "rook"]);
  });

  it("throws when the constraints leave no legal arrangement", () => {
    expect(() =>
      randomSetup(
        withConstraints({ beyondFrontChord: { chords: [5], maxPieces: 0 } }),
        seededRandom(1),
      ),
    ).toThrow(/no legal arrangement/);
    expect(() => randomSetup(withConstraints({ frontChord: 3 }), seededRandom(1))).toThrow(
      /no legal arrangement/,
    );
  });
});
