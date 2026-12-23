import type { ServerMessage } from "@apexchess/online";

const OPEN = 1;

/**
 * Send to a socket that is still open. A seat's old socket stays listed for a moment after the
 * server closes it, and sending to it would throw and refuse the player who just came back.
 */
export function send(
  ws: { readyState: number; send: (text: string) => void },
  msg: ServerMessage,
): void {
  if (ws.readyState === OPEN) ws.send(JSON.stringify(msg));
}
