import { useEffect, useMemo, useRef, useState } from "react";
import {
  inCheck,
  legalMoves,
  moveText,
  type GameRecord,
  type Move,
  type Pieces,
  type ResolvedRuleset,
} from "@apexchess/engine";
import {
  TIME_CONTROLS,
  follow,
  timeControl,
  type ClientMessage,
  type Lock,
  type RoomView,
  type Ticket,
} from "@apexchess/online";
import { Board } from "./Board";
import { BoardOptions, useMoveSound } from "./BoardOptions";
import { offBoard } from "./ending";
import { MoveList } from "./MoveList";
import { lastMoveText, moveSquares } from "./moves";
import type { PieceStyle } from "./PieceIcon";
import { Promotion, type PendingPromotion } from "./Promotion";
import { ROUTE_TITLES } from "./routes";
import { copyText, downloadPgn, gameLink } from "./share";
import { SetupBuilder, type Preset } from "./SetupBuilder";
import {
  DEFAULT_DARK_SQUARE,
  darkSquareColors,
  promotionChoices,
  targetsFrom,
  type DarkSquareColor,
} from "./hotseat";
import {
  apiUrl,
  clearTicket,
  clockText,
  endText,
  loadTicket,
  loadTimeControl,
  lockFor,
  parseServerMessage,
  seekMessage,
  reconnectDelay,
  requestTicket,
  roomLink,
  saveTicket,
  saveTimeControl,
  turnTitle,
} from "./online";
import type { KeyValueStore } from "./savedSetups";
import { loadSession } from "./account";
import { Field, PageHead } from "./Page";

interface Props {
  ruleset: ResolvedRuleset;
  presets: Preset[];
  store: KeyValueStore;
  onExit: () => void;
  /** Leaving an event game (D20) goes back to its event page. */
  onEvent?: (code: string) => void;
  /** The code from an invitation link: locking a setup joins that private room. */
  invite?: string;
  /** The invitation was used, or did not work out. */
  onInviteDone?: () => void;
  /** Told while a seat is held in a game that goes on without the player (a reason), and when not. */
  onBusy?: (why: string | undefined) => void;
  /** A setup chosen before arriving (the default setup from the home page): go straight to the lobby. */
  setup?: Pieces;
}

/** Online play: lock a setup (D13), find an opponent, play. A saved ticket rejoins the room after a reload. */
export function Online({
  ruleset,
  presets,
  store,
  onExit,
  onEvent,
  invite,
  onInviteDone,
  onBusy,
  setup: chosen,
}: Props) {
  const [ticket, setTicket] = useState(() => loadTicket(store));
  const [setup, setSetup] = useState<Pieces | undefined>(chosen);
  const [notice, setNotice] = useState<string>();
  const [tc, setTc] = useState(() => loadTimeControl(store));
  const [joining, setJoining] = useState(false);
  const take = (t: Ticket) => {
    saveTicket(store, t);
    setTicket(t);
  };
  const accept = (pieces: Pieces) => {
    setJoining(true);
    requestTicket(
      fetch,
      apiUrl(location, `/api/rooms/${invite}/join`),
      lockFor(ruleset, pieces, tc),
    )
      .then(take)
      .catch((e: Error) => {
        // Say why in the lobby, with the setup still locked, so another way in is one tap away.
        setNotice(`Could not join room ${invite}. ${e.message}`);
        setSetup(pieces);
      })
      .finally(() => {
        setJoining(false);
        onInviteDone?.();
      });
  };
  if (ticket && invite && invite !== ticket.room)
    return (
      <main className="page">
        <section aria-label="Two rooms" className="form-page">
          <h1>You are already in a game</h1>
          <p>
            You opened an invitation to room {invite}, but your seat in room {ticket.room} is still
            kept.
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={onInviteDone}>
              Return to room {ticket.room}
            </button>
            <button
              type="button"
              onClick={() => {
                clearTicket(store);
                setTicket(undefined);
              }}
            >
              Give up that seat and join room {invite}
            </button>
          </div>
        </section>
      </main>
    );
  if (ticket)
    return (
      <OnlineRoom
        ticket={ticket}
        ruleset={ruleset}
        presets={presets}
        store={store}
        onBusy={onBusy}
        onAway={onExit}
        onLeave={(why, event, keepTicket) => {
          if (!keepTicket) clearTicket(store);
          setTicket(undefined);
          if (event && onEvent) onEvent(event);
          else setNotice(why);
        }}
      />
    );
  if (joining)
    return (
      <main>
        <p role="status">Joining room {invite}…</p>
      </main>
    );
  if (!setup)
    return (
      <main>
        <SetupBuilder
          ruleset={ruleset}
          title={
            invite
              ? `You are invited to room ${invite}. Lock your setup to join.`
              : "Lock your setup for online play. Your opponent sees it only when the game starts."
          }
          hint={`${invite ? "Your opponent sees it only when the game starts. " : ""}A coin flip decides who plays light. If you draw dark, this same arrangement starts from ${ruleset.board.sides.dark.corner}.`}
          presets={presets}
          store={store}
          onDone={invite ? accept : setSetup}
          doneLabel={invite ? `Lock setup and join room ${invite}` : "Lock setup"}
        />
        <button type="button" onClick={onExit}>
          Back
        </button>
      </main>
    );
  return (
    <OnlineLobby
      lock={lockFor(ruleset, setup, tc)}
      onTimeControl={(id) => {
        saveTimeControl(store, id);
        setTc(id);
      }}
      notice={notice}
      onTicket={take}
      session={loadSession(store)?.token}
      onChangeSetup={() => setSetup(undefined)}
      onExit={onExit}
    />
  );
}

/** D19 kinds, in the order the picker groups them. */
const KINDS = [
  ["fischer", "Clock with increment"],
  ["perMove", "Fixed time per move"],
  ["abandonment", "Untimed, with a leaving rule"],
  ["untimed", "Untimed"],
] as const;

const tcLabel = (id: string) => timeControl(id)?.label ?? id;

function OnlineLobby({
  lock,
  onTimeControl,
  notice,
  onTicket,
  session,
  onChangeSetup,
  onExit,
}: {
  lock: Lock;
  onTimeControl: (id: string) => void;
  notice?: string;
  onTicket: (t: Ticket) => void;
  /** A signed-in player's session token: quick match then plays rated games (S19d). */
  session?: string;
  onChangeSetup: () => void;
  onExit: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);
  const [seeking, setSeeking] = useState<WebSocket>();
  useEffect(() => () => seeking?.close(), [seeking]);

  const post = (path: string) => {
    setBusy(true);
    setError(undefined);
    requestTicket(fetch, apiUrl(location, path), lock)
      .then(onTicket)
      .catch((e: Error) => setError(e.message))
      .finally(() => setBusy(false));
  };

  const quickMatch = () => {
    setError(undefined);
    const ws = new WebSocket(apiUrl(location, "/api/match", true));
    ws.onopen = () => ws.send(seekMessage(lock, session));
    ws.onmessage = (e) => {
      const msg = parseServerMessage(String(e.data));
      if (msg?.type === "matched") onTicket({ room: msg.room, token: msg.token });
      if (msg?.type === "error") {
        // Not in the queue: stop looking, so the message does not sit beside "Looking for an opponent".
        setError(msg.message);
        ws.close();
      }
    };
    ws.onclose = () => setSeeking(undefined);
    ws.onerror = () => setError("Could not reach the server. Check your connection and try again.");
    setSeeking(ws);
  };

  return (
    <main className="page">
      <section aria-label="Play online" className="form-page">
        {/* Leaving while searching would unmount and drop the search; Cancel is the way out. */}
        <PageHead title="Play online" onBack={seeking ? undefined : onExit} />
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        {seeking ? (
          <div className="form-group">
            <p role="status">Looking for an opponent…</p>
            <button type="button" onClick={() => seeking.close()}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            <div className="form-group">
              <p>Your setup is locked. Pick how to find an opponent.</p>
              <label className="field">
                Time control
                <select value={lock.timeControl} onChange={(e) => onTimeControl(e.target.value)}>
                  {KINDS.map(([kind, name]) => (
                    <optgroup key={kind} label={name}>
                      {TIME_CONTROLS.filter((c) => c.kind === kind).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <button type="button" onClick={onChangeSetup}>
                Change setup
              </button>
            </div>
            <div className="form-group">
              <h2>Quick match</h2>
              <p>Quick match pairs you with someone on the same time control.</p>
              <p>
                {session
                  ? "Beta: you are signed in, so a quick match against another signed-in player is rated, unless it is untimed."
                  : "Beta: sign in on the Account page to play rated quick matches."}
              </p>
              <button type="button" onClick={quickMatch} disabled={busy}>
                Quick match
              </button>
            </div>
            <form
              className="form-group"
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy && code.trim().length === 6)
                  post(`/api/rooms/${encodeURIComponent(code.trim())}/join`);
              }}
            >
              <h2>Private room</h2>
              <p>A room you join keeps the time control its creator chose.</p>
              <button type="button" onClick={() => post("/api/rooms")} disabled={busy}>
                Create a private room
              </button>
              <Field
                label="Room code"
                value={code}
                onChange={setCode}
                maxLength={6}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" disabled={busy || code.trim().length !== 6}>
                Join
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

/** Close codes from the server that mean "don't reconnect". */
const FINAL: Record<number, string> = {
  4000: "This game is no longer available.",
  4001: "This game was opened in another tab or device.",
  4002: "This room has expired.",
};

/** The other tab or device still holds the seat, so this browser must not drop the ticket. */
const SEAT_KEPT = 4001;

/** Keeps a socket to the room open, reconnecting with backoff; the server resends the whole game. */
function OnlineRoom({
  ticket,
  ruleset,
  presets,
  store,
  onBusy,
  onAway,
  onLeave,
}: {
  ticket: Ticket;
  ruleset: ResolvedRuleset;
  presets: Preset[];
  store: KeyValueStore;
  onBusy?: (why: string | undefined) => void;
  /** Go to the home page and keep the seat. */
  onAway: () => void;
  /** `event` is the event to go back to after an event game. */
  onLeave: (why?: string, event?: string, keepTicket?: boolean) => void;
}) {
  const [view, setView] = useState<RoomView>();
  const [error, setError] = useState<string>();
  const [connected, setConnected] = useState(false);
  const socket = useRef<WebSocket>();
  const leave = useRef(onLeave);
  leave.current = onLeave;

  useEffect(() => {
    let attempt = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      const path = `/api/rooms/${ticket.room}/socket?token=${encodeURIComponent(ticket.token)}`;
      const ws = new WebSocket(apiUrl(location, path, true));
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
      };
      ws.onmessage = (e) => {
        const msg = parseServerMessage(String(e.data));
        if (msg?.type === "state") {
          setView(msg);
          setError(undefined);
        } else if (msg?.type === "error") setError(msg.message);
      };
      ws.onclose = (e) => {
        setConnected(false);
        if (stopped) return;
        if (FINAL[e.code]) {
          stopped = true;
          leave.current(FINAL[e.code], undefined, e.code === SEAT_KEPT);
        } else timer = setTimeout(open, reconnectDelay(attempt++));
      };
    };
    open();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket.current?.close();
    };
  }, [ticket]);

  const held = view !== undefined && view.phase !== "over";
  useEffect(() => {
    onBusy?.(
      held
        ? "Your online game goes on while you are away. Leave it for now? You can return to it from the home page."
        : undefined,
    );
  }, [held, onBusy]);
  useEffect(() => () => onBusy?.(undefined), [onBusy]);

  // Going elsewhere after the game is over gives up the seat: there is nothing to come back to.
  const over = useRef(false);
  over.current = view?.phase === "over";
  useEffect(
    () => () => {
      if (over.current) clearTicket(store);
    },
    [store],
  );

  const send = (msg: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(msg));
  };

  return (
    <>
      {!connected && <p role="status">Connecting to the game server…</p>}
      {error && <p role="alert">{error}</p>}
      {view?.phase === "waiting" ? (
        <RoomWaiting room={view.room} timeControl={view.timeControl} onLeave={() => onLeave()} />
      ) : view?.phase === "locking" ? (
        <EventLock
          view={view}
          ruleset={ruleset}
          presets={presets}
          store={store}
          send={send}
          onLeave={() => onLeave(undefined, view.event?.id)}
        />
      ) : view && !view.record ? (
        <EventNoGame view={view} onLeave={() => onLeave(undefined, view.event?.id)} />
      ) : view ? (
        <OnlineGame
          view={view}
          ruleset={ruleset}
          send={send}
          onAway={onAway}
          onLeave={() => onLeave(undefined, view.event?.id)}
        />
      ) : null}
    </>
  );
}

export function RoomWaiting({
  room,
  timeControl,
  onLeave,
}: {
  room: string;
  timeControl: string;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <main className="page">
      <section aria-label="Waiting for your opponent" className="form-page">
        <h1>Room {room}</h1>
        <p role="status">Waiting for your opponent to join…</p>
        <p>
          Send your opponent the invitation link, or give them the code {room}. Both setups stay
          hidden until the game starts; then a coin flip decides who plays light.
        </p>
        <p>Time control: {tcLabel(timeControl)}.</p>
        <div className="actions">
          <button
            type="button"
            className="primary"
            onClick={async () => setCopied(await copyText(`${location.origin}/${roomLink(room)}`))}
          >
            {copied ? "Link copied" : "Copy invitation link"}
          </button>
          <button type="button" onClick={onLeave}>
            Leave room
          </button>
        </div>
      </section>
    </main>
  );
}

/** Counts down from what the server last sent; the server's clock decides. */
function useCountdown(view: RoomView): (ms: number, running: boolean) => number {
  const [received, setReceived] = useState(() => Date.now());
  const [now, setNow] = useState(received);
  useEffect(() => {
    const at = Date.now();
    setReceived(at);
    setNow(at);
    if (!view.clock?.running && !view.away && !view.lock) return;
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [view]);
  return (ms, running) => (running ? ms - (now - received) : ms);
}

/** One player's name, side and clock, above or below the board. */
function PlayerBar({ view, side }: { view: RoomView; side: "light" | "dark" }) {
  const left = useCountdown(view);
  const { clock } = view;
  const running = clock?.running === side;
  return (
    <p
      className={`player-bar${clock ? ` clock-${side}` : ""}${running ? " running" : ""}`}
      aria-label={side === view.side ? "You" : "Opponent"}
    >
      <span>
        {side === view.side ? "You" : "Opponent"} ({side})
      </span>
      {clock && <span role="timer">{clockText(left(clock[side], running))}</span>}
    </p>
  );
}

/** Abandonment-only control: who is away, and how long before they lose. */
function Away({ view }: { view: RoomView }) {
  const left = useCountdown(view);
  const { away } = view;
  if (!away) return null;
  return (
    <p role="alert">
      {away.who === "opponent"
        ? `Your opponent left. They lose in ${clockText(left(away.left, true))} unless they return.`
        : `You were away. Stay connected: you lose in ${clockText(left(away.left, true))}.`}
    </p>
  );
}

/** An event game before it starts (D20): lock this game's setup; sides are set by pairing. */
export function EventLock({
  view,
  ruleset,
  presets,
  store,
  send,
  onLeave,
}: {
  view: RoomView;
  ruleset: ResolvedRuleset;
  presets: Preset[];
  store: KeyValueStore;
  send: (msg: ClientMessage) => void;
  onLeave: () => void;
}) {
  const left = useCountdown(view);
  const lock = view.lock!;
  const round = (view.event?.round ?? 0) + 1;
  const timer = <span role="timer">{clockText(left(lock.left, true))}</span>;
  return (
    <main>
      {lock.you ? (
        <section aria-label="Waiting for your opponent" className="controls">
          <h1>Round {round}</h1>
          <p>
            Your setup is locked. Waiting for your opponent: they lose on time in {timer} unless
            they lock theirs.
          </p>
        </section>
      ) : (
        <>
          <SetupBuilder
            ruleset={ruleset}
            title={`Lock your setup for round ${round}. You play ${view.side}. Your opponent sees it only when the game starts.`}
            side={view.side}
            doneLabel="Lock setup"
            presets={presets}
            store={store}
            onDone={(pieces) => send({ type: "lock", lock: lockFor(ruleset, pieces) })}
          />
          <p role="status">
            Lock it within {timer} or you lose this game on time.
            {lock.opponent ? " Your opponent has locked theirs." : ""}
          </p>
        </>
      )}
      <p>Time control: {tcLabel(view.timeControl)}.</p>
      <button type="button" onClick={onLeave}>
        Back to the event
      </button>
    </main>
  );
}

/** An event game that ended before it started: someone did not lock a setup in time. */
export function EventNoGame({ view, onLeave }: { view: RoomView; onLeave: () => void }) {
  return (
    <main>
      <p role="status" className="status">
        {view.end ? endText(view.end, view.side!) : ""}
      </p>
      <button type="button" onClick={onLeave}>
        Back to the event
      </button>
    </main>
  );
}

/** The game as the server reports it. Moves go to the server; there is no undo online. */
export function OnlineGame({
  view,
  ruleset,
  send,
  onAway,
  onLeave,
}: {
  view: RoomView;
  ruleset: ResolvedRuleset;
  send: (msg: ClientMessage) => void;
  /** Go to the home page and keep the seat; Play online comes back to this game. */
  onAway: () => void;
  /** Give up the seat (once the game is over), or go back to the event. */
  onLeave: () => void;
}) {
  const record = view.record!;
  const side = view.side!;
  const [copied, setCopied] = useState(false);
  const prev = useRef<GameRecord>();
  const game = useMemo(() => follow(ruleset, record, prev.current), [ruleset, record]);
  prev.current = record;
  const pos = game.position;
  const moves = useMemo(() => legalMoves(ruleset, pos), [ruleset, pos]);
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState<PendingPromotion>();
  const [showMoves, setShowMoves] = useState(true);
  const [confirmResign, setConfirmResign] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sound, setSound] = useState(false);
  const [dark, setDark] = useState<DarkSquareColor>(DEFAULT_DARK_SQUARE);
  const [look, setLook] = useState<PieceStyle>("figures");
  useEffect(() => {
    setSelected(undefined);
    setPending(undefined);
    setConfirmResign(false);
  }, [record]);

  const over = view.phase === "over";
  const yourTurn = !over && pos.turn === side;
  const targets = selected && showMoves ? targetsFrom(moves, selected) : undefined;
  const lastMove = moveSquares(record.moves.at(-1));
  const ending = offBoard(view.end);
  useMoveSound(record.moves, over, sound);
  useEffect(() => {
    document.title = turnTitle(over, yourTurn);
  }, [over, yourTurn]);
  useEffect(() => {
    const before = ROUTE_TITLES.home.title;
    return () => void (document.title = before);
  }, []);
  const checked = inCheck(ruleset, pos)
    ? Object.entries(pos.squares).find(
        ([, p]) => p.side === pos.turn && ruleset.pieces.pieces[p.piece]?.royal,
      )?.[0]
    : undefined;

  const commit = (move: Move) => {
    send({ type: "move", move: moveText(move), ply: record.moves.length });
    setSelected(undefined);
    setPending(undefined);
  };

  const cancelPromotion = () => {
    setSelected(undefined);
    setPending(undefined);
  };

  const onSquareClick = (square: string) => {
    if (!yourTurn) return;
    if (pending) return cancelPromotion();
    if (selected && targetsFrom(moves, selected).has(square)) {
      const choices = promotionChoices(moves, selected, square);
      if (choices.length) return setPending({ from: selected, to: square, choices });
      return commit(moves.find((m) => m.from === selected && m.to === square)!);
    }
    const own = pos.squares[square]?.side === side && moves.some((m) => m.from === square);
    setSelected(own && square !== selected ? square : undefined);
  };

  return (
    <main className="game" style={{ "--sq-dark": darkSquareColors[dark] } as React.CSSProperties}>
      <div>
        <PlayerBar view={view} side={side === "light" ? "dark" : "light"} />
        <Board
          board={ruleset.board}
          position={pos}
          view={side}
          pieceSet={ruleset.pieces}
          onSquareClick={onSquareClick}
          selected={selected}
          targets={targets}
          lastMove={lastMove}
          look={look}
          checked={checked}
        />
        <PlayerBar view={view} side={side} />
      </div>
      <div className="game-side">
        <p role="status" className="status">
          {view.end
            ? endText(view.end, side)
            : `${yourTurn ? "Your move" : "Your opponent's move"}${checked ? " (check)" : ""}.`}{" "}
          <span className="last-move">{lastMoveText(record.moves, ruleset.firstToMove)}</span>
          {!view.opponentOnline &&
            !over &&
            (view.clock
              ? " Your opponent is offline; their clock keeps running."
              : timeControl(view.timeControl)?.kind === "abandonment"
                ? ""
                : " Your opponent is offline; the game waits for them.")}
        </p>
        <Away view={view} />
        <p className="seats">
          You play {side}. Time control: {tcLabel(view.timeControl)}.
          {view.rated ? " Rated game." : ""}{" "}
          {view.event
            ? `Event ${view.event.id}, round ${view.event.round + 1}.`
            : `Room ${view.room}, game ${view.game + 1}.`}
        </p>
        {pending && (
          <Promotion pending={pending} moves={moves} onChoose={commit} onCancel={cancelPromotion} />
        )}
        <div className="controls">
          {over ? (
            !view.event && (
              <>
                <button
                  type="button"
                  onClick={() => send({ type: "rematch" })}
                  disabled={view.rematch.you}
                >
                  {view.rematch.you ? "Rematch asked" : "Rematch (you switch sides)"}
                </button>
                {view.rematch.opponent && !view.rematch.you && (
                  <p>Your opponent wants a rematch.</p>
                )}
              </>
            )
          ) : (
            <>
              {confirmResign ? (
                <button type="button" onClick={() => send({ type: "resign" })}>
                  Confirm: resign this game
                </button>
              ) : (
                <button type="button" onClick={() => setConfirmResign(true)}>
                  Resign
                </button>
              )}
              {view.drawOffer === "opponent" ? (
                <>
                  <button type="button" onClick={() => send({ type: "offerDraw" })}>
                    Accept draw
                  </button>
                  <button type="button" onClick={() => send({ type: "declineDraw" })}>
                    Decline
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => send({ type: "offerDraw" })}
                  disabled={view.drawOffer === "you"}
                >
                  {view.drawOffer === "you" ? "Draw offered" : "Offer a draw"}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            disabled={!record.moves.length}
            onClick={async () =>
              setCopied(
                await copyText(
                  location.origin + location.pathname + gameLink(ruleset, record, ending),
                ),
              )
            }
          >
            {copied ? "Link copied" : "Copy game link"}
          </button>
          <button
            type="button"
            disabled={!record.moves.length}
            onClick={() => downloadPgn(ruleset, record, ending)}
          >
            Download PGN
          </button>
          {view.event || over ? (
            <button type="button" onClick={onLeave}>
              {view.event ? "Back to the event" : "Leave room"}
            </button>
          ) : (
            !leaving && (
              <button type="button" onClick={() => setLeaving(true)}>
                Leave game
              </button>
            )
          )}
        </div>
        {leaving && !over && !view.event && (
          <div role="group" aria-label="Leave this game?" className="notice leave">
            <p>
              This game is still on. You can go to the home page and come back to your seat
              {view.clock ? ", but your clock keeps running" : ""}. To end the game now, resign.
            </p>
            <div className="actions">
              <button type="button" className="primary" onClick={onAway}>
                Go to the home page
              </button>
              <button
                type="button"
                onClick={() => {
                  setLeaving(false);
                  send({ type: "resign" });
                }}
              >
                Resign
              </button>
              <button type="button" onClick={() => setLeaving(false)}>
                Stay
              </button>
            </div>
          </div>
        )}
        <div className="controls toggles">
          <label>
            <input
              type="checkbox"
              checked={showMoves}
              onChange={(e) => setShowMoves(e.target.checked)}
            />{" "}
            Show legal moves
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
