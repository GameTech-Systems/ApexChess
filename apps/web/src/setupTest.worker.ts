/** Web Worker that plays one computer-against-computer game per message (see `runTest`). */
import { playRequest, type GameRequest } from "./setupTest";

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<GameRequest>) => void) | null;
  postMessage(message: unknown): void;
};
scope.onmessage = (e) => scope.postMessage(playRequest(e.data));
