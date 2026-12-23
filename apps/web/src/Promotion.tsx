import type { Move } from "@apexchess/engine";

/** A move to the promotion square that still needs a piece. */
export interface PendingPromotion {
  from: string;
  to: string;
  choices: string[];
}

/** The pieces a pawn can become. Cancel, or a click anywhere on the board, takes the move back. */
export function Promotion({
  pending,
  moves,
  onChoose,
  onCancel,
}: {
  pending: PendingPromotion;
  /** Legal moves, which hold the promotion for each piece. */
  moves: Move[];
  onChoose: (move: Move) => void;
  onCancel: () => void;
}) {
  return (
    <div role="group" aria-label="Promote to" className="promo">
      {pending.choices.map((piece) => (
        <button
          key={piece}
          type="button"
          onClick={() =>
            onChoose(
              moves.find(
                (m) => m.from === pending.from && m.to === pending.to && m.promotion === piece,
              )!,
            )
          }
        >
          {piece}
        </button>
      ))}
      <button type="button" className="secondary" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
