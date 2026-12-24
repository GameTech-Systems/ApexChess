/** The 0003 measures as a library, for public setup statistics. The CLI stays in cli.ts. */
export * from "./aggregate";
export * from "./stats";
export { setupFeatures } from "./setups";
export { playGame, type Bot, type GameOutcome } from "./selfplay";
export * from "./study";
export { percent } from "./studyReport";
