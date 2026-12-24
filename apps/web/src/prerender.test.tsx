import { describe, expect, it } from "vitest";
import { prerender } from "./prerender";

describe("pre-rendered pages", () => {
  it("rules carry the full text, with no dead buttons", () => {
    const html = prerender("rules")!;
    expect(html).toContain("The Elbow Room");
    expect(html).toContain("Rules version:");
    expect(html).not.toContain("<button");
  });
  it("about links to the rules instead of a button", () => {
    const html = prerender("about")!;
    expect(html).toContain("About Apex Chess");
    expect(html).toContain('href="/rules/"');
    expect(html).not.toContain("<button");
  });
  it("home carries the headline, the default board, and the differences, with no buttons", () => {
    const html = prerender("home")!;
    expect(html).toContain("Shifted");
    expect(html).toContain("The default setup: light");
    expect(html).toContain("How it differs from regular chess");
    expect(html).toContain('href="/rules/"');
    expect(html).not.toContain("<button");
  });
  it("privacy carries the full text, with no close button", () => {
    const html = prerender("privacy")!;
    expect(html).toContain("What is not collected");
    expect(html).not.toContain("<button");
  });
  it("setups carry every preset with its win rate, and no buttons", () => {
    const html = prerender("setups")!;
    expect(html).toContain("Preset against preset");
    expect(html.match(/Win rate/g)!.length).toBeGreaterThan(5);
    expect(html).not.toContain("<button");
  });
  it("other pages stay with the app", () => {
    expect(prerender("account")).toBeUndefined();
  });
});
