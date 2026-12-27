import type { PlayerId } from "@gaggle/game-kit";
import type { GameUiProps } from "@gaggle/game-kit/client";
import type { Action, Mark, View } from "./shared.ts";

const MARKS: readonly Mark[] = ["X", "O"];

export function TicTacToe({ view, you, players, online, act }: GameUiProps<View, Action>) {
  const nameOf = (id: PlayerId) => players.find((p) => p.id === id)?.name ?? "Someone";
  const yourTurn = view.turn !== null && view.marks[view.turn] === you;
  const winningCells = view.result?.type === "win" ? view.result.cells : [];

  return (
    <div className="flex flex-col gap-5">
      <h2 aria-live="polite" className="text-center font-extrabold text-3xl">
        {headline()}
      </h2>

      <ul aria-label="Players" className="grid grid-cols-2 gap-2">
        {MARKS.map((mark) => (
          <li
            key={mark}
            className={`flex min-w-0 items-center gap-2 rounded-xl border-2 px-3 py-2 ${view.turn === mark ? "border-navy" : "border-transparent"}`}
          >
            <span className={`font-extrabold text-2xl ${colour(mark)}`}>{mark}</span>
            <span className="truncate">{nameOf(view.marks[mark])}</span>
          </li>
        ))}
      </ul>

      <div className="grid aspect-square w-full grid-cols-3 grid-rows-3 gap-2">
        {view.board.map((mark, cell) => {
          const place = `Row ${Math.floor(cell / 3) + 1}, column ${(cell % 3) + 1}`;
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: a cell is its position
              key={cell}
              type="button"
              aria-label={`${place}, ${mark ?? "empty"}`}
              disabled={!yourTurn || !online || mark !== null}
              onClick={() => act({ cell })}
              className={`flex min-h-0 items-center justify-center rounded-xl border-2 border-navy font-extrabold text-7xl ${winningCells.includes(cell) ? "bg-yellow" : ""} ${mark ? colour(mark) : ""} ${yourTurn && !mark ? "active:bg-teal/25" : ""}`}
            >
              {mark}
            </button>
          );
        })}
      </div>
    </div>
  );

  function headline(): string {
    const { result, turn, marks } = view;
    if (result?.type === "draw") return "It's a draw";
    if (result) {
      const won = result.winner === you ? "You win!" : `${nameOf(result.winner)} wins!`;
      if (result.type === "win") return won;
      const loser = marks.X === result.winner ? marks.O : marks.X;
      return `${nameOf(loser)} left. ${won}`;
    }
    if (yourTurn) return "Your turn";
    return turn ? `${nameOf(marks[turn])}'s turn` : "";
  }
}

const colour = (mark: Mark) => (mark === "X" ? "text-teal-deep" : "text-coral-deep");
