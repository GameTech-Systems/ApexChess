/** The rules data shipped in `rules/`. Add each new file here; `pnpm validate:rules` checks it against its schema. */
import parameters from "../../../rules/parameters.json";
import standardBoard0 from "../../../rules/boards/standard-0.1.0.json";
import standardBoard1 from "../../../rules/boards/standard-1.0.0.json";
import standardPieces0 from "../../../rules/pieces/standard-0.1.0.json";
import standardPieces1 from "../../../rules/pieces/standard-1.0.0.json";
import standardRuleset0 from "../../../rules/rulesets/standard-0.1.0.json";
import standardRuleset1 from "../../../rules/rulesets/standard-1.0.0.json";
import defaultSetup from "../../../rules/setups/default.json";
import wingRooks from "../../../rules/setups/wing-rooks.json";
import wingKnights from "../../../rules/setups/wing-knights.json";
import bishopScout from "../../../rules/setups/bishop-scout.json";
import twinRooks from "../../../rules/setups/twin-rooks.json";
import outrider from "../../../rules/setups/outrider.json";
import siege from "../../../rules/setups/siege.json";
import kingsGuard from "../../../rules/setups/kings-guard.json";
import farRook from "../../../rules/setups/far-rook.json";
import type { Board, PieceSet, RulesCatalog, Ruleset, Setup } from "./rules";

/**
 * Oldest first: `resolveRuleset` without a version takes the last match, so the live version of each
 * ruleset id comes last. Retired versions stay so recorded games still replay and count (D21).
 */
export const catalog: RulesCatalog = {
  parameters: parameters.parameters as RulesCatalog["parameters"],
  boards: [standardBoard0 as Board, standardBoard1 as Board],
  pieces: [standardPieces0 as unknown as PieceSet, standardPieces1 as unknown as PieceSet],
  // The default first, then the presets in the order the app lists them.
  setups: [
    defaultSetup,
    wingRooks,
    wingKnights,
    bishopScout,
    twinRooks,
    outrider,
    siege,
    kingsGuard,
    farRook,
  ] as Setup[],
  rulesets: [standardRuleset0 as Ruleset, standardRuleset1 as Ruleset],
};
