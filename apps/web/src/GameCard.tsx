import type { ClientGame } from "@gaggle/game-kit/client";
import { clientGames } from "@gaggle/games/client";
import { labsEnabled } from "./labs.ts";

export function findGame(id: string): ClientGame {
  const game = clientGames.find((g) => g.meta.id === id);
  if (!game) throw new Error(`Unknown game: ${id}`);
  return game;
}

/** The games this player may choose from, in alphabetical order. */
export function listedGames(): ClientGame[] {
  return clientGames
    .filter((game) => !game.meta.labs || labsEnabled())
    .sort((a, b) => a.meta.name.localeCompare(b.meta.name));
}

const FRAME =
  "relative block aspect-2/1 w-full shrink-0 overflow-hidden rounded-2xl border-2 border-navy";

/** Picks a game. The splash image fills the button, behind the name. */
export function GameButton({
  game,
  disabled,
  onClick,
}: {
  game: ClientGame;
  disabled: boolean;
  onClick(): void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`${FRAME} active:scale-98 disabled:opacity-40`}
    >
      <Splash game={game} />
    </button>
  );
}

/** Shows which game the room has chosen. */
export function GameBanner({ game }: { game: ClientGame }) {
  return (
    <div className={FRAME}>
      <Splash game={game} />
    </div>
  );
}

function Splash({ game }: { game: ClientGame }) {
  const { name, minPlayers, maxPlayers } = game.meta;
  const range = minPlayers === maxPlayers ? minPlayers : `${minPlayers} to ${maxPlayers}`;
  return (
    <>
      <img src={game.splash} alt="" className="absolute inset-0 size-full object-cover" />
      {/* A solid strip keeps the text readable on any picture. */}
      <span className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-3 border-navy border-t-2 bg-white px-4 py-1.5">
        <span className="font-extrabold text-xl">{name}</span>{" "}
        <span className="shrink-0">{range} players</span>
      </span>
    </>
  );
}
