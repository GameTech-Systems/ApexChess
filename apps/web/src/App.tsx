import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { CONTACT_EMAIL } from "./contact";
import { FEEDBACK_URL } from "./beta";
import {
  catalog,
  chooseSetup,
  inCheck,
  legalMoves,
  newRecord,
  resolveRuleset,
  result,
  seededRandom,
  type GameRecord,
  type Pieces,
  type Move,
  type Side,
} from "@apexchess/engine";
import { follow } from "@apexchess/online";
import { About } from "./About";
import { Account } from "./Account";
import { Board } from "./Board";
import { BoardOptions, useMoveSound } from "./BoardOptions";
import { outcomeText, sideName } from "./ending";
import { Events } from "./Event";
import { parseEventHash } from "./event";
import { Home, type Opponent, type Panel, type SetupChoice } from "./Home";
import { Logo } from "./Logo";
import { MoveList } from "./MoveList";
import { advance, lastMoveText, moveSquares } from "./moves";
import { useOnline } from "./offline";
import { Online } from "./Online";
import { loadTicket, parseRoomHash, saveTicket } from "./online";
import type { PieceStyle } from "./PieceIcon";
import { presetName, presets } from "./presets";
import { Promotion, type PendingPromotion } from "./Promotion";
import { clearGame, loadGame, saveGame } from "./savedGame";
import type { KeyValueStore } from "./savedSetups";
import { Privacy } from "./Privacy";
import { type Resume } from "./playOn";
import { Replay } from "./Replay";
import { SITE } from "./pageHtml";
import { ROUTE_PATHS, ROUTE_TITLES, routeOf, type Route } from "./routes";
import { Rules } from "./Rules";
import { copyText, downloadPgn, gameLink, parseShare } from "./share";
import { Leaderboard } from "./Leaderboard";
import { Stats } from "./Stats";
import { Terms } from "./Terms";
import { Tutorial } from "./Tutorial";
import { EASIEST_LEVEL } from "./tutorial";
import { piecesInDanger, undoMoves } from "./playAids";
import { SetupBuilder } from "./SetupBuilder";
import { Setups } from "./Setups";
import { DEFAULT_LEVEL, levels, thinkMove, type Level } from "./computer";
import { seatOf, setupsForGame } from "./seats";
import {
  DEFAULT_DARK_SQUARE,
  darkSquareColors,
  promotionChoices,
  targetsFrom,
  type DarkSquareColor,
} from "./hotseat";
import "./board.css";

const ruleset = resolveRuleset(catalog, "standard");
const current = { id: ruleset.id, version: ruleset.version };
const defaultSetup = ruleset.setup.default.pieces;
const store = (() => {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => undefined };
  }
})();

/** The header menu (Home comes first); Tournaments, Stats, Leaderboards and Account live in the home page's More section. */
const NAV: [Route, string][] = [
  ["rules", "Rules"],
  ["about", "About"],
];

/** Public source repository and the build's third-party license file (see NOTICE). */
const SOURCE_URL = "https://github.com/GameTech-Systems/ApexChess";
const LICENSES_URL = "/third-party-licenses.txt";

/** Seeds differ per game; the engine stays deterministic for a given seed. */
const newRandom = () => seededRandom(Math.floor(Math.random() * 2 ** 32));

type Mode = Opponent;

/** `storage` is this device's store; tests pass their own. */
export function App({
  initialMode,
  initialSetup = "custom",
  storage = store,
}: {
  initialMode?: Mode;
  initialSetup?: SetupChoice;
  storage?: KeyValueStore;
}) {
  // An invitation to a private room (`#room=CODE`): lock a setup, then join it.
  const [invite, setInvite] = useState(() =>
    typeof window === "undefined" ? undefined : parseRoomHash(window.location.hash),
  );
  // A saved room ticket means a game in progress: go straight back to it.
  const [mode, setMode] = useState(
    () => initialMode ?? (loadTicket(storage) || invite ? "online" : undefined),
  );
  const [setupChoice, setSetupChoice] = useState<SetupChoice>(initialSetup);
  const [level, setLevel] = useState<Level>(DEFAULT_LEVEL);
  // A setup picked on the Setups page: the next computer game starts with it.
  const [picked, setPicked] = useState<Pieces>();
  // A setup sent from the builder to the Setups page's test.
  const [toTest, setToTest] = useState<Pieces>();
  // A game carried on from a replay (D26); used by the computer and two-player screens until cleared.
  const [resume, setResume] = useState<Resume>();
  // Pages opened over the current view; closing one goes back to what was under it.
  const [panels, setPanels] = useState<Panel[]>(() => {
    const r = routeOf(typeof window === "undefined" ? "/" : window.location.pathname);
    return r && r !== "tournaments" ? [r] : [];
  });
  // Bumped by Home so everything below starts over.
  const [round, setRound] = useState(0);
  const busy = useRef<string>();
  const setBusy = useCallback((why: string | undefined) => {
    busy.current = why;
  }, []);
  // A share link opens straight to its setup or replay; the fragment never reaches the server.
  const [shared, setShared] = useState(() =>
    parseShare(ruleset, typeof window === "undefined" ? "" : window.location.hash),
  );
  // An event link (D20) opens its event page; `{}` is the tournaments start screen.
  const [events, setEvents] = useState<{ code?: string } | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    const code = parseEventHash(window.location.hash);
    if (code) return { code };
    return routeOf(window.location.pathname) === "tournaments" ? {} : undefined;
  });
  const clearHash = () => {
    if (window.location.hash)
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
  };
  const closeShared = () => {
    clearHash();
    setShared(undefined);
  };
  const open = (panel: Panel) => {
    if (panel === "setups") setToTest(undefined);
    setPanels((p) => [...p.filter((x) => x !== panel), panel]);
  };
  const testSetup = (pieces: Pieces) => {
    open("setups");
    setToTest(pieces);
  };
  const close = () => setPanels((p) => p.slice(0, -1));
  const panel = panels.at(-1);
  const online = useOnline();

  // Each page has its own address. The address follows what is on screen, and Back or Forward
  // (popstate) puts the matching page on screen again.
  const route: Route | undefined =
    panel ?? (events && !shared && !mode ? "tournaments" : undefined);
  // A game has its own history entry (marked `game`), so Back leaves the game, not the site.
  const playing = useRef(false);
  playing.current = Boolean(mode);
  useEffect(() => {
    if (parseRoomHash(window.location.hash)) clearHash(); // read already; Back must not invite again
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const path = route ? ROUTE_PATHS[route] : "/";
    if (window.location.pathname !== path)
      history.pushState(
        playing.current ? { game: true } : null,
        "",
        path + window.location.search + window.location.hash,
      );
    const meta = ROUTE_TITLES[route ?? "home"];
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", SITE + path);
  }, [route]);
  useEffect(() => {
    if (mode && !history.state?.game) history.pushState({ game: true }, "", window.location.href);
  }, [mode]);
  useEffect(() => {
    const onPop = () => {
      if (window.location.hash === "#content") return; // the skip link, not a page
      const room = parseRoomHash(window.location.hash);
      if (room) {
        clearHash();
        setInvite(room);
        setPanels([]);
        setShared(undefined);
        setEvents(undefined);
        setMode("online");
        setRound((n) => n + 1);
        return;
      }
      if (!history.state?.game) {
        // Out of the game: it stays on this device (or the server) to carry on from the home page.
        setMode(undefined);
        setResume(undefined);
        setInvite(undefined);
      }
      const r = routeOf(window.location.pathname);
      setPanels(r && r !== "tournaments" ? [r] : []);
      if (r === "tournaments") setEvents((e) => e ?? {});
      else if (!parseEventHash(window.location.hash)) setEvents(undefined);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const goHome = (e?: MouseEvent) => {
    e?.preventDefault();
    if (busy.current && !window.confirm(busy.current)) return;
    clearHash();
    busy.current = undefined;
    setShared(undefined);
    setEvents(undefined);
    setPanels([]);
    setMode(undefined);
    setResume(undefined);
    setInvite(undefined);
    setRound((n) => n + 1);
  };

  // The game against the computer or on one screen is kept here until it ends or another starts.
  const kept = useMemo(
    () => (mode ? undefined : loadGame(storage, ruleset)),
    // `round` changes when Home starts everything over.
    [mode, round, storage],
  );
  // A seat in an online game. Read after the game's page has closed: a finished game drops its ticket.
  const [seat, setSeat] = useState(false);
  useEffect(() => setSeat(!mode && Boolean(loadTicket(storage))), [mode, round, storage]);
  const mayReplace = () =>
    !loadGame(storage, ruleset) ||
    window.confirm("Start a new game? It replaces your unfinished game.");
  const keep = useCallback(
    (r: Resume | undefined) => {
      if (r && (mode === "computer" || mode === "hotseat"))
        return saveGame(storage, { opponent: mode, level, resume: r });
      clearGame(storage);
      return true;
    },
    [storage, mode, level],
  );
  const unfinished = [
    ...(seat && online
      ? [
          {
            label: "Return to your online game",
            note: "Your seat is kept.",
            onClick: () => setMode("online"),
          },
        ]
      : []),
    ...(kept
      ? [
          {
            label: "Continue your game",
            note: `${kept.opponent === "computer" ? `Against the computer (${levels[kept.level].label})` : "Two players, one screen"}, ${kept.resume.record.moves.length} moves played.`,
            onClick: () => {
              setResume(kept.resume);
              setSetupChoice("custom");
              setLevel(kept.level);
              setMode(kept.opponent);
            },
          },
        ]
      : []),
  ];

  // Open a page from the site menu: it replaces whatever page is open, and leaves any game as is.
  const go = (r: Route) => {
    if (r === "tournaments") {
      if (busy.current && !window.confirm(busy.current)) return;
      busy.current = undefined;
      setPanels([]);
      setEvents({});
      return;
    }
    setEvents(undefined);
    setPanels([r]);
  };

  const view = shared ? `shared-${shared.kind}` : events ? "events" : (mode ?? "home");
  // Each new page starts at the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, panel, round]);

  let content;
  if (shared?.kind === "game")
    content = (
      <main>
        <Replay
          ruleset={shared.ruleset}
          record={shared.record}
          ending={shared.ending}
          onClose={closeShared}
          playOn={{
            live: ruleset,
            start: (r, opponent, lvl) => {
              if (!mayReplace()) return;
              clearHash();
              setShared(undefined);
              setEvents(undefined);
              setPanels([]);
              setResume(r);
              setSetupChoice("custom");
              setLevel(lvl);
              setMode(opponent);
            },
          }}
        />
      </main>
    );
  else if (shared?.kind === "setup")
    content = (
      <main>
        <SetupBuilder
          ruleset={ruleset}
          title="Shared setup"
          presets={presets}
          store={storage}
          initial={shared.pieces}
          onTest={testSetup}
          onDone={closeShared}
        />
      </main>
    );
  else if (events)
    content = (
      <Events
        initial={events.code}
        ruleset={ruleset}
        store={storage}
        onPlay={(ticket) => {
          // The game takes over the page; a reload rejoins it from the saved ticket.
          clearHash();
          saveTicket(storage, ticket);
          setEvents(undefined);
          setMode("online");
        }}
        onExit={() => setEvents(undefined)}
      />
    );
  else if (!mode)
    content = (
      <main className="wide">
        <Home
          ruleset={ruleset}
          initialLevel={level}
          unfinished={unfinished}
          onStart={(opponent, setup, lvl) => {
            if (opponent !== "online" && !mayReplace()) return;
            setResume(undefined);
            setPicked(undefined);
            setSetupChoice(setup);
            setLevel(lvl);
            setMode(opponent);
          }}
          onOpen={open}
          onEvents={() => setEvents({})}
          onImport={setShared}
          online={online}
        />
      </main>
    );
  else if (mode === "online")
    content = (
      <Online
        ruleset={ruleset}
        presets={presets}
        store={storage}
        setup={setupChoice === "default" && !invite ? defaultSetup : undefined}
        invite={invite}
        onInviteDone={() => setInvite(undefined)}
        onBusy={setBusy}
        onExit={() => {
          setInvite(undefined);
          setMode(undefined);
        }}
        onEvent={(code) => {
          setMode(undefined);
          setEvents({ code });
        }}
      />
    );
  else
    content =
      mode === "computer" ? (
        <VsComputer
          level={level}
          useDefault={setupChoice === "default"}
          picked={picked}
          onTest={testSetup}
          resume={resume}
          onChangeSetups={() => setMode(undefined)}
          onBusy={setBusy}
          onKeep={keep}
        />
      ) : (
        <HotSeat
          useDefault={setupChoice === "default"}
          onTest={testSetup}
          resume={resume}
          onBusy={setBusy}
          onKeep={keep}
        />
      );

  let page;
  // The tutorial ends in a game against the easiest computer, both sides in the default setup.
  const playFromTutorial = () => {
    if (busy.current ? !window.confirm(busy.current) : !mayReplace()) return;
    clearHash();
    busy.current = undefined;
    setShared(undefined);
    setEvents(undefined);
    setPanels([]);
    setResume(undefined);
    setPicked(undefined);
    setSetupChoice("default");
    setLevel(EASIEST_LEVEL);
    setMode("computer");
    setRound((n) => n + 1);
  };
  const playPicked = (pieces: Pieces) => {
    if (busy.current ? !window.confirm(busy.current) : !mayReplace()) return;
    clearHash();
    busy.current = undefined;
    setShared(undefined);
    setEvents(undefined);
    setInvite(undefined);
    setPanels([]);
    setResume(undefined);
    setPicked(pieces);
    setSetupChoice("custom");
    setMode("computer");
    setRound((n) => n + 1);
  };

  if (panel === "rules")
    page = (
      <Rules
        ruleset={ruleset}
        onClose={close}
        onTutorial={() => open("tutorial")}
        onSetups={() => open("setups")}
      />
    );
  else if (panel === "tutorial")
    page = <Tutorial ruleset={ruleset} store={storage} onClose={close} onPlay={playFromTutorial} />;
  else if (panel === "setups")
    page = (
      <Setups
        ruleset={ruleset}
        store={storage}
        initial={toTest}
        onClose={close}
        onPlay={playPicked}
      />
    );
  else if (panel === "privacy") page = <Privacy onClose={close} />;
  else if (panel === "terms") page = <Terms onClose={close} />;
  else if (panel === "about") page = <About onClose={close} onOpen={open} />;
  else if (panel === "stats") page = <Stats onClose={close} current={current} />;
  else if (panel === "leaderboard") page = <Leaderboard onClose={close} />;
  else if (panel === "account")
    page = <Account store={storage} onClose={close} onTerms={() => open("terms")} />;

  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <header className="topbar">
        <a className="brand" href="/" onClick={goHome} aria-label="Apex Chess home">
          <Logo size={34} />
          <span>Apex Chess</span>
        </a>
        <nav aria-label="Site">
          <a href="/" onClick={goHome} aria-current={route || mode || shared ? undefined : "page"}>
            Home
          </a>
          {NAV.map(([r, label]) => (
            <a
              key={r}
              href={ROUTE_PATHS[r]}
              aria-current={route === r ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                go(r);
              }}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>
      <div id="content" className="view" key={`${view}-${round}`} hidden={Boolean(page)}>
        {content}
      </div>
      {page && (
        <div className="view" key={`panel-${panel}`}>
          {panel === "account" ? page : <main className="page">{page}</main>}
        </div>
      )}
      <footer className="site-footer">
        <nav aria-label="About">
          <a href="/" onClick={goHome}>
            Home
          </a>
          <button type="button" className="link" onClick={() => open("rules")}>
            Rules
          </button>
          <button type="button" className="link" onClick={() => open("privacy")}>
            Privacy
          </button>
          <button type="button" className="link" onClick={() => open("terms")}>
            Terms
          </button>
          <button type="button" className="link" onClick={() => open("about")}>
            About
          </button>
          <a href={FEEDBACK_URL} rel="noopener noreferrer" target="_blank">
            Beta feedback
          </a>
          <a href={LICENSES_URL}>Third-party licenses</a>
          <a href={SOURCE_URL} rel="noopener noreferrer" target="_blank">
            Source code
          </a>
          <a href={`mailto:${CONTACT_EMAIL}`} target="_blank" rel="noopener noreferrer">
            {CONTACT_EMAIL}
          </a>
        </nav>
        <p>
          © 2026 Duke Johnson. Apex Chess™ and the turned-board logo are trademarks of Duke Johnson.
          The code and rules are source-available under the PolyForm Shield License 1.0.0; they are
          not open source.
        </p>
      </footer>
    </>
  );
}

/**
 * The player builds a setup, picks one, or takes the default. Against the default the computer
 * plays the default too; otherwise it picks a legal preset, revealed when the game starts.
 */
function VsComputer({
  level,
  useDefault,
  picked,
  onTest,
  resume: resumeFrom,
  onChangeSetups,
  onBusy,
  onKeep,
}: {
  level: Level;
  useDefault?: boolean;
  /** The player's setup, already chosen on the Setups page. */
  picked?: Pieces;
  onTest?: (pieces: Pieces) => void;
  resume?: Resume;
  onChangeSetups: () => void;
  onBusy?: (why: string | undefined) => void;
  onKeep?: Keep;
}) {
  const computerSetup = () =>
    chooseSetup(
      ruleset,
      presets.map((p) => p.pieces),
      newRandom(),
    );
  // Changing setups ends the carried-on game: later games start fresh.
  const [resume, setResume] = useState(resumeFrom);
  const [setups, setSetups] = useState<[Pieces, Pieces] | undefined>(() =>
    resume
      ? resume.setups
      : useDefault
        ? [defaultSetup, defaultSetup]
        : picked && [picked, computerSetup()],
  );
  if (!setups) {
    return (
      <main>
        <SetupBuilder
          ruleset={ruleset}
          title="Build your setup"
          presets={presets}
          store={store}
          side={seatOf(0, 0)}
          doneLabel="Start the game"
          onTest={onTest}
          onDone={(pieces) => setSetups([pieces, computerSetup()])}
        />
      </main>
    );
  }
  return (
    <Game
      setups={setups}
      onChangeSetups={
        useDefault || picked || resume
          ? () => {
              setResume(undefined);
              setSetups(undefined);
            }
          : onChangeSetups
      }
      resume={resume}
      computer={level}
      onBusy={onBusy}
      onKeep={onKeep}
    />
  );
}

/** D14: each player builds a setup from their own seat while the other looks away; both are revealed at the start. */
function HotSeat({
  useDefault,
  onTest,
  resume: resumeFrom,
  onBusy,
  onKeep,
}: {
  useDefault?: boolean;
  onTest?: (pieces: Pieces) => void;
  resume?: Resume;
  onBusy?: (why: string | undefined) => void;
  onKeep?: Keep;
}) {
  const [resume, setResume] = useState(resumeFrom);
  const [built, setBuilt] = useState<Pieces[]>(() =>
    resume ? resume.setups : useDefault ? [defaultSetup, defaultSetup] : [],
  );
  if (built.length < 2) {
    const player = built.length as 0 | 1;
    const side = seatOf(player, 0);
    return (
      <main>
        <SetupBuilder
          key={player}
          ruleset={ruleset}
          title={`Player ${player + 1}: build your setup (Player ${player === 0 ? 2 : 1}, look away)`}
          hint={`Player ${player + 1} plays ${side} in the first game. The board is shown from your seat, with your own coordinates.`}
          presets={presets}
          store={store}
          side={side}
          doneLabel={player === 0 ? "Done: hand over to Player 2" : "Start the game"}
          onTest={onTest}
          onDone={(pieces) => setBuilt([...built, pieces])}
        />
      </main>
    );
  }
  return (
    <Game
      setups={built as [Pieces, Pieces]}
      resume={resume}
      onChangeSetups={() => {
        setResume(undefined);
        setBuilt([]);
      }}
      onBusy={onBusy}
      onKeep={onKeep}
    />
  );
}

/** Keep an unfinished game on this device, or drop the kept one; false if the browser refuses. */
type Keep = (game: Resume | undefined) => boolean;

/** With `computer`, Player 2 is the computer at that level. */
export function Game({
  setups,
  onChangeSetups,
  computer,
  resume,
  onBusy,
  onKeep,
}: {
  setups: readonly [Pieces, Pieces];
  onChangeSetups: () => void;
  /** Carry on a replayed game: its moves so far, and the game number that seats player 1 (D26). */
  resume?: Resume;
  computer?: Level;
  /** Told when leaving would lose a game in progress (a reason), and when it would not. */
  onBusy?: (why: string | undefined) => void;
  /** Called after every move, so a reload or Back does not lose the game. */
  onKeep?: Keep;
}) {
  // D15: players alternate sides on rematch; `games` counts finished-or-abandoned games.
  const [games, setGames] = useState(resume?.game ?? 0);
  const start = (n: number) => {
    const { light, dark } = setupsForGame(setups, n);
    return newRecord(ruleset, light, dark);
  };
  const [record, setRecord] = useState<GameRecord>(() => resume?.record ?? start(games));
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<PendingPromotion>();
  const [dark, setDark] = useState<DarkSquareColor>(DEFAULT_DARK_SQUARE);
  const [look, setLook] = useState<PieceStyle>("figures");
  const [flip, setFlip] = useState(true);
  const [showMoves, setShowMoves] = useState(true);
  const [showDanger, setShowDanger] = useState(false);
  const [sound, setSound] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showReplay, setShowReplay] = useState(false);
  const [copied, setCopied] = useState(false);
  const random = useMemo(newRandom, []);
  const setupNames = useMemo(() => {
    const [a, b] = setups.map((s) => presetName(ruleset, s) ?? "custom");
    if (computer) return ` Your setup: ${a}. The computer's: ${b}.`;
    return ` Setups: ${a} and ${b}.`;
  }, [setups, computer]);

  const game = useMemo(() => follow(ruleset, record), [record]);
  const res = result(ruleset, game);
  const pos = game.position;
  const moves = useMemo(() => legalMoves(ruleset, pos), [pos]);
  const over = res.status !== "ongoing";
  const computerSide = computer ? seatOf(1, games) : undefined;
  const computerTurn = !over && pos.turn === computerSide;
  const view: Side = computer ? seatOf(0, games) : flip ? pos.turn : "light";
  const targets = selected && showMoves ? targetsFrom(moves, selected) : undefined;
  const danger = useMemo(
    () => (showDanger ? piecesInDanger(ruleset, pos, view) : undefined),
    [showDanger, pos, view],
  );
  const lastMove = moveSquares(record.moves.at(-1));
  const checked = inCheck(ruleset, pos)
    ? Object.entries(pos.squares).find(
        ([, p]) => p.side === pos.turn && ruleset.pieces.pieces[p.piece]?.royal,
      )?.[0]
    : undefined;

  const commit = (move: Move) => {
    setRecord(advance(ruleset, record, move));
    setSelected(undefined);
    setPending(undefined);
  };

  const moveCount = record.moves.length;
  const inProgress = moveCount > 0 && !over;
  useEffect(() => {
    const kept = onKeep?.(
      inProgress ? { record, setups: [setups[0], setups[1]], game: games } : undefined,
    );
    onBusy?.(inProgress && !kept ? "Leave this game? It is not saved." : undefined);
  }, [inProgress, record, setups, games, onKeep, onBusy]);
  useEffect(() => () => onBusy?.(undefined), [onBusy]);

  useMoveSound(record.moves, over, sound);

  // The search runs in a Web Worker; the short delay lets the player's move show first.
  useEffect(() => {
    if (!computerTurn) return;
    let cancel = () => {};
    let live = true;
    const timer = setTimeout(() => {
      const seed = Math.floor(random() * 2 ** 32);
      const thinking = thinkMove({ ruleset, game, level: computer!, seed });
      cancel = thinking.cancel;
      void thinking.move.then((move) => {
        if (live && move) setRecord((r) => advance(ruleset, r, move));
      });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
      cancel();
    };
  }, [computerTurn, game, computer, random]);

  const cancelPromotion = () => {
    setSelected(undefined);
    setPending(undefined);
  };

  const onSquareClick = (square: string) => {
    if (over || computerTurn) return;
    if (pending) return cancelPromotion();
    if (selected && targets?.has(square)) {
      const choices = promotionChoices(moves, selected, square);
      if (choices.length) return setPending({ from: selected, to: square, choices });
      return commit(moves.find((m) => m.from === selected && m.to === square)!);
    }
    const own = pos.squares[square]?.side === pos.turn && moves.some((m) => m.from === square);
    setSelected(own && square !== selected ? square : undefined);
  };

  // Online play will not offer undo; here it takes back the last move (and the computer's reply).
  const undo = () => {
    setRecord(undoMoves(record, computer ? (computerSide === "light" ? 1 : 0) : undefined));
    setSelected(undefined);
    setPending(undefined);
  };

  const rematch = () => {
    if (inProgress && !window.confirm("Restart this game? Its moves will be lost.")) return;
    const next = over ? games + 1 : games;
    setRecord(start(next));
    setGames(next);
    setSelected(undefined);
    setPending(undefined);
  };

  if (showRules)
    return (
      <main>
        <Rules ruleset={ruleset} onClose={() => setShowRules(false)} />
      </main>
    );

  if (showReplay)
    return (
      <main>
        <Replay ruleset={ruleset} record={record} onClose={() => setShowReplay(false)} />
      </main>
    );

  return (
    <main className="game" style={{ "--sq-dark": darkSquareColors[dark] } as React.CSSProperties}>
      <Board
        board={ruleset.board}
        position={pos}
        view={view}
        pieceSet={ruleset.pieces}
        onSquareClick={onSquareClick}
        selected={selected}
        targets={targets}
        lastMove={lastMove}
        look={look}
        checked={checked}
        danger={danger}
      />
      <div className="game-side">
        <p role="status" className="status">
          {over
            ? outcomeText(res)
            : `${sideName(pos.turn)} to move${checked ? " (check)" : ""}${computerTurn ? ", computer thinking" : ""}.`}{" "}
          <span className="last-move">{lastMoveText(record.moves, ruleset.firstToMove)}</span>
        </p>
        <p className="seats">
          {computer
            ? `You play ${seatOf(0, games)}, the computer (${levels[computer].label}) plays ${seatOf(1, games)}.`
            : `Player 1 plays ${seatOf(0, games)}, Player 2 plays ${seatOf(1, games)}.`}
          {setupNames}
        </p>
        {pending && (
          <Promotion pending={pending} moves={moves} onChoose={commit} onCancel={cancelPromotion} />
        )}
        <div className="controls">
          <button type="button" onClick={rematch}>
            {over ? `Rematch (game ${games + 2})` : "Restart"}
          </button>
          <button type="button" onClick={undo} disabled={record.moves.length === 0 || computerTurn}>
            Undo
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                !inProgress ||
                window.confirm("Set up a new game? It replaces this one once it starts.")
              )
                onChangeSetups();
            }}
          >
            New setups
          </button>
          <button type="button" onClick={() => setShowRules(true)}>
            Rules
          </button>
          <button type="button" onClick={() => setShowReplay(true)} disabled={!record.moves.length}>
            Replay
          </button>
          <button
            type="button"
            disabled={!record.moves.length}
            onClick={async () => {
              const url = location.origin + location.pathname + gameLink(ruleset, record);
              setCopied(await copyText(url));
            }}
          >
            {copied ? "Link copied" : "Copy game link"}
          </button>
          <button
            type="button"
            disabled={!record.moves.length}
            onClick={() => downloadPgn(ruleset, record)}
          >
            Download PGN
          </button>
        </div>
        <div className="controls toggles">
          {!computer && (
            <label>
              <input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} />{" "}
              Turn the board each move
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={showMoves}
              onChange={(e) => setShowMoves(e.target.checked)}
            />{" "}
            Show legal moves
          </label>
          <label>
            <input
              type="checkbox"
              checked={showDanger}
              onChange={(e) => setShowDanger(e.target.checked)}
            />{" "}
            Show pieces in danger
          </label>
          <BoardOptions
            sound={sound}
            onSound={setSound}
            dark={dark}
            onDark={setDark}
            look={look}
            onLook={setLook}
          />
        </div>
        <h2 className="moves-title">Moves</h2>
        <MoveList moves={record.moves} first={ruleset.firstToMove} />
      </div>
    </main>
  );
}
