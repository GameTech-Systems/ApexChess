import { describe, expect, it } from "vitest";
import {
  catalog,
  legalMoves,
  mirrorSetup,
  moveText,
  replay,
  resolveRuleset,
  type Pieces,
} from "@apexchess/engine";
import { PROTOCOL, type ClientMessage, type Lock } from "./protocol";
import {
  RoomError,
  act as actAt,
  createEventRoom,
  createRoom,
  deadline,
  eventScore,
  joinRoom as joinAt,
  presence,
  seatOf,
  sideOf,
  tick,
  viewFor as viewAt,
  type RoomData,
  type Seat,
} from "./room";

const ruleset = resolveRuleset(catalog, "standard");
const ref = { id: ruleset.id, version: ruleset.version };
const first: Pieces = catalog.setups[0]!.pieces;
const second: Pieces = mirrorSetup(ruleset.board, "light", first);
const lock = (setup: Pieces, over: Partial<Lock> = {}): Lock => ({
  protocol: PROTOCOL,
  ruleset: ref,
  setup,
  ...over,
});
const coin = (value: number) => () => value;
// Most tests play at time 0; the clock tests pass the time.
const act = (room: RoomData, rs: typeof ruleset, seat: Seat, msg: ClientMessage, now = 0) =>
  actAt(room, rs, seat, msg, now);
const joinRoom = (
  room: RoomData,
  rs: typeof ruleset,
  l: Lock,
  token: string,
  random: () => number,
) => joinAt(room, rs, l, token, random, 0);
const viewFor = (room: RoomData, seat: Seat, online: boolean, now = 0) =>
  viewAt(room, seat, online, now);

function started(heads = 0.1): RoomData {
  const room = createRoom("ABC234", ruleset, lock(first), "t0");
  return joinRoom(room, ruleset, lock(second), "t1", coin(heads));
}

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof RoomError) return e.code;
    throw e;
  }
  return undefined;
}

/** The first legal move for the side to move, as the client would send it. */
function nextMove(room: RoomData) {
  const game = replay(ruleset, room.record!);
  return {
    type: "move" as const,
    move: moveText(legalMoves(ruleset, game.position)[0]!),
    ply: room.record!.moves.length,
  };
}
const seatToMove = (room: RoomData) =>
  sideOf(room, 0) === replay(ruleset, room.record!).position.turn ? 0 : 1;

describe("locking setups", () => {
  it("rejects an illegal setup, another ruleset version, and an old protocol", () => {
    const missingKing = Object.fromEntries(Object.entries(first).filter(([sq]) => sq !== "h1"));
    expect(code(() => createRoom("R", ruleset, lock(missingKing), "t"))).toBe("setup");
    expect(
      code(() =>
        createRoom("R", ruleset, lock(first, { ruleset: { ...ref, version: "9.9.9" } }), "t"),
      ),
    ).toBe("ruleset");
    expect(code(() => createRoom("R", ruleset, lock(first, { protocol: 0 }), "t"))).toBe(
      "protocol",
    );
  });

  it("starts no new room on a retired ruleset, but a room made before it retired still plays", () => {
    const retired = resolveRuleset(catalog, "standard", "0.1.0");
    expect(retired.status).toBe("retired");
    const old = { id: retired.id, version: retired.version };
    expect(code(() => createRoom("R", retired, lock(first, { ruleset: old }), "t0"))).toBe(
      "ruleset",
    );
    const before: RoomData = { ...createRoom("R", ruleset, lock(first), "t0"), ruleset: old };
    const room = joinRoom(before, retired, lock(second, { ruleset: old }), "t1", coin(0));
    expect(room.seats).toHaveLength(2);
  });

  it("rejects a third player and a joiner on another ruleset version", () => {
    const room = createRoom("R", ruleset, lock(first), "t0");
    expect(
      code(() =>
        joinRoom(
          room,
          ruleset,
          lock(second, { ruleset: { ...ref, version: "0.0.1" } }),
          "t1",
          coin(0),
        ),
      ),
    ).toBe("ruleset");
    expect(code(() => joinRoom(started(), ruleset, lock(second), "t2", coin(0)))).toBe("full");
  });
});

describe("hidden setups (D13)", () => {
  it("shows a waiting player only their own setup", () => {
    const room = createRoom("R", ruleset, lock(first), "t0");
    const view = viewFor(room, 0, false);
    expect(view.phase).toBe("waiting");
    expect(view.setup).toEqual(first);
    expect(view.record).toBeUndefined();
    expect(view.side).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain('"setups"');
  });

  it("reveals both setups at the start, after the coin flip", () => {
    const room = started();
    for (const seat of [0, 1] as const) {
      const view = viewFor(room, seat, true);
      expect(view.phase).toBe("playing");
      expect(view.record!.setups).toEqual(
        sideOf(room, 0) === "light"
          ? { light: first, dark: second }
          : { light: second, dark: first },
      );
      expect(view.record!.ruleset).toEqual(ref);
    }
  });
});

describe("coin flip and sides (D15)", () => {
  it("gives light to either seat by the server's coin", () => {
    expect(sideOf(started(0.1), 0)).toBe("light");
    expect(sideOf(started(0.9), 0)).toBe("dark");
    expect(sideOf(started(0.9), 1)).toBe("light");
  });

  it("alternates sides on rematch once both players ask", () => {
    let room = act(started(0.1), ruleset, 0, { type: "resign" });
    expect(room.end).toEqual({ status: "resigned", winner: "dark" });
    room = act(room, ruleset, 1, { type: "rematch" });
    expect(viewFor(room, 0, true).rematch).toEqual({ you: false, opponent: true });
    expect(room.game).toBe(0);
    room = act(room, ruleset, 0, { type: "rematch" });
    expect(room.game).toBe(1);
    expect(sideOf(room, 0)).toBe("dark");
    expect(room.end).toBeUndefined();
    expect(room.record!.moves).toEqual([]);
    expect(room.record!.setups).toEqual({ light: second, dark: first });
  });

  it("refuses a rematch while the game is on", () => {
    expect(code(() => act(started(), ruleset, 0, { type: "rematch" }))).toBe("notOver");
  });
});

describe("moves", () => {
  it("plays a legal move for the side to move and refuses the other side", () => {
    const room = started();
    const mover = seatToMove(room);
    expect(code(() => act(room, ruleset, (1 - mover) as 0 | 1, nextMove(room)))).toBe("turn");
    const after = act(room, ruleset, mover, nextMove(room));
    expect(after.record!.moves).toHaveLength(1);
  });

  it("refuses an illegal move and a stale ply", () => {
    const room = started();
    const mover = seatToMove(room);
    expect(code(() => act(room, ruleset, mover, { type: "move", move: "a1-a8", ply: 0 }))).toBe(
      "illegal",
    );
    expect(code(() => act(room, ruleset, mover, { ...nextMove(room), ply: 3 }))).toBe("stale");
  });

  it("refuses moves before the start and after the end", () => {
    const waiting = createRoom("R", ruleset, lock(first), "t0");
    expect(code(() => act(waiting, ruleset, 0, { type: "move", move: "a1-a2", ply: 0 }))).toBe(
      "notStarted",
    );
    const over = act(started(), ruleset, 1, { type: "resign" });
    expect(code(() => act(over, ruleset, seatToMove(over), nextMove(over)))).toBe("over");
  });

  it("refuses a game whose ruleset is no longer on the server", () => {
    const room = { ...started(), ruleset: { ...ref, version: "0.0.1" } };
    expect(code(() => act(room, ruleset, 0, { type: "resign" }))).toBe("ruleset");
  });
});

describe("abuse (S30)", () => {
  it("refuses a replayed move: the same message twice, or the first move again after replies", () => {
    let room = started();
    const mover = seatToMove(room);
    const move = nextMove(room);
    room = act(room, ruleset, mover, move);
    expect(code(() => act(room, ruleset, mover, move))).toBe("turn");
    room = act(room, ruleset, seatToMove(room), nextMove(room));
    expect(code(() => act(room, ruleset, mover, move))).toBe("stale");
    expect(room.record!.moves).toHaveLength(2);
  });

  it("refuses out-of-turn moves, with any ply, and leaves the room as it was", () => {
    const room = started();
    const other = (1 - seatToMove(room)) as Seat;
    for (const ply of [0, 1, 2, -1, 1e9])
      expect(code(() => act(room, ruleset, other, { type: "move", move: "a1-a2", ply }))).toBe(
        "turn",
      );
    expect(room.record!.moves).toHaveLength(0);
  });

  it("ignores a second resign, an offer repeated by the offerer, and a decline of nothing", () => {
    const room = started();
    const offered = act(room, ruleset, 0, { type: "offerDraw" });
    expect(act(offered, ruleset, 0, { type: "offerDraw" })).toEqual(offered);
    expect(offered.end).toBeUndefined();
    expect(act(offered, ruleset, 0, { type: "declineDraw" })).toEqual(offered);
    const over = act(room, ruleset, 0, { type: "resign" });
    for (const type of ["resign", "offerDraw", "declineDraw"] as const)
      expect(
        code(() => act(over, ruleset, 1, { type })),
        type,
      ).toBe("over");
  });

  it("takes a rematch only when the game is over, and one request per seat", () => {
    const room = started();
    expect(code(() => act(room, ruleset, 0, { type: "rematch" }))).toBe("notOver");
    let over = act(room, ruleset, 0, { type: "resign" });
    over = act(over, ruleset, 0, { type: "rematch" });
    expect(act(over, ruleset, 0, { type: "rematch" }).game).toBe(0);
    expect(act(over, ruleset, 1, { type: "rematch" }).game).toBe(1);
  });

  it("refuses a lock in a quick-match room, and a second lock after the start", () => {
    expect(code(() => act(started(), ruleset, 0, { type: "lock", lock: lock(first) }))).toBe(
      "over",
    );
    const room = createRoom("R", ruleset, lock(first), "t0");
    expect(code(() => act(room, ruleset, 0, { type: "lock", lock: lock(second) }))).toBe("over");
  });

  it("seats only the tokens it issued: an old room's token, an empty one, or a near miss", () => {
    const room = started();
    const elsewhere = createRoom("OTHER2", ruleset, lock(first), "t0");
    for (const token of ["", "t", "t00", "T0", " t0", "t0 ", "t0\n", "t1;t0"])
      expect(seatOf(room, token), JSON.stringify(token)).toBeUndefined();
    expect(seatOf(elsewhere, "t1")).toBeUndefined();
    expect(seatOf(room, "t0")).toBe(0);
  });

  it("gives a joiner no second seat: a full room refuses even the creator's own token", () => {
    expect(code(() => joinRoom(started(), ruleset, lock(second), "t0", coin(0)))).toBe("full");
  });
});

describe("draws by agreement (D8)", () => {
  it("draws when the opponent offers back; a decline clears the offer", () => {
    let room = act(started(), ruleset, 0, { type: "offerDraw" });
    expect(viewFor(room, 1, true).drawOffer).toBe("opponent");
    expect(viewFor(room, 0, true).drawOffer).toBe("you");
    expect(act(room, ruleset, 1, { type: "declineDraw" }).drawOffer).toBeUndefined();
    room = act(room, ruleset, 1, { type: "offerDraw" });
    expect(room.end).toEqual({ status: "draw", reason: "agreement" });
    expect(viewFor(room, 0, true).phase).toBe("over");
  });

  it("keeps an offer through the offerer's own move, until the opponent moves", () => {
    const start = started();
    const mover = seatToMove(start);
    const waiter = mover === 0 ? 1 : 0;
    let room = act(start, ruleset, mover, { type: "offerDraw" });
    room = act(room, ruleset, mover, nextMove(room));
    expect(viewFor(room, waiter, true).drawOffer).toBe("opponent");
    expect(act(room, ruleset, waiter, { type: "offerDraw" }).end).toEqual({
      status: "draw",
      reason: "agreement",
    });
    expect(act(room, ruleset, waiter, nextMove(room)).drawOffer).toBeUndefined();
  });

  it("drops an offer when the game ends", () => {
    let room = act(started(), ruleset, 0, { type: "offerDraw" });
    room = act(room, ruleset, 0, { type: "resign" });
    expect(room.drawOffer).toBeUndefined();
  });
});

describe("reconnection", () => {
  it("finds the seat by its token only", () => {
    const room = started();
    expect(seatOf(room, "t0")).toBe(0);
    expect(seatOf(room, "t1")).toBe(1);
    expect(seatOf(room, "nope")).toBeUndefined();
  });

  it("gives a returning player the whole game so far", () => {
    let room = started();
    room = act(room, ruleset, seatToMove(room), nextMove(room));
    room = act(room, ruleset, seatToMove(room), nextMove(room));
    const view = viewFor(room, 1, false);
    expect(view.record!.moves).toEqual(room.record!.moves);
    expect(view.opponentOnline).toBe(false);
    expect(replay(ruleset, view.record!).position.ply).toBe(2);
  });
});

function timed(id: string, at = 1000, heads = 0.1): RoomData {
  const room = createRoom("T", ruleset, lock(first, { timeControl: id }), "t0");
  return joinAt(room, ruleset, lock(second, { timeControl: "untimed" }), "t1", coin(heads), at);
}

describe("time controls (D19)", () => {
  it("locks the creator's time control, the default when none is sent, and refuses unknown ids", () => {
    expect(createRoom("R", ruleset, lock(first), "t").timeControl).toBe("10+0");
    expect(timed("3+2").timeControl).toBe("3+2");
    expect(code(() => createRoom("R", ruleset, lock(first, { timeControl: "9+9" }), "t"))).toBe(
      "timeControl",
    );
  });

  it("starts the clock for the first mover when the game starts and shows it to both", () => {
    const room = timed("3+2");
    expect(room.clock).toEqual({ light: 180_000, dark: 180_000, running: "light", since: 1000 });
    expect(viewFor(room, 0, true, 11_000).clock).toEqual({
      light: 170_000,
      dark: 180_000,
      running: "light",
    });
    expect(viewFor(room, 1, true, 11_000).timeControl).toBe("3+2");
    expect(deadline(room)).toBe(181_000);
  });

  it("has no clock and no deadline when untimed", () => {
    const room = timed("untimed");
    expect(room.clock).toBeUndefined();
    expect(viewFor(room, 0, true).clock).toBeUndefined();
    expect(deadline(room)).toBeUndefined();
    expect(tick(room, ruleset, 10 ** 12)).toBe(room);
  });

  it("adds the increment after a move and passes the clock", () => {
    let room = timed("3+2");
    room = act(room, ruleset, seatToMove(room), nextMove(room), 11_000);
    expect(room.clock).toEqual({ light: 172_000, dark: 180_000, running: "dark", since: 11_000 });
  });

  it("ends the game on time when the flag falls, by alarm or by a late move", () => {
    const room = timed("1+0");
    expect(tick(room, ruleset, 60_999)).toBe(room);
    const flagged = tick(room, ruleset, 61_000);
    expect(flagged.end).toEqual({ status: "time", winner: "dark" });
    expect(viewFor(flagged, 0, true, 61_000).clock).toEqual({ light: 0, dark: 60_000 });
    expect(deadline(flagged)).toBeUndefined();
    const late = act(room, ruleset, seatToMove(room), nextMove(room), 70_000);
    expect(late.end).toEqual({ status: "time", winner: "dark" });
    expect(late.record!.moves).toEqual([]);
    // A resignation after the flag fell is too late too.
    expect(act(room, ruleset, 1, { type: "resign" }, 70_000).end).toEqual(flagged.end);
  });

  it("per move: a move in time resets the time, a slow one loses", () => {
    let room = timed("move30s", 0);
    room = act(room, ruleset, seatToMove(room), nextMove(room), 25_000);
    expect(deadline(room)).toBe(55_000);
    expect(tick(room, ruleset, 55_000).end).toEqual({ status: "time", winner: "light" });
  });

  it("keeps running while a player is away", () => {
    const room = timed("5+0", 0);
    expect(presence(room, [false, true], 1000)).toBe(room);
    expect(tick(room, ruleset, 300_000).end?.status).toBe("time");
  });

  it("restarts both clocks on a rematch", () => {
    let room = tick(timed("1+0"), ruleset, 61_000);
    room = act(room, ruleset, 0, { type: "rematch" }, 62_000);
    room = act(room, ruleset, 1, { type: "rematch" }, 63_000);
    expect(room.clock).toEqual({ light: 60_000, dark: 60_000, running: "light", since: 63_000 });
  });
});

describe("abandonment only (D19)", () => {
  it("counts an absence only while the opponent is connected", () => {
    const room = timed("away5m", 0);
    expect(room.clock).toBeUndefined();
    expect(presence(room, [true, true], 10)).toBe(room);
    expect(presence(room, [false, false], 10)).toBe(room);
    const away = presence(room, [false, true], 1000);
    expect(away.away).toEqual({ seat: 0, since: 1000 });
    expect(presence(away, [false, true], 5000)).toBe(away);
    expect(deadline(away)).toBe(301_000);
    expect(viewFor(away, 1, false, 61_000).away).toEqual({ who: "opponent", left: 240_000 });
    expect(viewFor(away, 0, true, 61_000).away).toEqual({ who: "you", left: 240_000 });
    expect(presence(away, [true, true], 2000).away).toBeUndefined();
    expect(presence(away, [false, false], 2000).away).toBeUndefined();
  });

  it("ends the game when the grace time runs out", () => {
    const away = presence(timed("away5m", 0, 0.1), [true, false], 1000);
    expect(tick(away, ruleset, 300_999)).toBe(away);
    expect(tick(away, ruleset, 301_000).end).toEqual({ status: "abandoned", winner: "light" });
  });

  it("ignores presence in other controls and after the end", () => {
    const fischer = timed("3+2");
    expect(presence(fischer, [false, true], 5)).toBe(fischer);
    const over = act(timed("away5m"), ruleset, 0, { type: "resign" });
    expect(presence(over, [false, true], 5)).toBe(over);
  });
});

describe("event games (D20)", () => {
  const ev = { id: "EVT234", round: 1, board: 2 };
  const open = (tc = "10+0", now = 1000) =>
    createEventRoom("G", ruleset, tc, ["tl", "td"], ev, now);
  const lockMsg = (setup: Pieces, over: Partial<Lock> = {}): ClientMessage => ({
    type: "lock",
    lock: lock(setup, over),
  });

  it("seats both players with sides set by pairing, setups still to lock", () => {
    const room = open();
    expect(seatOf(room, "tl")).toBe(0);
    expect(seatOf(room, "td")).toBe(1);
    expect(sideOf(room, 0)).toBe("light");
    expect(sideOf(room, 1)).toBe("dark");
    const view = viewFor(room, 1, true, 61_000);
    expect(view.phase).toBe("locking");
    expect(view.side).toBe("dark");
    expect(view.event).toEqual(ev);
    expect(view.setup).toBeUndefined();
    expect(view.lock).toEqual({ you: false, opponent: false, left: 540_000 });
    expect(deadline(room)).toBe(601_000);
  });

  it("needs a clock: an untimed or leave-only control could never end a round", () => {
    expect(code(() => open("untimed"))).toBe("timeControl");
    expect(code(() => open("away5m"))).toBe("timeControl");
    expect(open("move1d").event!.lockBy).toBe(1000 + 86_400_000);
  });

  it("keeps a locked setup hidden, then starts the game and clock when both have locked", () => {
    const one = act(open(), ruleset, 1, lockMsg(second), 5000);
    expect(viewFor(one, 1, true, 5000)).toMatchObject({
      phase: "locking",
      setup: second,
      lock: { you: true, opponent: false },
    });
    const other = viewFor(one, 0, true, 5000);
    expect(other.lock).toMatchObject({ you: false, opponent: true });
    expect(other.record).toBeUndefined();
    expect(other.setup).toBeUndefined();
    const both = act(one, ruleset, 0, lockMsg(first), 9000);
    expect(both.record!.setups).toEqual({ light: first, dark: second });
    expect(both.clock).toEqual({ light: 600_000, dark: 600_000, running: "light", since: 9000 });
    expect(viewFor(both, 0, true, 9000).phase).toBe("playing");
    expect(viewFor(both, 0, true, 9000).lock).toBeUndefined();
  });

  it("refuses a second lock, an illegal setup, another version, moves before the start, and locks in other rooms", () => {
    const one = act(open(), ruleset, 0, lockMsg(first));
    expect(code(() => act(one, ruleset, 0, lockMsg(first)))).toBe("over");
    const missingKing = Object.fromEntries(Object.entries(first).filter(([sq]) => sq !== "h1"));
    expect(code(() => act(open(), ruleset, 0, lockMsg(missingKing)))).toBe("setup");
    expect(
      code(() =>
        act(open(), ruleset, 0, lockMsg(first, { ruleset: { ...ref, version: "9.9.9" } })),
      ),
    ).toBe("ruleset");
    expect(code(() => act(open(), ruleset, 0, lockMsg(first, { protocol: 0 })))).toBe("protocol");
    expect(code(() => act(one, ruleset, 1, { type: "resign" }))).toBe("notStarted");
    expect(code(() => act(started(), ruleset, 0, lockMsg(first)))).toBe("over");
  });

  it("a player absent when the round starts loses on time; if both are absent, both lose", () => {
    const one = act(open(), ruleset, 1, lockMsg(second));
    expect(tick(one, ruleset, 600_999)).toBe(one);
    const lost = tick(one, ruleset, 601_000);
    expect(lost.end).toEqual({ status: "time", winner: "dark" });
    expect(lost.record).toBeUndefined();
    expect(viewFor(lost, 0, true, 601_000).phase).toBe("over");
    expect(deadline(lost)).toBeUndefined();
    expect(tick(open(), ruleset, 601_000).end).toEqual({ status: "noShow" });
    // A late lock finds the round already lost.
    expect(act(one, ruleset, 0, lockMsg(first), 700_000).end).toEqual({
      status: "time",
      winner: "dark",
    });
  });

  it("has no rematch", () => {
    let room = act(open(), ruleset, 0, lockMsg(first));
    room = act(room, ruleset, 1, lockMsg(second));
    room = act(room, ruleset, 0, { type: "resign" });
    expect(code(() => act(room, ruleset, 1, { type: "rematch" }))).toBe("over");
  });

  it("scores each end for the event as [light, dark]", () => {
    expect(eventScore({ status: "checkmate", winner: "light" })).toEqual([1, 0]);
    expect(eventScore({ status: "time", winner: "dark" })).toEqual([0, 1]);
    expect(eventScore({ status: "draw", reason: "agreement" })).toEqual([0.5, 0.5]);
    expect(eventScore({ status: "noShow" })).toEqual([0, 0]);
  });
});
