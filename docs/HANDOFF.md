# Handoff

Updated 2026-12-23 after the presets and setup study (Opus 5.6). `/end-session` rewrites this file; keep it under 30 lines.

## State
- Phase 8 (launch prep). Product complete through UI1; S22 to S24, S26 to S28, S30 to S34 done. Plan: `docs/LAUNCH-PLAN.md`.
- Audit fixes (2026-12-23): an unfinished local game is kept on the device (`savedGame.ts`; Home "Continue your game"; Back leaves the game); online, a seat is kept until the game ends, clocks sit above and below the board, and `#room=CODE` invites to a private room; endings off the board travel in PGN (`Termination`) and game links (sixth field; five still open).
- Presets (0008): data in `rules/setups/`, order in `catalog.ts`; Setups page `/setups/` (`Setups.tsx`, `presets.ts`), on-device setup test (`setupTest.ts` and its worker), AI prompt text (`aiPrompt.ts`; its `RULES_TEXT` puts the rules in words, and `aiPrompt.test.ts` fails when the ruleset changes). Win rates come from `packages/sim/studies/results/presets.json` (and `presets-deep.json`, the stronger computer); `presets.test.ts` fails when a preset changes without a new study (`study.yml` runs one when a study file changes on a branch).
- UI helpers: `ending.ts` (all end wording), `moves.ts` (`advance`, `gameStates`: never replay a whole game per move), `Promotion.tsx`, `BoardOptions.tsx`. Server: send only through `sockets.ts`.
- S34 PGN import (`PgnImport.tsx`, `share.ts`) and "Play on from here" (`playOn.ts`). S33 PGN export (`packages/engine/src/pgn.ts`, tags per D25 default, provisional). S32 tutorial at `/tutorial/`.
- S28g site audit triaged (`docs/reviews/2026-12-02-s28g-triage.md`); Home and Privacy are prerendered (`prerender.tsx`).

## Next session
No Code step is left. S25 and S29 are the owner's; run `/start-session S28` after the next engine, server, or privacy change.

## Decisions in effect
- D21: ruleset `standard` 1.0.0 official (decided). D16: passkey + handle (decided).

## Open questions for the owner
- D26 (PGN import): 200 KB cap; play-on built (two players or computer). Import on the Replay page too? Default: leave as is.
- D25 (PGN tags): confirm names or change them, with the new standard `Termination` tag. D17 confirmation. `CLA.md` is still an unreviewed draft.
- Recovery attempts limited per address only. Default: leave as is. `handle_reports` kept after account deletion. Default: keep.
- Not changed: CSP exists; HSTS preload/`includeSubDomains` is the owner's call.
- I22: Cloudflare alerts; one D1 Time Travel restore drill (S25). After deploy: `www` redirect, Search Console sitemap, share previews, `/sw.js` installable. Trademark search.

## Notes for Claude
- A new ruleset version makes `tutorial.test.ts` fail on purpose: review `lessons.json` text and positions, then bump its `ruleset`.
- `packages/engine/src/properties.test.ts` takes about 25 s. Review script clips diffs at 32k characters; pass `--focus`. Never `pkill -f wrangler`; use `pkill -f "[w]rangler"`.
- Web tests use `renderToStaticMarkup` (no DOM); keep UI logic in pure functions like `importPgn`.
