import { useMemo, useState } from "react";
import {
  result,
  type Ending,
  type GameRecord,
  type ResolvedRuleset,
  type Side,
} from "@apexchess/engine";
import { Board } from "./Board";
import { DEFAULT_LEVEL, levels, type Level } from "./computer";
import { outcomeText } from "./ending";
import { MoveList } from "./MoveList";
import { gameStates, moveSquares } from "./moves";
import { canPlayOn, resumeFrom, type Resume } from "./playOn";

/** Steps through a finished or shared game, move by move. */
export function Replay({
  ruleset,
  record,
  ending,
  onClose,
  playOn,
}: {
  ruleset: ResolvedRuleset;
  record: GameRecord;
  /** How it ended, when the moves do not show it. */
  ending?: Ending;
  onClose: () => void;
  /** With this, an imported or shared game can be carried on from the move shown (live ruleset only). */
  playOn?: {
    live: ResolvedRuleset;
    start: (resume: Resume, opponent: "hotseat" | "computer", level: Level) => void;
  };
}) {
  const [step, setStep] = useState(0);
  const [side, setSide] = useState<Side>("light");
  const [level, setLevel] = useState<Level>(DEFAULT_LEVEL);
  const [view, setView] = useState<Side>("light");
  const total = record.moves.length;
  const states = useMemo(() => gameStates(ruleset, record), [ruleset, record]);
  const shown = states[step]!;
  const res = result(ruleset, shown);
  const end = step < total ? "" : outcomeText(res.status === "ongoing" && ending ? ending : res);
  return (
    <section aria-label="Replay">
      <h2>Replay</h2>
      <Board
        board={ruleset.board}
        position={shown.position}
        view={view}
        pieceSet={ruleset.pieces}
        lastMove={moveSquares(record.moves[step - 1])}
      />
      <p role="status" className="status">
        Move {step} of {total}
        {end && `. ${end}`}
      </p>
      <div className="controls">
        <button type="button" onClick={() => setStep(0)} disabled={step === 0}>
          Start
        </button>
        <button type="button" onClick={() => setStep(step - 1)} disabled={step === 0}>
          Back
        </button>
        <button type="button" onClick={() => setStep(step + 1)} disabled={step === total}>
          Forward
        </button>
        <button type="button" onClick={() => setStep(total)} disabled={step === total}>
          End
        </button>
        <button type="button" onClick={() => setView(view === "light" ? "dark" : "light")}>
          Turn the board
        </button>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      {playOn && canPlayOn(playOn.live, record, step, shown) && (
        <section className="play-on" aria-label="Play on from here">
          <h3>Play on from here</h3>
          <p>
            Carry on from move {step}, with both players keeping their setups. This does not change
            the game you opened.
          </p>
          <button
            type="button"
            className="secondary"
            onClick={() => playOn.start(resumeFrom(record, step, side), "hotseat", level)}
          >
            Two players, one screen
          </button>{" "}
          <button
            type="button"
            className="secondary"
            onClick={() => playOn.start(resumeFrom(record, step, side), "computer", level)}
          >
            Play the computer
          </button>
          <div className="play-on-options">
            <label>
              Against the computer, you play{" "}
              <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
                <option value="light">light</option>
                <option value="dark">dark</option>
              </select>
            </label>{" "}
            <label>
              Computer strength{" "}
              <select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                {Object.entries(levels).map(([id, l]) => (
                  <option key={id} value={id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>
      )}
      <MoveList
        moves={record.moves}
        first={ruleset.firstToMove}
        current={step}
        onSelect={setStep}
      />
    </section>
  );
}
