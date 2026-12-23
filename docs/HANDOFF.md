# Handoff

Updated 2026-12-23 after the owner-approved audit (Opus 5.6). `/end-session` rewrites this file; keep it under 30 lines.

## State
- Phase 8 (launch prep). Product complete through UI1; S22 to S24, S26 to S28, S30 to S34 done. Plan: `docs/LAUNCH-PLAN.md`.
- Audit fixes (2026-12-23, draft PRs the owner merges): an unfinished local game is kept on the device (`savedGame.ts`; Home "Continue your game"; Back leaves the game); online, a seat is kept until the game ends, clocks sit above and below the board, and `#room=CODE` invites to a private room; endings off the board travel in PGN (`Termination`) and game links (sixth field; five still open).
- UI helpers: `ending.ts` (all end wording), `moves.ts` (`advance`, `gameStates`: never replay a whole game per move), `Promotion.tsx`, `BoardOptions.tsx`. Server: send only through `sockets.ts`.
- S34 PGN import (D26): `PgnImport.tsx`, `importPgn` in `share.ts`; "Play on from here" in `playOn.ts`.
- S33 PGN export (`packages/engine/src/pgn.ts`, tags per D25 default, provisional). S32 tutorial at `/tutorial/`.
- S28g (2026-12-02): pasted Grok site audit triaged (`docs/reviews/2026-12-02-s28g-triage.md`); one real item, fixed after: Home and Privacy are now prerendered (`prerender.tsx`; Home writes `index.html`). Home button now reads "Play the default setup displayed above". Owner kept Beta labels and chose no annotated diagram.
- Not done: S25, S29 are the owner's.

## Next session
No Code step is left. S25 and S29 are the owner's; run `/start-session S28` after the next engine, server, or privacy change.
Set: `/model sonnet` · `/effort medium`

## Decisions in effect for the next step
- D21: ruleset `standard` 1.0.0 official (decided). D16: passkey + handle (decided).

## Open questions for the owner
- D26 (PGN import): 200 KB cap; play-on built (two players or computer). Import on the Replay page too? Default: leave as is.
- D25 (PGN tags): confirm names or change them. D17 confirmation. `CLA.md` is still an unreviewed draft.
- Recovery attempts limited per address only. Default: leave as is. `handle_reports` kept after account deletion. Default: keep.
- D25 also covers the new `Termination` tag (standard PGN values). Default: keep.
- Not changed: CSP exists; HSTS preload/`includeSubDomains` is the owner's call.
- I22: Cloudflare alerts; one D1 Time Travel restore drill (S25). After deploy: `www` redirect, Search Console sitemap, share previews, `/sw.js` installable. Trademark search.

## Notes for Claude
- A new ruleset version makes `tutorial.test.ts` fail on purpose: review `lessons.json` text and positions, then bump its `ruleset`.
- `packages/engine/src/properties.test.ts` takes about 25 s. Review script clips diffs at 32k characters; pass `--focus`. Never `pkill -f wrangler`; use `pkill -f "[w]rangler"`.
- Web tests use `renderToStaticMarkup` (no DOM); keep UI logic in pure functions like `importPgn`.
