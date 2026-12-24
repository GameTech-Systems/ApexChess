/** The presets with their study results, and a test of any setup against any other on this device. */
import { useEffect, useMemo, useRef, useState } from "react";
import { canonicalSetupId, type Pieces, type ResolvedRuleset } from "@apexchess/engine";
import { percent, type Rate, type StudyResult } from "@apexchess/sim";
import { requestPrompt, studyPrompt, testPrompt } from "./aiPrompt";
import { Board } from "./Board";
import { PageHead } from "./Page";
import { deepStudy, presetRate, presets, presetVersus, study, type Preset } from "./presets";
import { loadSetups, type KeyValueStore } from "./savedSetups";
import { SetupBuilder } from "./SetupBuilder";
import {
  addGame,
  clearMargin,
  emptyTally,
  runTest,
  TEST_SIZES,
  testRows,
  verdictOf,
  type NamedSetup,
  type TestPlan,
  type TestRow,
  type TestTally,
} from "./setupTest";
import { copyText } from "./share";

const range = (r: Rate) => `${percent(r.low)} to ${percent(r.high)}`;
const VERDICTS = {
  ahead: "Clearly ahead",
  behind: "Clearly behind",
  close: "Too close to call",
} as const;

/** One army's starting squares, seen from its own seat. */
function SetupPicture({ ruleset, name, pieces }: { ruleset: ResolvedRuleset } & NamedSetup) {
  const { chords } = ruleset.setup.constraints.beyondFrontChord;
  return (
    <Board
      board={ruleset.board}
      position={{
        squares: Object.fromEntries(
          Object.entries(pieces).map(([sq, piece]) => [sq, { side: "light" as const, piece }]),
        ),
        turn: "light",
        ply: 0,
        unmoved: [],
      }}
      view="light"
      pieceSet={ruleset.pieces}
      coordinates={false}
      chords={Math.max(...chords) + 1}
      label={`Starting squares: ${name}`}
    />
  );
}

/** Copies a prompt for any AI chat; the text can also be read and copied by hand. */
export function CopyPrompt({
  text,
  label = "Copy AI prompt",
  copiedLabel = "AI prompt copied",
  hint = "Paste it into any AI chat for a plain-language explanation of these results.",
  pasteHint = "Paste it into any AI chat.",
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  hint?: string;
  /** Shown once the prompt is copied. */
  pasteHint?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "refused">("idle");
  useEffect(() => setState("idle"), [text]);
  return (
    <div className="ai-prompt">
      <button
        type="button"
        onClick={async () => setState((await copyText(text)) ? "copied" : "refused")}
      >
        {state === "copied" ? copiedLabel : label}
      </button>
      <span className="hint" role="status">
        {state === "refused"
          ? "Your browser did not allow copying. Open the prompt below and copy it by hand."
          : state === "copied"
            ? pasteHint
            : hint}
      </span>
      <details>
        <summary>See the prompt</summary>
        <textarea readOnly rows={12} value={text} aria-label="AI prompt" />
      </details>
    </div>
  );
}

/** A study as the page names it. Every win rate on the page says which one it is from. */
interface NamedStudy {
  name: string;
  /** The computer that played both sides. */
  player: string;
  results: StudyResult;
}

/** One study's table of every preset against every other. */
function VersusTable({
  ruleset,
  study: { name, player, results },
  id,
}: {
  ruleset: ResolvedRuleset;
  study: NamedStudy;
  id: string;
}) {
  const shown = presets.filter((p) => presetRate(ruleset, p, results));
  return (
    <>
      <h3 id={id}>{name}</h3>
      <p>
        Played by {player}, {results.gamesPerPair.toLocaleString("en")} games for each pair. Here a
        result is clear from about {Math.round(clearMargin(results.gamesPerPair))} points above or
        below 50%.
      </p>
      <div className="table-scroll" role="region" aria-labelledby={id} tabIndex={0}>
        <table className="versus">
          <thead>
            <tr>
              <th scope="col">Setup</th>
              {shown.map((p) => (
                <th key={p.id} scope="col">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                {shown.map((col) => {
                  const r = presetVersus(ruleset, row, col, results);
                  return r ? (
                    <td key={col.id} className={verdictOf(r)}>
                      {percent(r.rate)}
                    </td>
                  ) : (
                    <td key={col.id} className="self" aria-label="Same setup">
                      –
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The presets and the studies' tables; also rendered at build time, without the buttons. */
export function PresetResults({
  ruleset,
  results = study,
  deeper = deepStudy,
  onPlay,
  onTest,
}: {
  ruleset: ResolvedRuleset;
  results?: StudyResult;
  /** The study repeated by a stronger computer. */
  deeper?: StudyResult;
  onPlay?: (preset: Preset) => void;
  onTest?: (preset: Preset) => void;
}) {
  const studies = [
    { name: "Main study", player: "a computer of about Medium strength", results },
    { name: "Stronger computer", player: "a computer between Medium and Hard", results: deeper },
  ].filter((s) => presets.some((p) => presetRate(ruleset, p, s.results)));
  const [standard] = presets;
  return (
    <>
      <p>
        Ready-made arrangements for Player&apos;s Choice, with their win rates in games that a
        computer played against itself:
      </p>
      <ul>
        {studies.map((s) => (
          <li key={s.name}>
            <strong>{s.name}:</strong> {s.results.games.toLocaleString("en")} games by {s.player}.
          </li>
        ))}
      </ul>
      <p>
        A draw counts as half a win, so 50% is even. The rates describe these computers, not people.
        {studies.length > 1 &&
          " A preset's two win rates can differ by 2 or 3 points through luck alone; a bigger gap means it does better or worse as play gets stronger."}
      </p>
      <ul className="preset-cards" aria-label="Presets">
        {presets.map((preset) => {
          const rated = studies.flatMap((s) => {
            const rate = presetRate(ruleset, preset, s.results);
            const versus = presetVersus(ruleset, preset, standard!, s.results);
            return rate ? [{ name: s.name, rate, versus }] : [];
          });
          return (
            <li key={preset.id}>
              <SetupPicture ruleset={ruleset} name={preset.name} pieces={preset.pieces} />
              <h3>{preset.name}</h3>
              <p>{preset.description ?? "The standard arrangement."}</p>
              {rated.length > 0 ? (
                <table className="rates">
                  <thead>
                    <tr>
                      <td />
                      <th scope="col">Win rate</th>
                      {preset !== standard && (
                        <th scope="col">Against the {standard!.name.toLowerCase()}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rated.map(({ name, rate, versus }) => (
                      <tr key={name}>
                        <th scope="row">{name}</th>
                        <td>{percent(rate.rate)}</td>
                        {versus && <td>{percent(versus.rate)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="hint">Not studied yet.</p>
              )}
              {onPlay && onTest && (
                <div className="actions">
                  <button
                    type="button"
                    aria-label={`Play ${preset.name} against the computer`}
                    onClick={() => onPlay(preset)}
                  >
                    Play it
                  </button>
                  <button
                    type="button"
                    aria-label={`Test ${preset.name} against another setup`}
                    onClick={() => onTest(preset)}
                  >
                    Test it
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <h2 id="versus-title">Preset against preset</h2>
      <p>
        The row&apos;s win rate against the column. Tinted results are clear ones: blue is ahead,
        orange is behind. The rest are too close to call.
      </p>
      {studies.map((s, i) => (
        <VersusTable key={s.name} ruleset={ruleset} study={s} id={`versus-${i}`} />
      ))}
      {onPlay && (
        <CopyPrompt
          text={studyPrompt(
            ruleset,
            results,
            presets.filter((p) => presetRate(ruleset, p, results)),
            deeper,
          )}
        />
      )}
    </>
  );
}

/** The results of a test, as far as it has got. */
export function TestTable({ rows }: { rows: TestRow[] }) {
  return (
    <div className="table-scroll" role="region" aria-label="Test results" tabIndex={0}>
      <table className="versus">
        <thead>
          <tr>
            {[
              "Against",
              "Games",
              "Won",
              "Drawn",
              "Lost",
              "Win rate",
              "Likely range",
              "As light",
              "As dark",
              "Result",
            ].map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.opponent} className={r.total ? "total" : undefined}>
              <th scope="row">{r.opponent}</th>
              <td>{r.rate.n}</td>
              {r.count.map((n, i) => (
                <td key={i}>{n}</td>
              ))}
              <td className={r.verdict}>{percent(r.rate.rate)}</td>
              <td>{range(r.rate)}</td>
              <td>{r.light ? percent(r.light.rate) : ""}</td>
              <td>{r.dark ? percent(r.dark.rate) : ""}</td>
              <td>{VERDICTS[r.verdict]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Rough time left, in words; undefined until a few games are in. */
export function timeLeft(done: number, total: number, ms: number): string | undefined {
  if (done < 4 || done >= total) return undefined;
  const s = ((ms / done) * (total - done)) / 1000;
  if (s < 60) return "less than a minute left";
  const m = Math.round(s / 60);
  return `about ${m} minute${m === 1 ? "" : "s"} left`;
}

const ALL = "all";

/**
 * The setups a test can use: the player's own first, then the presets. Each has its own name, so
 * results never mix up a player's "Outrider" and the preset.
 */
export function testChoices(own: NamedSetup[]): { key: string; setup: NamedSetup; own: boolean }[] {
  const taken = new Set(presets.map((p) => p.name));
  const unique = (name: string) => {
    let free = name;
    for (let n = 2; taken.has(free); n++) free = `${name} (${n})`;
    taken.add(free);
    return free;
  };
  return [
    ...own.map(({ name, pieces }) => {
      const free = unique(name);
      return { key: `own:${free}`, setup: { name: free, pieces }, own: true };
    }),
    ...presets.map((p) => ({
      key: p.id,
      setup: { name: p.name, pieces: p.pieces },
      own: false,
    })),
  ];
}

/** The opponents for a choice: one setup, or every preset; never the tested setup or its mirror image. */
export function testOpponents(
  ruleset: ResolvedRuleset,
  mine: Pieces,
  choices: ReturnType<typeof testChoices>,
  key: string,
): NamedSetup[] {
  const id = canonicalSetupId(ruleset, mine);
  return choices
    .filter((c) => (key === ALL ? !c.own : c.key === key))
    .map((c) => c.setup)
    .filter((s) => canonicalSetupId(ruleset, s.pieces) !== id);
}

interface Run {
  plan: TestPlan;
  tallies: TestTally[];
  done: number;
  started: number;
  state: "running" | "stopped" | "done" | "failed";
}

/** Names for setups built here and not saved, one for each side of a test. */
const BUILT = { mine: "Your setup", against: "Your second setup" } as const;
type TestSide = keyof typeof BUILT;

function SetupTest({
  ruleset,
  store,
  initial,
  onRunning,
}: {
  ruleset: ResolvedRuleset;
  store: KeyValueStore;
  /** Setup to test, from a preset's card or the setup builder. */
  initial?: NamedSetup;
  /** Told when a test starts and ends. */
  onRunning: (running: boolean) => void;
}) {
  const [built, setBuilt] = useState<Partial<Record<TestSide, Pieces>>>(() =>
    initial && !presets.some((p) => p.pieces === initial.pieces) ? { mine: initial.pieces } : {},
  );
  const [building, setBuilding] = useState<TestSide>();
  const [saved, setSaved] = useState(() => loadSetups(store));
  const choices = useMemo(
    () =>
      testChoices([
        ...(["mine", "against"] as const).flatMap((side) => {
          const pieces = built[side];
          return pieces ? [{ name: BUILT[side], pieces }] : [];
        }),
        ...saved,
      ]),
    [built, saved],
  );
  const keyOf = (pieces: Pieces) => choices.find((c) => c.setup.pieces === pieces)?.key;
  const [mineKey, setMineKey] = useState(
    () => (initial && keyOf(initial.pieces)) ?? choices[0]!.key,
  );
  const [againstKey, setAgainstKey] = useState(ALL);
  const [games, setGames] = useState<number>(TEST_SIZES[0]);
  const [run, setRun] = useState<Run>();
  const stop = useRef<() => void>();
  useEffect(() => () => stop.current?.(), []);

  const running = run?.state === "running";
  useEffect(() => onRunning(running), [running, onRunning]);

  // A saved setup can be deleted in the builder while it is chosen here.
  const mineChoice = choices.find((c) => c.key === mineKey) ?? choices[0]!;
  const againstChoice = choices.find((c) => c.key === againstKey);
  const mine = mineChoice.setup;
  const against = useMemo(
    () => testOpponents(ruleset, mine.pieces, choices, againstChoice?.key ?? ALL),
    [ruleset, mine, choices, againstChoice],
  );
  const request = useMemo(
    () => (against.length ? requestPrompt(ruleset, mine, against) : undefined),
    [ruleset, mine, against],
  );

  const start = () => {
    stop.current?.();
    const plan: TestPlan = { mine, against, games };
    setRun({
      plan,
      tallies: against.map(emptyTally),
      done: 0,
      started: Date.now(),
      state: "running",
    });
    const end = (state: Run["state"]) => setRun((r) => r && { ...r, state });
    stop.current = runTest(
      ruleset,
      plan,
      { bot: study.bot, maxPlies: study.maxPlies, seed: Math.floor(Math.random() * 2 ** 32) },
      {
        onGame: (game, reply) =>
          setRun(
            (r) =>
              r && {
                ...r,
                done: r.done + 1,
                tallies: r.tallies.map((t, i) =>
                  i === game.opponent ? addGame(t, game, reply) : t,
                ),
              },
          ),
        onDone: () => end("done"),
        onFail: () => end("failed"),
      },
    );
  };

  if (building) {
    const other = building === "against";
    return (
      <>
        <button type="button" onClick={() => setBuilding(undefined)}>
          Back to the test
        </button>
        <SetupBuilder
          ruleset={ruleset}
          title={other ? "Build a setup to play against" : "Build a setup to test"}
          presets={presets}
          store={store}
          initial={other ? againstChoice?.setup.pieces : mine.pieces}
          doneLabel={other ? "Play against this setup" : "Test this setup"}
          onDone={(pieces) => {
            setBuilt((b) => ({ ...b, [building]: pieces }));
            setSaved(loadSetups(store));
            (other ? setAgainstKey : setMineKey)(`own:${BUILT[building]}`);
            setBuilding(undefined);
          }}
        />
      </>
    );
  }

  const rows = run ? testRows(run.plan, run.tallies) : [];
  const total = run ? run.plan.games * run.plan.against.length : 0;
  const left = run && timeLeft(run.done, total, Date.now() - run.started);
  return (
    <>
      <p>
        Play a setup against the presets, or against another one of your own, and see how it does.
        The computer plays both sides here on your device, with the same strength as the main study
        above, so your numbers can be compared with the presets&apos;. Nothing is sent anywhere.
      </p>
      <div className="setup-test">
        <div className="setup-test-side">
          <label className="field">
            Setup to test
            <select
              value={mineChoice.key}
              disabled={running}
              onChange={(e) => setMineKey(e.target.value)}
            >
              <Choices choices={choices} />
            </select>
          </label>
          <button type="button" disabled={running} onClick={() => setBuilding("mine")}>
            Build one to test
          </button>
          <SetupPicture ruleset={ruleset} name={mine.name} pieces={mine.pieces} />
        </div>
        <div className="setup-test-side">
          <label className="field">
            Against
            <select
              value={againstChoice?.key ?? ALL}
              disabled={running}
              onChange={(e) => setAgainstKey(e.target.value)}
            >
              <option value={ALL}>Every preset</option>
              <Choices choices={choices} />
            </select>
          </label>
          <button type="button" disabled={running} onClick={() => setBuilding("against")}>
            Build one to play against
          </button>
          {againstChoice ? (
            <SetupPicture
              ruleset={ruleset}
              name={againstChoice.setup.name}
              pieces={againstChoice.setup.pieces}
            />
          ) : (
            <p className="hint">{against.map((s) => s.name).join(", ")}.</p>
          )}
        </div>
      </div>
      {!request && (
        <p role="alert">Those are the same setup, or mirror images. Pick two different ones.</p>
      )}
      <div className="setup-test-form">
        <label className="field">
          Games against each
          <select
            value={games}
            disabled={running}
            onChange={(e) => setGames(Number(e.target.value))}
          >
            {TEST_SIZES.map((n, i) => (
              <option key={n} value={n}>
                {n} ({["a quick look", "a fair test", "a thorough test"][i]})
              </option>
            ))}
          </select>
        </label>
        {running ? (
          <button
            type="button"
            onClick={() => {
              stop.current?.();
              setRun((r) => r && { ...r, state: "stopped" });
            }}
          >
            Stop the test
          </button>
        ) : (
          <button type="button" className="primary" disabled={!request} onClick={start}>
            Start the test
          </button>
        )}
      </div>
      {run && (
        <section aria-label="Your test" className="test-results">
          <h3>
            {run.plan.mine.name} against{" "}
            {run.plan.against.length === 1 ? run.plan.against[0]!.name : "the presets"}
          </h3>
          <progress max={total} value={run.done} aria-label="Games played" />
          <p>
            {run.done} of {total} games played{run.state === "stopped" ? ", then stopped" : ""}
            {running && left ? `, ${left}` : ""}.
            {running && " Keep this page open; leaving it stops the test."}
          </p>
          {run.state === "failed" && (
            <p role="alert">
              This browser could not run the games in the background. Try a current version of
              Chrome, Edge, Firefox or Safari.
            </p>
          )}
          {rows.length > 0 && <TestTable rows={rows} />}
          {rows.length > 0 && (
            <p className="hint">
              The likely range is where the true win rate most probably lies; more games narrow it.
            </p>
          )}
          {rows.length > 0 && !running && (
            <CopyPrompt text={testPrompt(ruleset, run.plan, rows, study.bot, study)} />
          )}
        </section>
      )}
      {request && (
        <>
          <h3>Have an AI run the test</h3>
          <p>
            This prompt holds the full rules and the setups chosen above, and asks an AI to play the
            games itself and explain the result. It needs an AI that can run code; any other is told
            to say so instead of making up numbers. The AI writes its own computer player, so expect
            its win rates to differ from ours.
          </p>
          <CopyPrompt
            text={request}
            label="Copy test prompt"
            copiedLabel="Test prompt copied"
            hint="For an AI chat that can run code."
            pasteHint="Paste it into an AI chat that can run code."
          />
        </>
      )}
    </>
  );
}

function Choices({ choices }: { choices: ReturnType<typeof testChoices> }) {
  const group = (own: boolean) =>
    choices
      .filter((c) => c.own === own)
      .map((c) => (
        <option key={c.key} value={c.key}>
          {c.setup.name}
        </option>
      ));
  const mine = group(true);
  return (
    <>
      {mine.length > 0 && <optgroup label="Yours">{mine}</optgroup>}
      <optgroup label="Presets">{group(false)}</optgroup>
    </>
  );
}

export function Setups({
  ruleset,
  store,
  initial,
  onClose,
  onPlay,
}: {
  ruleset: ResolvedRuleset;
  store: KeyValueStore;
  /** Open on the test, with this setup chosen. */
  initial?: Pieces;
  onClose: () => void;
  onPlay: (pieces: Pieces) => void;
}) {
  const [chosen, setChosen] = useState<{ setup?: NamedSetup; n: number }>(() => ({
    n: 0,
    ...(initial && { setup: { name: BUILT.mine, pieces: initial } }),
  }));
  const [running, setRunning] = useState(false);
  const mayStop = () => !running || window.confirm("Stop the test that is running?");
  const test = useRef<HTMLElement>(null);
  useEffect(() => {
    if (chosen.setup) test.current?.scrollIntoView({ block: "start" });
  }, [chosen]);
  return (
    <section aria-label="Setups" className="setups">
      <PageHead title="Setups" onBack={() => mayStop() && onClose()} />
      <PresetResults
        ruleset={ruleset}
        onPlay={(p) => mayStop() && onPlay(p.pieces)}
        onTest={(p) =>
          mayStop() && setChosen((c) => ({ setup: { name: p.name, pieces: p.pieces }, n: c.n + 1 }))
        }
      />
      <section ref={test} aria-labelledby="test-title">
        <h2 id="test-title">Test a setup</h2>
        <SetupTest
          key={chosen.n}
          ruleset={ruleset}
          store={store}
          initial={chosen.setup}
          onRunning={setRunning}
        />
      </section>
    </section>
  );
}
