import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addMove, catalog, legalMoves, newRecord, replay, resolveRuleset } from "@apexchess/engine";
import { App } from "./App";
import { saveGame } from "./savedGame";

const ruleset = resolveRuleset(catalog, "standard");
const d = ruleset.setup.default.pieces;

describe("coming back to an unfinished local game", () => {
  it("offers it on the home page, and only when there is one", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    expect(renderToStaticMarkup(<App storage={storage} />)).not.toContain("Continue your game");
    const start = newRecord(ruleset, d, d);
    const record = addMove(
      ruleset,
      start,
      legalMoves(ruleset, replay(ruleset, start).position)[0]!,
    );
    saveGame(storage, {
      opponent: "computer",
      level: "medium",
      resume: { record, setups: [d, d], game: 0 },
    });
    const html = renderToStaticMarkup(<App storage={storage} />);
    expect(html).toContain("Continue your game");
    expect(html).toContain("Against the computer (Medium)");
  });
});
