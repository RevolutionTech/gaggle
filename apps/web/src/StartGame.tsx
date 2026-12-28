import { Button } from "@gaggle/game-kit/ui";
import { useState } from "react";
import { findGame } from "./GameCard.tsx";
import type { SeatedProps } from "./RoomScreen.tsx";

/** Lets the host start the chosen game, and pick who plays when not everyone can. */
export function StartGame(props: SeatedProps) {
  const { view, online, send } = props;
  const [choosing, setChoosing] = useState(false);
  const { name, minPlayers, maxPlayers } = findGame(view.gameId).meta;
  const connected = view.players.filter((p) => p.connected);
  const missing = minPlayers - connected.length;
  const everyoneFits = connected.length <= maxPlayers;

  if (choosing && !everyoneFits) return <PlayerChooser {...props} />;
  return (
    <Button
      disabled={!online || missing > 0}
      onClick={() =>
        everyoneFits
          ? send({ type: "startGame", playerIds: connected.map((p) => p.id) })
          : setChoosing(true)
      }
    >
      {missing > 0
        ? `Needs ${missing} more player${missing === 1 ? "" : "s"}`
        : everyoneFits
          ? `Start ${name}`
          : "Choose players"}
    </Button>
  );
}

function PlayerChooser({ view, online, send }: SeatedProps) {
  const { name, minPlayers, maxPlayers } = findGame(view.gameId).meta;
  const [picked, setPicked] = useState<readonly string[]>([]);
  const connected = view.players.filter((p) => p.connected);
  // Someone picked may have left or dropped off since.
  const playerIds = connected.filter((p) => picked.includes(p.id)).map((p) => p.id);
  const range = minPlayers === maxPlayers ? minPlayers : `${minPlayers} to ${maxPlayers}`;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 font-medium">Who's playing? Pick {range}.</legend>
      {connected.map((player) => {
        const checked = playerIds.includes(player.id);
        return (
          <label
            key={player.id}
            className="flex min-h-12 items-center gap-3 rounded-xl border-2 border-navy/20 px-3 text-lg has-checked:border-navy has-checked:font-bold has-disabled:opacity-40"
          >
            <input
              type="checkbox"
              className="size-6 shrink-0 accent-navy"
              checked={checked}
              disabled={!checked && playerIds.length >= maxPlayers}
              onChange={() =>
                setPicked(
                  checked ? playerIds.filter((id) => id !== player.id) : [...playerIds, player.id],
                )
              }
            />
            <span className="truncate">{player.name}</span>
          </label>
        );
      })}
      <Button
        disabled={!online || playerIds.length < minPlayers}
        onClick={() => send({ type: "startGame", playerIds })}
      >
        Start {name}
      </Button>
    </fieldset>
  );
}
