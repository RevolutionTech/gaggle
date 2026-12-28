import type { ClientGame } from "@gaggle/game-kit/client";
import { Button } from "@gaggle/game-kit/ui";
import { clientGames } from "@gaggle/games/client";
import { useState } from "react";
import { labsEnabled } from "./labs.ts";
import type { SeatedProps } from "./RoomScreen.tsx";

/** Lets the host choose a game, and who plays when not everyone can. */
export function GamePicker(props: SeatedProps) {
  const [choosing, setChoosing] = useState<string | null>(null);
  const connected = props.view.players.filter((p) => p.connected);
  const games = clientGames.filter((game) => !game.meta.labs || labsEnabled());

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold text-xl">Games</h2>
      {games.map((game) => {
        const { id, name, description, minPlayers, maxPlayers } = game.meta;
        const missing = minPlayers - connected.length;
        const everyoneFits = connected.length <= maxPlayers;
        return (
          <article key={id} className="flex flex-col gap-3 rounded-xl border-2 border-navy p-4">
            <div>
              <h3 className="font-bold text-lg">{name}</h3>
              <p>{description}</p>
            </div>
            {choosing === id && !everyoneFits ? (
              <PlayerChooser {...props} game={game} />
            ) : (
              <Button
                disabled={!props.online || missing > 0}
                onClick={() =>
                  everyoneFits
                    ? props.send({
                        type: "startGame",
                        gameId: id,
                        playerIds: connected.map((p) => p.id),
                      })
                    : setChoosing(id)
                }
              >
                {missing > 0
                  ? `Needs ${missing} more player${missing === 1 ? "" : "s"}`
                  : everyoneFits
                    ? `Start ${name}`
                    : "Choose players"}
              </Button>
            )}
          </article>
        );
      })}
    </section>
  );
}

function PlayerChooser({ view, online, send, game }: SeatedProps & { game: ClientGame }) {
  const { id: gameId, name, minPlayers, maxPlayers } = game.meta;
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
        onClick={() => send({ type: "startGame", gameId, playerIds })}
      >
        Start {name}
      </Button>
    </fieldset>
  );
}
