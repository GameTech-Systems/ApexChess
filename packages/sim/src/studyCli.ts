/**
 * `pnpm study`: play or merge a setup study (packages/sim/studies/<id>.json).
 *
 *   pnpm study run <id> [--group 0 --groups 1] [--jobs n] [--out dir]   play this machine's share
 *   pnpm study merge <id> [--out dir]                                   add up every part in dir
 *
 * GitHub Actions plays the shares on several machines (.github/workflows/study.yml).
 */
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  canonicalSetupId,
  catalog,
  checkSetup,
  decodeSetup,
  encodeSetup,
  resolveRuleset,
} from "@apexchess/engine";
import { mergeStudy, runStudyShard, type StudyConfig, type StudyCounts } from "./study";
import { studyMarkdown } from "./studyReport";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((a) => a !== "--"),
  allowPositionals: true,
  options: {
    group: { type: "string", default: "0" },
    groups: { type: "string", default: "1" },
    jobs: { type: "string", default: String(availableParallelism()) },
    out: { type: "string", default: "sim-out/study" },
    shard: { type: "string" },
  },
});
const [command, id] = positionals;
if (!command || !id || !/^[a-z0-9-]+$/.test(id)) throw new Error("usage: study run|merge <id>");

/** `"setups": "presets"` means every official preset, as the data holds them now. */
type StudyFile = Omit<StudyConfig, "id" | "setups" | "ruleset"> & {
  ruleset: string;
  setups: "presets" | StudyConfig["setups"];
};
const file = JSON.parse(
  readFileSync(join(root, "packages/sim/studies", `${id}.json`), "utf8"),
) as StudyFile;
const ruleset = resolveRuleset(catalog, file.ruleset);
const config: StudyConfig = {
  id,
  ruleset: { id: ruleset.id, version: ruleset.version },
  bot: file.bot,
  seed: file.seed,
  maxPlies: file.maxPlies,
  gamesPerPair: file.gamesPerPair,
  setups:
    file.setups === "presets"
      ? catalog.setups
          .filter((s) => s.status === "official")
          .map((s) => ({ id: s.id, name: s.name, code: encodeSetup(ruleset, s.pieces) }))
      : file.setups,
};
const seen = new Set<string>();
for (const s of config.setups) {
  const pieces = decodeSetup(ruleset, s.code);
  const errors = checkSetup(ruleset, "light", pieces);
  if (errors.length) throw new Error(`${s.name}: ${errors[0]!.message}`);
  const family = canonicalSetupId(ruleset, pieces);
  if (seen.has(family)) throw new Error(`${s.name} is in the study twice`);
  seen.add(family);
}

const out = resolve(root, values.out);
const jobs = Math.max(1, Number(values.jobs));
const shards = jobs * Number(values.groups);

if (values.shard !== undefined) {
  const started = Date.now();
  let games = 0;
  const counts = runStudyShard(ruleset, config, Number(values.shard), shards, () => {
    if (++games % 25 === 0)
      process.stderr.write(
        `shard ${values.shard}: ${games} games, ${Math.round((Date.now() - started) / 1000)} s\n`,
      );
  });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `part-${values.shard}.json`), JSON.stringify(counts));
} else if (command === "run") {
  await Promise.all(
    Array.from({ length: jobs }, (_, j) => {
      const shard = Number(values.group) * jobs + j;
      // Under vite-node, argv[1] is vite-node itself and the script path is not in argv.
      const child = spawn(
        process.execPath,
        [
          process.argv[1]!,
          fileURLToPath(import.meta.url),
          "--",
          ...["run", id, "--out", values.out, "--jobs", String(jobs)],
          ...["--groups", values.groups, "--shard", String(shard)],
        ],
        { stdio: "inherit" },
      );
      return new Promise<void>((done, fail) =>
        child.on("exit", (code) =>
          code === 0 ? done() : fail(new Error(`shard ${shard} exited with ${code}`)),
        ),
      );
    }),
  );
} else if (command === "merge") {
  const parts = readdirSync(out)
    .filter((f) => /^part-\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(out, f), "utf8")) as StudyCounts);
  const result = mergeStudy(config, parts);
  writeFileSync(join(out, "result.json"), JSON.stringify(result) + "\n");
  writeFileSync(join(out, "result.md"), studyMarkdown(result));
  process.stderr.write(`${result.games} games from ${parts.length} parts\n`);
} else throw new Error(`unknown command ${command}`);
