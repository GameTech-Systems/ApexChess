import { describe, expect, it } from "vitest";
import { catalog, resolveRuleset, startPosition } from "@apexchess/engine";
import { describeSetup, positionCounts, requestPrompt, studyPrompt, testPrompt } from "./aiPrompt";
import { deepStudy, presets, study } from "./presets";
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
  const text = testPrompt(ruleset, plan, rows, { depth: 2 }, study);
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

describe("the test prompt for two setups", () => {
  const one: TestPlan = { ...plan, against: [{ name: "Theirs", pieces: standard!.pieces }] };
  it("asks which of the two is stronger, not where it ranks", () => {
    const text = testPrompt(
      ruleset,
      one,
      testRows(one, [{ light: [6, 1, 3], dark: [4, 2, 4], plies: 2000 }]),
      { depth: 2 },
      study,
    );
    expect(text).toContain('is "My odd name" or "Theirs" the stronger setup');
    expect(text).not.toMatch(/which opponents|where would/i);
  });
});

describe("the test prompt for a setup against the presets", () => {
  const all: TestPlan = { ...plan, against: presets.filter((p) => p !== other) };
  const tallies = all.against.map(() => ({
    light: [6, 1, 3] as [number, number, number],
    dark: [4, 2, 4] as [number, number, number],
    plies: 2000,
  }));
  const text = testPrompt(ruleset, all, testRows(all, tallies), { depth: 2 }, study);
  it("adds the presets' own win rates, to see where the setup would rank", () => {
    expect(text).toMatch(/Outrider 63%, King's Guard 57%/);
    expect(text).toMatch(/where would "My odd name" rank/i);
  });
});

describe("the prompt that asks an AI to run the test", () => {
  const custom = [
    { name: "Mine", pieces: other!.pieces },
    { name: "A friend's", pieces: presets[2]!.pieces },
  ] as const;
  const text = requestPrompt(ruleset, custom[0], [custom[1]]);
  it("names both setups, with their squares and codes", () => {
    expect(text).toContain('"Mine"');
    expect(text).toContain('"A friend\'s"');
    expect(text).toContain("K/BN/NQB/PPPP/RPPPR/2P3");
    expect(text).toContain("K/RB/RQB/PPPP/NPPPN/2P3");
  });
  it("tells an AI that cannot run code to give no numbers", () => {
    expect(text).toMatch(/cannot run code, say so/i);
    expect(text).toMatch(/do not give any win rates/i);
  });
  it("gives counts from this game's engine to check the AI's program against", () => {
    const start = startPosition(ruleset, custom[0].pieces, custom[1].pieces);
    const counts = positionCounts(ruleset, start, 3);
    expect(counts[0]).toBeGreaterThan(10);
    expect(text).toContain(counts.map((n) => n.toLocaleString("en")).join(", then "));
    expect(text).toMatch(/^FEN [kqrbnpKQRBNP1-8/]+ w - - 0 1$/m);
  });
  it("covers every preset when none is chosen", () => {
    const against = presets.filter((p) => p !== other);
    const many = requestPrompt(ruleset, custom[0], against);
    for (const p of against) expect(many).toContain(`- ${p.name} (code `);
    expect(many).not.toMatch(/undefined|NaN/);
  });
  it("describes the rules it was written for: review RULES_TEXT when these change", () => {
    const { parameters, draws, firstToMove, version } = ruleset;
    expect({ version, parameters, draws, firstToMove }).toEqual({
      version: "1.0.0",
      parameters: { pawnFirstMove: "one", firstMoveCaptures: "allowed" },
      draws: {
        repetitions: 3,
        moveRule: 50,
        insufficientMaterial: [{ pieces: [] }, { pieces: ["knight"] }, { sameColor: "bishop" }],
      },
      firstToMove: "light",
    });
  });
});

describe("the study prompt", () => {
  it("holds every preset's rate and the full table", () => {
    const text = studyPrompt(ruleset, study, presets, deepStudy);
    for (const p of presets) expect(text.split(p.name).length).toBeGreaterThan(3);
    expect(text).toContain(`${study.games} games`);
    expect(text).toMatch(/about \d points either way/);
    expect(text).toContain(`${deepStudy.games} games`);
    expect(text).toMatch(/\| Win rate, stronger computer \|/);
    expect(text.split("| Setup | Default | Wing Rooks |")).toHaveLength(3);
    expect(text).toMatch(/stronger computer.*200 games for each pair, about 7 points either way/i);
    expect(text).not.toMatch(/undefined|NaN/);
  });
});
