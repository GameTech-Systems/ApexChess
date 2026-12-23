/**
 * PGN text for a game record. Moves are written as the record keeps them (`e2-e4`, `e2xe4`,
 * `e7-e8=queen`), so import needs no board. Tag names are the provisional D25 default: `Variant`,
 * `Ruleset` ("<id> <version>"), `LightSetup` and `DarkSetup` (setup codes), plus `Result`. A game
 * that ended off the board (resignation, time, agreement) also gets the standard `Termination` tag.
 */
import { result } from "./game";
import { catalog } from "./catalog";
import type { GameRecord } from "./record";
import { replay } from "./record";
import { resolveRuleset, type ResolvedRuleset, type Side } from "./rules";
import { decodeSetup, encodeSetup } from "./setupcode";

export const PGN_VARIANT = "Apex Chess";

/** How a game ended when its moves alone do not show it. Checkmate and drawn positions do. */
export type Ending =
  | { status: "resigned" | "time" | "abandoned"; winner: Side }
  | { status: "draw"; reason: "agreement" | "time" | "abandoned" };

/** Values of the PGN standard's Termination tag. */
const TERMINATION = { time: "time forfeit", abandoned: "abandoned", other: "normal" } as const;

const winToken = (winner: Side) => (winner === "light" ? "1-0" : "0-1");

/** The Result, and the Termination when the ending is not on the board. The board comes first. */
function outcome(ruleset: ResolvedRuleset, record: GameRecord, ending?: Ending) {
  const res = result(ruleset, replay(ruleset, record));
  if (res.status === "checkmate") return { token: winToken(res.winner) };
  if (res.status === "draw") return { token: "1/2-1/2" };
  if (!ending) return { token: "*" };
  const why = ending.status === "draw" ? ending.reason : ending.status;
  return {
    token: ending.status === "draw" ? "1/2-1/2" : winToken(ending.winner),
    termination: why === "time" || why === "abandoned" ? TERMINATION[why] : TERMINATION.other,
  };
}

/** The ending that `outcome` wrote: a result on a board where play could go on. */
function readEnding(token?: string, termination?: string): Ending | undefined {
  const off =
    termination === TERMINATION.time
      ? "time"
      : termination === TERMINATION.abandoned
        ? "abandoned"
        : undefined;
  if (token === "1/2-1/2") return { status: "draw", reason: off ?? "agreement" };
  if (token === "1-0" || token === "0-1")
    return { status: off ?? "resigned", winner: token === "1-0" ? "light" : "dark" };
  return undefined;
}

/**
 * `ruleset` must be the one the record names. Throws if the record does not replay under it.
 * `ending` says how the game ended off the board; it is ignored if the moves already end the game.
 */
export function toPgn(ruleset: ResolvedRuleset, record: GameRecord, ending?: Ending): string {
  const { token, termination } = outcome(ruleset, record, ending);
  const tags: [string, string][] = [
    ["Variant", PGN_VARIANT],
    ["Ruleset", `${record.ruleset.id} ${record.ruleset.version}`],
    ["LightSetup", encodeSetup(ruleset, record.setups.light)],
    ["DarkSetup", encodeSetup(ruleset, record.setups.dark)],
    ["Result", token],
  ];
  if (termination) tags.push(["Termination", termination]);
  const plies: string[] = [];
  const offset = ruleset.firstToMove === "dark" ? 1 : 0;
  record.moves.forEach((move, i) => {
    const k = i + offset;
    if (k % 2 === 0) plies.push(`${k / 2 + 1}. ${move}`);
    else plies.push(i === 0 ? `${(k - 1) / 2 + 1}... ${move}` : move);
  });
  const body = [...plies, token].join(" ");
  return tags.map(([name, value]) => `[${name} "${value}"]`).join("\n") + "\n\n" + body + "\n";
}

/** The record alone; see `parsePgnGame`. */
export const parsePgn = (ruleset: ResolvedRuleset, text: string): GameRecord =>
  parsePgnGame(ruleset, text).record;

/**
 * The record a PGN from `toPgn` holds, and how it ended if not on the board. `ruleset` reads the setup codes and must be the id and
 * version the tags name. Throws on a missing tag, a different ruleset version, or an illegal move.
 */
export function parsePgnGame(
  ruleset: ResolvedRuleset,
  text: string,
): { record: GameRecord; ending?: Ending } {
  const tags = new Map<string, string>();
  for (const m of text.matchAll(/^\[(\w+) "([^"]*)"\]\s*$/gm)) tags.set(m[1]!, m[2]!);
  const need = (name: string): string => {
    const value = tags.get(name);
    if (value === undefined) throw new Error(`PGN has no ${name} tag`);
    return value;
  };
  if (need("Variant") !== PGN_VARIANT) throw new Error("not an Apex Chess PGN");
  const [id, version] = need("Ruleset").split(" ");
  if (!id || !version) throw new Error("bad Ruleset tag");
  if (id !== ruleset.id || version !== ruleset.version)
    throw new Error(
      `PGN is for ${id}@${version}, not ${ruleset.id}@${ruleset.version} (version mismatch)`,
    );
  const moves = text
    .replace(/^\[.*\]\s*$/gm, "")
    .split(/\s+/)
    .filter((t) => t && !/^\d+\.(\.\.)?$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  const record: GameRecord = {
    ruleset: { id, version },
    setups: {
      light: decodeSetup(ruleset, need("LightSetup")),
      dark: decodeSetup(ruleset, need("DarkSetup")),
    },
    moves,
  };
  const over = result(ruleset, replay(ruleset, record)).status !== "ongoing"; // throws on an illegal move
  const ending = over ? undefined : readEnding(tags.get("Result"), tags.get("Termination"));
  return { record, ...(ending && { ending }) };
}

/** Parse under the catalog's own copy of the ruleset the PGN names. */
export function parsePgnFromCatalog(text: string): {
  record: GameRecord;
  ruleset: ResolvedRuleset;
} {
  const m = /^\[Ruleset "(\S+) (\S+)"\]/m.exec(text);
  if (!m) throw new Error("PGN has no Ruleset tag");
  const ruleset = resolveRuleset(catalog, m[1]!, m[2]!);
  return { record: parsePgn(ruleset, text), ruleset };
}
