import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { catalog, mirrorSetup, randomSetup, resolveRuleset, seededRandom } from "@apexchess/engine";
import { presets } from "./presets";
import { Setups, TestTable, testChoices, testOpponents, timeLeft } from "./Setups";
import { testRows } from "./setupTest";

const ruleset = resolveRuleset(catalog, "standard");
const store = { getItem: () => null, setItem: () => undefined };
const own = { name: "Mine", pieces: randomSetup(ruleset, seededRandom(3)) };

describe("Setups page", () => {
  const html = renderToStaticMarkup(
    <Setups ruleset={ruleset} store={store} onClose={() => {}} onPlay={() => {}} />,
  );
  it("shows every preset with its win rate, and against the default", () => {
    const cards = html.slice(html.indexOf("preset-cards"), html.indexOf("versus-title"));
    for (const p of presets) expect(cards).toContain(`<h3>${p.name.replace("'", "&#x27;")}</h3>`);
    expect(cards.match(/Win rate/g)).toHaveLength(presets.length);
    expect(cards.match(/Against the default/g)).toHaveLength(presets.length - 1);
  });
  it("shows every preset against every other", () => {
    const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
    expect(table.match(/<td/g)).toHaveLength(presets.length ** 2);
    expect(table.match(/class="self"/g)).toHaveLength(presets.length);
  });
  it("offers the test and both ways to use the prompt", () => {
    expect(html).toContain("Start the test");
    expect(html).toContain("Copy AI prompt");
    expect(html).toContain("See the prompt");
  });
  it("opens the test on a setup sent from the builder", () => {
    const sent = renderToStaticMarkup(
      <Setups
        ruleset={ruleset}
        store={store}
        initial={own.pieces}
        onClose={() => {}}
        onPlay={() => {}}
      />,
    );
    expect(sent).toContain("Starting squares: Your setup");
  });
});

describe("test opponents", () => {
  const choices = testChoices([own]);
  it("are every preset but the tested one", () => {
    const names = testOpponents(ruleset, presets[1]!.pieces, choices, "all").map((s) => s.name);
    expect(names).toEqual(presets.filter((_, i) => i !== 1).map((p) => p.name));
  });
  it("can be one setup, and never the tested one or its mirror image", () => {
    expect(testOpponents(ruleset, own.pieces, choices, "default")).toHaveLength(1);
    const mirrored = mirrorSetup(ruleset.board, "light", presets[0]!.pieces);
    expect(testOpponents(ruleset, mirrored, choices, "default")).toEqual([]);
  });
});

describe("test results", () => {
  it("show the counts, the rate, its range and a plain result", () => {
    const rows = testRows({ mine: own, against: [presets[0]!], games: 100 }, [
      { light: [40, 4, 6], dark: [35, 5, 10], plies: 9000 },
    ]);
    const html = renderToStaticMarkup(<TestTable rows={rows} />);
    expect(html).toContain("Clearly ahead");
    expect(html).toContain("<td>75</td><td>9</td><td>16</td>");
  });
  it("say how long is left once a few games are in", () => {
    expect(timeLeft(2, 100, 1000)).toBeUndefined();
    expect(timeLeft(10, 100, 10_000)).toBe("about 2 minutes left");
    expect(timeLeft(90, 100, 9000)).toBe("less than a minute left");
    expect(timeLeft(100, 100, 9000)).toBeUndefined();
  });
});
