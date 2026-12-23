import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  addMove,
  catalog,
  legalMoves,
  newRecord,
  replay,
  resolveRuleset,
  startPosition,
} from "@apexchess/engine";
import { App, Game } from "./App";
import { Board } from "./Board";
import { resumeFrom } from "./playOn";

const ruleset = resolveRuleset(catalog, "standard");
const setup = ruleset.setup.default.pieces;
const position = startPosition(ruleset, setup, setup);
const props = { board: ruleset.board, position, view: "light" as const, pieceSet: ruleset.pieces };

describe("Board highlights", () => {
  it("marks the selected square, targets, last move and check", () => {
    const html = renderToStaticMarkup(
      <Board
        {...props}
        selected="h1"
        targets={new Set(["g2", "e4"])}
        lastMove={["h1", "g2"]}
        checked="a8"
      />,
    );
    expect(html.match(/mark-selected/g)).toHaveLength(1);
    expect(html).toContain('data-target="g2"');
    expect(html).toContain("mark-capture");
    expect(html).toContain("mark-target");
    expect(html.match(/mark-last/g)).toHaveLength(2);
    expect(html.match(/mark-check/g)).toHaveLength(1);
  });

  it("draws no marks by default", () => {
    expect(renderToStaticMarkup(<Board {...props} />)).not.toMatch(/mark-/);
  });
});

describe("Board pieces", () => {
  const pieces = Object.keys(position.squares).length;
  it("draws a figure for every piece, all six kinds different", () => {
    const html = renderToStaticMarkup(<Board {...props} coordinates={false} />);
    const figures = [...html.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
    expect(figures).toHaveLength(pieces);
    expect(new Set(figures).size).toBe(6);
    expect(html).not.toContain("<text");
  });
  it("can draw letters instead, and falls back to a letter for a piece with no figure", () => {
    const html = renderToStaticMarkup(<Board {...props} coordinates={false} look="letters" />);
    expect(html).not.toContain("<path");
    expect(html.match(/<text/g)).toHaveLength(pieces);
    const odd = {
      ...position,
      squares: { e4: { side: "light" as const, piece: "wizard" } },
    };
    expect(renderToStaticMarkup(<Board {...props} coordinates={false} position={odd} />)).toContain(
      ">W</text>",
    );
  });
});

describe("App", () => {
  it("opens on a choice of opponent and level", () => {
    const html = renderToStaticMarkup(<App />);
    expect(html).toContain("Two players, one screen");
    expect(html).toContain("Play the computer");
    expect(html).toContain("Random moves");
    expect(html).not.toMatch(/(Light|Dark) to move/);
  });

  it("against the computer, builds only the player's setup", () => {
    const html = renderToStaticMarkup(<App initialMode="computer" />);
    expect(html).toContain("Build your setup");
    expect(html).not.toContain("look away");
  });

  it("in hot seat, opens on the setup builder from the default setup and no game yet", () => {
    const html = renderToStaticMarkup(<App initialMode="hotseat" />);
    expect(html).toContain("Player 1: build your setup");
    expect(html).toContain("All pieces placed. Ready to play.");
    expect(html).toContain("Shuffle");
    expect(html).toContain("Choose");
    expect(html).not.toMatch(/(Light|Dark) to move/);
  });
});

describe("Home page", () => {
  const html = renderToStaticMarkup(<App />);
  it("welcomes with the headline, the turned board, and how it differs from chess", () => {
    expect(html).toContain("Chess");
    expect(html).toContain("Shifted");
    expect(html).toContain("How it differs from regular chess");
    expect(html).toContain("No castling and no en passant");
    expect(html).toContain("The default setup: light&#x27;s king on h1, dark&#x27;s on a8");
  });
  it("offers the default setup or a custom one", () => {
    expect(html).toContain("Play the default setup");
    expect(html).toContain("Customize your setup");
  });
  it("has a home link with the logo, and legal links in the footer", () => {
    expect(html).toContain('class="brand" href="/"');
    expect(html).toContain('class="logo"');
    expect(html).toContain("Third-party licenses");
    expect(html).toContain("Privacy");
    expect(html).toContain("Terms");
    expect(html).toContain("Apex Chess™");
    expect(html).toContain('href="mailto:GameTypeBrand@gmail.com"');
  });
  it("draws the logo without coordinates", () => {
    const logo = html.slice(html.indexOf('class="logo"'), html.indexOf("</svg>"));
    expect(logo).not.toContain("<text");
    expect(logo.match(/<polygon class="logo-(light|dark)"/g)).toHaveLength(64);
  });
  it("starts straight into a game with the default setup", () => {
    const vs = renderToStaticMarkup(<App initialMode="computer" initialSetup="default" />);
    expect(vs).toContain("Light to move");
    expect(vs).not.toContain("Build your setup");
    const hot = renderToStaticMarkup(<App initialMode="hotseat" initialSetup="default" />);
    expect(hot).toContain("Player 1 plays light, Player 2 plays dark.");
  });
});

describe("Setup builder", () => {
  it("fixes the king on its corner and calls out the chord beyond the front chord", () => {
    const html = renderToStaticMarkup(<App initialMode="hotseat" />);
    expect(html).toContain("h1 light king, fixed");
    expect(html).not.toContain("king ×");
    expect(html.match(/class="mark-chord"/g)).toHaveLength(6);
    expect(html).toContain("Only 1 piece on this chord");
  });
});

describe("Play aids", () => {
  it("marks pieces in danger", () => {
    const html = renderToStaticMarkup(<Board {...props} danger={new Set(["h1", "g2"])} />);
    expect(html.match(/mark-danger/g)).toHaveLength(2);
    expect(renderToStaticMarkup(<Board {...props} />)).not.toContain("mark-danger");
  });

  it("offers undo, rules, and the three toggles in a game", () => {
    const html = renderToStaticMarkup(<Game setups={[setup, setup]} onChangeSetups={() => {}} />);
    for (const text of ["Undo", "Rules", "Show legal moves", "Show pieces in danger", "Sound"])
      expect(html).toContain(text);
  });

  it("offers Rules on the opening choice", () => {
    expect(renderToStaticMarkup(<App />)).toContain("Rules");
  });
});

describe("Game", () => {
  it("starts with light to move, black dark squares, and each player's seat", () => {
    const html = renderToStaticMarkup(<Game setups={[setup, setup]} onChangeSetups={() => {}} />);
    expect(html).toContain("Light to move");
    expect(html).toContain("--sq-dark:#000000");
    expect(html).toContain("Player 1 plays light, Player 2 plays dark.");
  });

  it("against the computer, names the sides", () => {
    const html = renderToStaticMarkup(
      <Game setups={[setup, setup]} onChangeSetups={() => {}} computer="easy" />,
    );
    expect(html).toContain("You play light, the computer (Easy) plays dark.");
  });

  it("carries on a replayed game: its moves, whose turn, and the chosen side", () => {
    let rec = newRecord(ruleset, setup, setup);
    for (let i = 0; i < 3; i++)
      rec = addMove(ruleset, rec, legalMoves(ruleset, replay(ruleset, rec).position)[0]!);
    const resume = resumeFrom(rec, 3, "dark");
    const html = renderToStaticMarkup(
      <Game setups={resume.setups} resume={resume} onChangeSetups={() => {}} computer="easy" />,
    );
    expect(html).toContain("Dark to move");
    expect(html).toContain("You play dark, the computer (Easy) plays light.");
    for (const m of rec.moves) expect(html).toContain(m);
    expect(html).toMatch(/Light: \w\d (to|takes) \w\d/); // the last move, said in the status line
  });
});
