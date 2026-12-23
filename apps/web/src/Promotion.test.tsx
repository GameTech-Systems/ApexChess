import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Promotion } from "./Promotion";

describe("Promotion", () => {
  it("offers each piece, and a way out", () => {
    const html = renderToStaticMarkup(
      <Promotion
        pending={{ from: "b8", to: "a8", choices: ["queen", "rook"] }}
        moves={[]}
        onChoose={() => undefined}
        onCancel={() => undefined}
      />,
    );
    expect(html).toMatch(/queen.*rook.*Cancel/);
  });
});
