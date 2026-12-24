# 0008: Presets and the study behind their win rates

Date: 2026-12-23 · Status: presets decided by the owner; the study design is Claude's choice, written before the main run.

## Presets

- **Decided by the owner:** Wing Rooks, Wing Knights, Bishop Scout, Twin Rooks, Outrider and Siege, with those names, plus a couple more with at least one pawn next to the king (chord 1). The app shows each preset's win rate, overall, against the default, and against each other preset.
- **Owner's rule for presets:** the two bishops start on different colors, so together they can attack a king anywhere. All squares of a chord share one color, so the bishops stand an odd number of chords apart. Player's Choice still allows one color (D6).
- **The pawn presets** came from 14 arrangements in a screening study (`packages/sim/studies/pawn-by-king-screen.json`). Rule fixed before the run: of those closest to 50% against the default and the six presets above, take one with one pawn on chord 1 and one with two. The screen only chooses; its games are not in the published numbers. Result (8,400 games, share against those seven): King's Guard 55.5%, the closest with two pawns, and Far Rook 49.3%, the closest with one. Names are Claude's; the owner confirms them by merging.

## Study

- Every preset against every other: 1,000 games per pair, half with each as light (`packages/sim/studies/presets.json`). At 1,000 games a pair's 95% range is about 3 points either way.
- **Computer:** `bestMove`, depth 2, node cap 3000, on both sides, ties broken by a seeded random source; 400 half-moves at most, then a draw. This is the 0003 bot, close to the app's Medium level, plus varied openings.
- **Varied openings:** for the first 8 half-moves it plays, at random, any move scoring within 40 of its best (a pawn is worth 252). A first screening run without this showed why it is needed: a pair's games repeated one or two openings, so a single early tactic decided whole pairings (one setup scored 3% against the default) and 1,000 games would have looked far surer than they were. That run was thrown away and the screen repeated. The S15 report (0003) used the same repeating bot, so read its ranges as too narrow.
- **Win rate** = (wins + draws / 2) / games, so a pair's two rates add up to 100%. This is 0003's "score"; the site calls it the win rate and says a draw is half a win. A preset's overall rate is over all its games, the same number against each opponent.
- **Range:** 95% Wilson interval. A result is "clearly ahead" or "behind" when the whole range is on one side of 50%. With about 36 pairs, one or two may cross that line by luck.
- **Check with a stronger computer:** `packages/sim/studies/presets-deep.json` repeats the study at depth 3, node cap 12000, 200 games per pair, to see whether the order holds. It is reported here, not in the app.
- Results describe this computer, not people, and change no rule.

## Running it

A changed study file on a branch starts `.github/workflows/study.yml`: 16 machines play, a last job adds up the counts and prints them. Seeds fix every game, so the split never changes the result. Copy the `result.json` line into `packages/sim/studies/results/<id>.json`. A test fails when a preset changes without a new study.

## Setup test in the app

`apps/web/src/setupTest.ts` plays the same computer on the player's device and counts the same way. Either side can be a preset or a setup of the player's own. It stores and sends nothing.

Two prompts go with it (`aiPrompt.ts`), to paste into any AI chat:

- **Results prompt** ("Copy AI prompt"): the setups, the table, and how to read it.
- **Test prompt** ("Copy test prompt"): asks an AI that can run code to play the games itself. It holds the full rules in words and move counts from two positions, so the AI can check its program; an AI that cannot run code is told to give no numbers. Checked on 2026-12-23 with a program written from the prompt's text alone: both counts matched, and Outrider won 71% of 112 games against Wing Knights (76% in the study). A test fails when the ruleset changes, so the text is reviewed.

## Result (2026-12-23, 36,000 games)

Preset | Win rate | Against the default
---|---|---
Outrider | 62.9% | 63%
King's Guard | 56.9% | 63%
Wing Rooks | 54.2% | 56%
Twin Rooks | 50.5% | 53%
Bishop Scout | 48.3% | 46%
Default | 46.4% |
Far Rook | 45.5% | 53%
Siege | 42.7% | 51%
Wing Knights | 42.5% | 44%

Overall rates are within about 1 point. Light won 50.6% over all games. 19% of games were drawn and 38 reached 400 half-moves.
