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
import { clearGame, loadGame, saveGame, type SavedGame } from "./savedGame";

const ruleset = resolveRuleset(catalog, "standard");
const d = ruleset.setup.default.pieces;
const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};
function game(moves = 3): SavedGame {
  let record: GameRecord = newRecord(ruleset, d, d);
  for (let i = 0; i < moves; i++)
    record = addMove(ruleset, record, legalMoves(ruleset, replay(ruleset, record).position)[0]!);
  return { opponent: "computer", level: "easy", resume: { record, setups: [d, d], game: 1 } };
}

describe("the unfinished game kept on this device", () => {
  it("comes back as it was, and goes when cleared", () => {
    const store = memory();
    expect(loadGame(store, ruleset)).toBeUndefined();
    expect(saveGame(store, game())).toBe(true);
    expect(loadGame(store, ruleset)).toEqual(game());
    clearGame(store);
    expect(loadGame(store, ruleset)).toBeUndefined();
  });

  it("reads damage, an illegal move, or another ruleset version as none", () => {
    const store = memory();
    const g = game();
    const put = (x: unknown) => store.setItem("apexchess.game.v1", JSON.stringify(x));
    const withRecord = (r: Partial<GameRecord>) => ({
      ...g,
      resume: { ...g.resume, record: { ...g.resume.record, ...r } },
    });
    for (const bad of [
      "x",
      {},
      { ...g, opponent: "online" },
      { ...g, level: "impossible" },
      { ...g, resume: { ...g.resume, game: -1 } },
      { ...g, resume: { ...g.resume, setups: [d] } },
      withRecord({ moves: ["a1-a8"] }),
      withRecord({ ruleset: { id: "standard", version: "0.1.0" } }),
    ]) {
      put(bad);
      expect(loadGame(store, ruleset), JSON.stringify(bad).slice(0, 60)).toBeUndefined();
    }
  });

  it("says when the browser refuses to keep it", () => {
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(saveGame(blocked, game())).toBe(false);
    expect(() => clearGame(blocked)).not.toThrow();
  });
});
