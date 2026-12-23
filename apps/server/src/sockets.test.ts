import { describe, expect, it, vi } from "vitest";
import { send } from "./sockets";

const socket = (readyState: number) => ({
  readyState,
  send: vi.fn(() => {
    if (readyState !== 1) throw new TypeError("Can't call WebSocket send() after close().");
  }),
});

describe("send", () => {
  it("reaches an open socket", () => {
    const ws = socket(1);
    send(ws, { type: "seeking" });
    expect(ws.send).toHaveBeenCalledWith('{"type":"seeking"}');
  });
  it("skips a socket that is closing or closed, such as a seat's old one when it reopens", () => {
    for (const state of [2, 3]) {
      const ws = socket(state);
      expect(() => send(ws, { type: "seeking" })).not.toThrow();
      expect(ws.send).not.toHaveBeenCalled();
    }
  });
});
