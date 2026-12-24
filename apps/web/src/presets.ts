/** The presets the app offers, and how each did in the setup study (docs/decisions/0008-preset-study.md). */
import {
  canonicalSetupId,
  catalog,
  encodeSetup,
  type Pieces,
  type ResolvedRuleset,
} from "@apexchess/engine";
import { addCounts, overall, versus, winRate, type Rate, type StudyResult } from "@apexchess/sim";
import presetStudy from "../../../packages/sim/studies/results/presets.json";
import presetDeepStudy from "../../../packages/sim/studies/results/presets-deep.json";

export interface Preset {
  id: string;
  name: string;
  description?: string;
  pieces: Pieces;
}

export const presets: Preset[] = catalog.setups
  .filter((s) => s.status === "official")
  .map(({ id, name, description, pieces }) => ({
    id,
    name,
    pieces,
    ...(description && { description }),
  }));

export const study = presetStudy as unknown as StudyResult;
/** The same study, smaller, by a computer that looks one half-move further ahead. */
export const deepStudy = presetDeepStudy as unknown as StudyResult;

/** The preset's place in the study, or -1 if it was not in it or has changed since. */
function studyIndex(s: StudyResult, ruleset: ResolvedRuleset, preset: Preset): number {
  const code = encodeSetup(ruleset, preset.pieces);
  return s.setups.findIndex((x) => x.id === preset.id && x.code === code);
}

/** A preset's win rate over all its study games. */
export function presetRate(
  ruleset: ResolvedRuleset,
  preset: Preset,
  s: StudyResult = study,
): Rate | undefined {
  const i = studyIndex(s, ruleset, preset);
  if (i < 0) return undefined;
  const { light, dark } = overall(s, i);
  return winRate(addCounts(light, dark));
}

/** A preset's win rate against another; undefined against itself. */
export function presetVersus(
  ruleset: ResolvedRuleset,
  a: Preset,
  b: Preset,
  s: StudyResult = study,
): Rate | undefined {
  const v = versus(s, studyIndex(s, ruleset, a), studyIndex(s, ruleset, b));
  return v && winRate(addCounts(v.light, v.dark));
}

/** The name of the preset with this setup id, if any. */
export function presetNameById(ruleset: ResolvedRuleset, id: string): string | undefined {
  return presets.find((p) => canonicalSetupId(ruleset, p.pieces) === id)?.name;
}

/** The name of the preset these pieces are (or mirror), if any. */
export function presetName(ruleset: ResolvedRuleset, pieces: Pieces): string | undefined {
  return presetNameById(ruleset, canonicalSetupId(ruleset, pieces));
}
