import { describe, expect, it } from "vitest";
import { catalog, resolveRuleset } from "@apexchess/engine";
import { describeSetup, studyPrompt, testPrompt } from "./aiPrompt";
import { presets, study } from "./presets";
import { testRows, type TestPlan } from "./setupTest";

const ruleset = resolveRuleset(catalog, "standard");
const [standard, other] = presets;
const plan: TestPlan = {
  mine: { name: "My | odd\nname", pieces: other!.pieces },
  against: [standard!, presets[2]!],
  games: 20,
};
const rows = testRows(plan, [
  { light: [6, 1, 3], dark: [4, 2, 4], plies: 2000 },
  { light: [0, 0, 0], dark: [0, 0, 0], plies: 0 },
]);

describe("describeSetup", () => {
  it("lists the pieces chord by chord from the king", () => {
    expect(describeSetup(ruleset, standard!.pieces)).toBe(
      "corner: king h1; chord 1: bishop g1, rook h2; chord 2: rook f1, queen g2, bishop h3; chord 3: pawn e1, pawn f2, pawn g3, pawn h4; front chord: pawn d1, pawn e2, knight f3, pawn g4, pawn h5; beyond it: knight h6",
    );
  });
});

describe("the test prompt", () => {
  const text = testPrompt(ruleset, plan, rows, { depth: 2 });
  it("holds the game, both setups, and the table", () => {
    expect(text).toContain("turned 45 degrees");
    expect(text).toContain("K/BR/RQB/PPPP/PPNPP/5N");
    expect(text).toContain("| Default | 20 | 10 | 3 | 7 | 57% | 36% to 76% | 65% | 50% | 50 |");
    expect(text).toContain("20 games");
    expect(text).toMatch(/plain language/);
    expect(text).toMatch(/not people/);
  });
  it("keeps a typed name on one line and out of the table's syntax", () => {
    expect(text).toContain('"My odd name"');
  });
  it("leaves out opponents without games", () => {
    expect(text).not.toContain(presets[2]!.name);
  });
});

describe("the study prompt", () => {
  it("holds every preset's rate and the full table", () => {
    const text = studyPrompt(ruleset, study, presets);
    for (const p of presets) expect(text.split(p.name).length).toBeGreaterThan(3);
    expect(text).toContain(`${study.games} games`);
    expect(text).toMatch(/about \d points either way/);
    expect(text).not.toMatch(/undefined|NaN/);
  });
});
