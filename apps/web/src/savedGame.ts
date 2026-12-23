import { replay, result, type Pieces, type ResolvedRuleset } from "@apexchess/engine";
import { levels, type Level } from "./computer";
import type { Resume } from "./playOn";
import type { KeyValueStore } from "./savedSetups";

/** The unfinished game against the computer or on one screen, kept so a reload or Back cannot lose it. */
export interface SavedGame {
  opponent: "computer" | "hotseat";
  level: Level;
  resume: Resume;
}

const KEY = "apexchess.game.v1";

/** False if the browser refuses, so the game can warn that leaving loses it. */
export function saveGame(store: KeyValueStore, game: SavedGame): boolean {
  try {
    store.setItem(KEY, JSON.stringify(game));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(store: KeyValueStore): void {
  try {
    store.setItem(KEY, "");
  } catch {
    // Storage blocked: nothing was kept.
  }
}

const isSetup = (v: unknown): v is Pieces => typeof v === "object" && v !== null;

/** The kept game, if it is whole, unfinished, and of the ruleset version now in play. */
export function loadGame(store: KeyValueStore, ruleset: ResolvedRuleset): SavedGame | undefined {
  try {
    const g = JSON.parse(store.getItem(KEY) || "null") as SavedGame | null;
    if (!g || (g.opponent !== "computer" && g.opponent !== "hotseat")) return undefined;
    if (!Object.hasOwn(levels, g.level)) return undefined;
    const { record, setups, game } = g.resume;
    if (!Number.isInteger(game) || game < 0) return undefined;
    if (setups.length !== 2 || !setups.every(isSetup)) return undefined;
    if (record.ruleset.id !== ruleset.id || record.ruleset.version !== ruleset.version)
      return undefined;
    // Throws on an illegal move or setup.
    if (result(ruleset, replay(ruleset, record)).status !== "ongoing") return undefined;
    return { opponent: g.opponent, level: g.level, resume: { record, setups, game } };
  } catch {
    return undefined;
  }
}
