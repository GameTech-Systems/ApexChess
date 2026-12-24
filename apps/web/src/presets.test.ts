import { describe, expect, it } from "vitest";
import {
  canonicalSetupId,
  catalog,
  checkSetup,
  encodeSetup,
  mirrorSetup,
  parseSquare,
  resolveRuleset,
} from "@apexchess/engine";
import { deepStudy, presetName, presetRate, presets, presetVersus, study } from "./presets";

const ruleset = resolveRuleset(catalog, "standard");

describe("presets", () => {
  it("start with the default and are legal, distinct setups", () => {
    expect(presets[0]!.pieces).toEqual(ruleset.setup.default.pieces);
    for (const p of presets) expect(checkSetup(ruleset, "light", p.pieces), p.name).toEqual([]);
    expect(new Set(presets.map((p) => canonicalSetupId(ruleset, p.pieces))).size).toBe(
      presets.length,
    );
    expect(new Set(presets.map((p) => p.name)).size).toBe(presets.length);
  });
  it("have a bishop on each color (owner's rule, decisions 0008)", () => {
    for (const p of presets) {
      const colors = Object.entries(p.pieces)
        .filter(([, piece]) => piece === "bishop")
        .map(([sq]) => {
          const s = parseSquare(ruleset.board, sq);
          return (s.file + s.rank) % 2;
        });
      expect(new Set(colors).size, p.name).toBe(2);
    }
  });
  it("other than the default say what is distinctive about them", () => {
    for (const p of presets.slice(1)) expect(p.description, p.name).toBeTruthy();
  });
  it("are named from their pieces, mirrored or not", () => {
    const p = presets[1]!;
    expect(presetName(ruleset, p.pieces)).toBe(p.name);
    expect(presetName(ruleset, mirrorSetup(ruleset.board, "light", p.pieces))).toBe(p.name);
    expect(presetName(ruleset, { ...p.pieces, h1: "queen", g2: "king" })).toBeUndefined();
  });
});

describe("the preset study", () => {
  it("covers every preset as it stands: rerun it when one changes", () => {
    expect(study.ruleset).toEqual({ id: ruleset.id, version: ruleset.version });
    expect(study.setups.map((s) => [s.id, s.code])).toEqual(
      presets.map((p) => [p.id, encodeSetup(ruleset, p.pieces)]),
    );
    const n = presets.length;
    expect(study.games).toBe(((n * (n - 1)) / 2) * study.gamesPerPair);
  });
  it("was repeated by a computer that looks further ahead", () => {
    expect(deepStudy.bot.depth).toBeGreaterThan(study.bot.depth);
    expect(deepStudy.setups).toEqual(study.setups);
  });
  it("gives rates that add up, overall and for each pair", () => {
    const rates = presets.map((p) => presetRate(ruleset, p)!.rate);
    expect(rates.reduce((x, y) => x + y)).toBeCloseTo(presets.length / 2);
    const [a, b] = presets;
    expect(presetVersus(ruleset, a!, b!)!.rate + presetVersus(ruleset, b!, a!)!.rate).toBeCloseTo(
      1,
    );
    expect(presetVersus(ruleset, a!, a!)).toBeUndefined();
  });
  it("has no rate for a preset that was not in it", () => {
    const changed = { ...presets[1]!, pieces: presets[2]!.pieces };
    expect(presetRate(ruleset, changed)).toBeUndefined();
  });
});
