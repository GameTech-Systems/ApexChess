/** A setup study as Markdown: overall win rates, then every setup against every other. */
import { addCounts, overall, versus, winRate, type Count, type StudyResult } from "./study";

export const percent = (x: number, digits = 0) => `${(100 * x).toFixed(digits)}%`;
const total = (c: { light: Count; dark: Count }) => addCounts(c.light, c.dark);

export function studyMarkdown(s: StudyResult): string {
  const n = s.setups.length;
  const order = s.setups
    .map((setup, i) => ({ ...setup, i, sum: overall(s, i) }))
    .sort((a, b) => winRate(total(b.sum))!.rate - winRate(total(a.sum))!.rate);
  const light = order.reduce<Count>((sum, x) => addCounts(sum, x.sum.light), [0, 0, 0]);
  const rate = (c: Count) => percent(winRate(c)!.rate, 1);
  return [
    `# Setup study: ${s.id}`,
    "",
    `Ruleset \`${s.ruleset.id}@${s.ruleset.version}\` · computer depth ${s.bot.depth}, node cap ${s.bot.maxNodes}, on both sides · seed ${s.seed} · ${s.games} games, ${s.gamesPerPair} per pair, half with each setup as light · ${(s.plies / s.games / 2).toFixed(0)} moves per game on average · ${s.capped} stopped at ${s.maxPlies} half-moves and counted as draws.`,
    "",
    `Win rate counts a draw as half a win. Light's win rate over all games: ${rate(light)}. Results describe this computer player, not people.`,
    "",
    "Setup | Code | Games | W | D | L | Win rate | 95% range | As light | As dark",
    "---|---|---|---|---|---|---|---|---|---",
    ...order.map((x) => {
      const t = total(x.sum);
      const r = winRate(t)!;
      return `${x.name} | \`${x.code}\` | ${r.n} | ${t.join(" | ")} | ${percent(r.rate, 1)} | ${percent(r.low, 1)} to ${percent(r.high, 1)} | ${rate(x.sum.light)} | ${rate(x.sum.dark)}`;
    }),
    "",
    "## Each against each",
    "",
    "The row's win rate against the column.",
    "",
    `Setup | ${order.map((x) => x.name).join(" | ")}`,
    `---|${Array(n).fill("---").join("|")}`,
    ...order.map(
      (x) =>
        `${x.name} | ${order.map((y) => (x.i === y.i ? "" : rate(total(versus(s, x.i, y.i)!)))).join(" | ")}`,
    ),
    "",
  ].join("\n");
}
