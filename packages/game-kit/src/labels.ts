import type { GameMeta } from "./game.ts";

/** How many can play, such as "2 to 12 players". */
export function playerCount({ minPlayers, maxPlayers }: GameMeta): string {
  const range = minPlayers === maxPlayers ? minPlayers : `${minPlayers} to ${maxPlayers}`;
  return `${range} players`;
}

/** The title of the browser tab, on a page about a game or about none. */
export function tabTitle(gameName?: string): string {
  return gameName ? `Gaggle: ${gameName}` : "Gaggle";
}
