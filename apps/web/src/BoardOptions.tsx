import { useEffect, useRef } from "react";
import { darkSquareColors, type DarkSquareColor } from "./hotseat";
import { isCapture } from "./moves";
import type { PieceStyle } from "./PieceIcon";
import { playSound } from "./playAids";

/** Plays a sound for each new move while `on`; taking a move back is silent. */
export function useMoveSound(moves: readonly string[], over: boolean, on: boolean): void {
  const before = useRef(moves.length);
  useEffect(() => {
    if (on && moves.length > before.current)
      playSound(over ? "end" : isCapture(moves.at(-1)) ? "capture" : "move");
    before.current = moves.length;
  }, [moves, on, over]);
}

/** Sound, dark-square color, and how pieces are drawn, the same in local and online games. */
export function BoardOptions({
  sound,
  onSound,
  dark,
  onDark,
  look,
  onLook,
}: {
  sound: boolean;
  onSound: (on: boolean) => void;
  dark: DarkSquareColor;
  onDark: (color: DarkSquareColor) => void;
  look: PieceStyle;
  onLook: (look: PieceStyle) => void;
}) {
  return (
    <>
      <label>
        <input type="checkbox" checked={sound} onChange={(e) => onSound(e.target.checked)} /> Sound
      </label>
      <label>
        Dark squares{" "}
        <select value={dark} onChange={(e) => onDark(e.target.value as DarkSquareColor)}>
          {Object.keys(darkSquareColors).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Pieces{" "}
        <select value={look} onChange={(e) => onLook(e.target.value as PieceStyle)}>
          <option value="figures">figures</option>
          <option value="letters">letters</option>
        </select>
      </label>
    </>
  );
}
