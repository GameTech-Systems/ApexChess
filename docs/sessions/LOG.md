# Session log

One line per session, appended by `/end-session`. Usage is the owner's `/usage` reading at the end, if noted.

| Date | Step | Model · effort | Outcome | PR | Note |
|---|---|---|---|---|---|
| 2026-10-20 | S1 | Opus 5.5 (chat) · high | done | (zip) | Foundation files, session system, CI and unpack workflows, rules draft 0.1, build plan |
| 2026-10-20 | S1 follow-up | Sonnet 5.5 (chat) · medium | done | (zip) | Added next-session model/effort close and token-efficiency rules |
| 2026-10-21 | S5 | Sonnet 5.5 · medium | done | 1 | pnpm workspace, Vitest, ESLint, validate:rules, labels |
| 2026-10-21 | S6 | Opus 5.5 · high | done | 3 | Rules schemas and data, ruleset resolver, setup constraint checks; D1-D15 decided |
| 2026-10-21 | S7 | Opus 5.5 · high | done | 4 | Movement data, pseudo-legal move generator, Apex pawn fixtures for both sides |
| 2026-10-21 | S8 | Opus 5.5 · high | done | 5 | Attack maps, legal moves, check, mate, D8 draws from data; corner pawn fixtures |
| 2026-10-21 | S9 | Sonnet 5.5 · medium | done | 6 | SVG diamond board, both seat views, placeholder pieces, coordinates |
| 2026-10-21 | S10 | Sonnet 5.5 · medium | done | 7 | Hot-seat game, game record, sample game fixture, black/white board with dark-square options |
| 2026-10-21 | S11 | Sonnet 5.5 · high | done | 8 | Setup codes, mirror reflection, canonical setup id; piece letters added to data |
| 2026-10-21 | S12 | Sonnet 5.5 · medium | done | 9 | Setup builder, device-saved setups, presets, two-setup hot-seat, side alternation |
| 2026-10-21 | S13 | Opus 5.5 · high | done | 10 | Computer opponent: random mover, alpha-beta search, preset setup, levels |
| 2026-10-21 | S14 | Sonnet 5.5 · medium | done | 11 | Play aids (legal moves, danger, undo, sound), rules screen, phone layout |
| 2026-10-21 | S15 | Opus 5.5 · high | done | 12 | Self-play harness (packages/sim), measures doc 0003, first 640-game setup report |
| 2026-10-21 | S16 | Sonnet 5.5 · medium | done | 13 | Wrangler config, deploy workflow, privacy page, error fallbacks; owner must add secrets |
| 2026-10-22 | S18 | Opus 5.5 · high | done | (see PR) | Online play: Worker + Durable Objects, hidden setups, coin flip, quick match, reconnect, rematch |
| 2026-10-22 | S19 | Opus 5.5 · high | done | (see PR) | Plan only: 0006 accounts/ratings/stats design, privacy review, sub-steps S19a-d, D16-D18 |
| 2026-10-22 | S19a | Opus 5.5 · high | done | 2 | Anonymous D1 game archive, /api rate limit, Privacy text; owner must create D1 db |
| 2026-10-22 | S19b | Opus 5.5 · high | done | (see PR) | Daily setup stats from D1 archive (0003 measures, N ≥ 30), /api/stats, Statistics page |
| 2026-10-22 | S20 | Opus 5.5 · high | done | (see PR) | Plan only: 0007 clocks/share/tournaments, sub-steps S20a-d, D19-D20 |
| 2026-10-22 | S20a | Opus 5.5 · high | done | (see PR) | Server clocks: all D19 kinds, default 10+0, flag alarm, archive format 2 + migration 0003 |
| 2026-10-22 | S20b | Sonnet 5.5 · medium | done | (see PR) | Client-only setup/game share links (URL fragment) and replay viewer; Privacy text |
| 2026-10-22 | S20c | Opus 5.5 · high | done | (see PR) | Private events: RR/Swiss pairing, byes, SB/Buchholz, crosstable, Event DO, Privacy text |
| 2026-10-22 | S19c | Opus 5.5 · high | done | (see PR) | Passkey + handle accounts, recovery codes, delete, reports, Terms 13+, handle policy |
| 2026-10-22 | S19d | Opus 5.5 · high | done | (see PR) | Glicko-2 ratings per ruleset id for signed-in quick match; Account list; Privacy text |
| 2026-10-22 | S20d | Opus 5.5 · high | done | (see PR) | Opt-in leaderboards per ruleset id (settled ratings, top 50); Account switch; Privacy text; D1 id |
| 2026-10-24 | UI1 | Opus 5.5 (chat) · high | done | (zip) | Home page, logo, nav, piece rules, fixed king, chord callout, dark-seat builder, move list, legal audit |
| 2026-11-17 | launch | Sonnet 5.5 · medium | done | (branch) | Sitemap, robots, share card, icons, manifest, security.txt, README |
| 2026-11-20 | launch plan | Opus 5.5 · high | done | (see PR) | Launch plan from outside audit, Phase 8 steps, NVIDIA outside-review script, contact address |
| 2026-11-20 | S22 | Sonnet 5.5 · medium | done | (see PR) | CI build, deploy fails on missing secrets, version.json, live smoke test |
| 2026-11-20 | S23 | Opus 5.5 · high | done | (see PR) | Quiescence evasions, mate/stalemate, game-matching repetition key; search in a Web Worker |
| 2026-11-20 | S28 | Sonnet 5.5 · medium | done | (see PR) | Outside review of S22-S23: 2 real worker findings, rest not real |
| 2026-11-20 | S24 | Sonnet 5.5 · medium | done | (see PR) | Beta badge, ruleset id/version, Beta notes, archive retention and softer privacy wording |
| 2026-11-20 | S26 | Sonnet 5.5 · medium | done | (see PR) | Five static info pages from RULES.md, sitemap, smoke check; S28 review of S24+S26 clean |
| 2026-11-20 | S27 | Sonnet 5.5 · high | done | (see PR) | Offline play: generated service worker, offline-aware Home, smoke check; D24 default |
| 2026-11-20 | S27b | Sonnet 5.5 · high | done | (see PR) | Worker fallback logs, yields, caps nodes; built worker tested; smoke checks worker file |
| 2026-11-20 | S28 | Sonnet 5.5 · medium | done | (see PR) | Outside review of S27+S27b: no real findings; triage s28c |
| 2026-11-23 | S28 | Opus 5.5 · medium | done | (see PR) | Audit 2 triage: ruleset label, page files, deploy checks, property tests; S30-S33 |
| 2026-11-23 | S31 | Sonnet 5.5 · medium | done | (see PR) | Rules and About text pre-rendered into built pages; reuses components, no new pages |
| 2026-11-23 | S30 | Sonnet 5.5 · high | done | (see PR) | Per-endpoint limits (sign-up, passkey, recovery, rooms); abuse tests; deletion drops challenges |
| 2026-11-23 | S28 | Sonnet 5.5 · medium | done | (see PR) | Outside review of S30: no real findings; triage s28d |
| 2026-11-26 | Launch prep | Opus 5.5 | done | (see PR) | D21: ruleset 1.0.0 official, 0.1.0 retired; beta feedback links, HSTS, beta gates |
| 2026-11-26 | S28 attempt | Opus 5.5 | blocked | (see PR) | No review keys in session; review script orders diff code-first, names missing key |
| 2026-11-27 | S32 | Opus 5.5 · high | done | (see PR) | Tutorial: 5 data-driven lessons judged by the engine, /tutorial/ from Home and Rules |
| 2026-11-27 | S28 | Sonnet 5.5 · medium | done | (see PR) | Outside review of PR #48 and S32: no real findings; triage s28e |
| 2026-11-27 | S33 | Sonnet 5.5 · medium | done | (see PR) | PGN export/parse in engine, Download PGN button; D25 default tags |
| 2026-11-27 | S28 | Sonnet 5.5 · medium | done | (see PR) | Review of S33 PGN: revoke URL late in downloadPgn; rest not bugs; triage s28f |
| 2026-11-27 | S34 | Sonnet 5.5 · medium | done | (see PR) | PGN import UI: file or paste on Home opens Replay; D26 default |
| 2026-11-27 | S34 | Sonnet 5.5 · medium | done | (see PR) | Play on from here after PGN import; More menu order fixed |
| 2026-12-02 | S28 | Sonnet 5.5 · medium | done | (see PR) | Grok site audit triaged (s28g): only Home/Privacy prerender is real |
| 2026-12-02 | S31 | Sonnet 5.5 · medium | done | (see PR) | Prerender Home and Privacy; Home button says "displayed above" |
| 2026-12-23 | audit | Opus 5.6 | done | (see PR) | Audit fixes: saved games, online leaving and clocks, invites, endings in PGN and links |
| 2026-12-23 | presets | Opus 5.6 | done | (see PR) | Presets, study in Actions, Setups page, setup test, AI prompt, faster engine |
