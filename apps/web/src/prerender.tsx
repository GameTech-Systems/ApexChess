import { renderToStaticMarkup } from "react-dom/server";
import { catalog, resolveRuleset } from "@apexchess/engine";
import { About } from "./About";
import { HomeDifferences, HomeHero } from "./Home";
import { Privacy } from "./Privacy";
import { Rules } from "./Rules";
import { PresetResults } from "./Setups";
import type { Route } from "./routes";

/** The text of a page as static HTML, for its built file; undefined for pages that need the app. */
export function prerender(route: Route | "home"): string | undefined {
  const ruleset = resolveRuleset(catalog, "standard");
  if (route === "home")
    return renderToStaticMarkup(
      <main className="page home">
        <HomeHero ruleset={ruleset} />
        <HomeDifferences ruleset={ruleset} />
      </main>,
    );
  if (route === "privacy")
    return renderToStaticMarkup(
      <main className="page">
        <Privacy />
      </main>,
    );
  if (route === "rules") {
    return renderToStaticMarkup(
      <main className="page">
        <Rules ruleset={ruleset} />
      </main>,
    );
  }
  if (route === "setups")
    return renderToStaticMarkup(
      <main className="page">
        <section className="setups">
          <h1>Setups</h1>
          <PresetResults ruleset={ruleset} />
        </section>
      </main>,
    );
  if (route === "about")
    return renderToStaticMarkup(
      <main className="page">
        <About />
      </main>,
    );
  return undefined;
}
