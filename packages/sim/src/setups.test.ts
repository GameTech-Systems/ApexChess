import { catalog, mirrorSetup, randomSetup, resolveRuleset, seededRandom } from "@apexchess/engine";
import { describe, expect, it } from "vitest";
import { setupFeatures } from "./setups";

const ruleset = resolveRuleset(catalog, "standard");
const { board } = ruleset;

describe("setupFeatures", () => {
  it("describes the default setup", () => {
    expect(setupFeatures(ruleset, ruleset.setup.default.pieces)).toEqual({
      beyond: "knight",
      chord1: "bishop+rook",
      "chord.queen": "2",
      "front.bishop": "0",
      "front.knight": "1",
      "front.pawn": "4",
      "front.queen": "0",
      "front.rook": "0",
      "sameColor.bishop": "no",
      "sameColor.knight": "no",
      "sameColor.rook": "no",
    });
  });

  it("gives a setup and its mirror image the same features", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const pieces = randomSetup(ruleset, seededRandom(seed));
      expect(setupFeatures(ruleset, mirrorSetup(board, "light", pieces))).toEqual(
        setupFeatures(ruleset, pieces),
      );
    }
  });

  it("detects same-color bishops", () => {
    const pieces = { ...ruleset.setup.default.pieces, g1: "rook", h2: "bishop" };
    expect(setupFeatures(ruleset, pieces)["sameColor.bishop"]).toBe("no");
    const same = { ...ruleset.setup.default.pieces, g1: "queen", g2: "bishop" };
    expect(setupFeatures(ruleset, same)["sameColor.bishop"]).toBe("yes");
    expect(setupFeatures(ruleset, same)["chord.queen"]).toBe("1");
  });
});
