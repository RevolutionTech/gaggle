import type { PlayerId } from "./game.ts";
import type { Random } from "./random.ts";

/** One value per player who has answered so far: a word, a vote, a drawing. */
export type Answers<T> = Readonly<Record<PlayerId, T>>;

/** The players who have not answered yet. */
export function waitingFor(players: readonly PlayerId[], answers: Answers<unknown>): PlayerId[] {
  return players.filter((player) => !Object.hasOwn(answers, player));
}

/** Splits players at random into teams whose sizes differ by at most one. */
export function splitTeams(
  players: readonly PlayerId[],
  teamCount: number,
  random: Random,
): PlayerId[][] {
  const teams: PlayerId[][] = Array.from({ length: teamCount }, () => []);
  random.shuffle(players).forEach((player, i) => {
    teams[i % teamCount]?.push(player);
  });
  return teams;
}

/** Counts how many players chose each option, by the option's position. */
export function countVotes(votes: Answers<number>, optionCount: number): number[] {
  const counts = Array<number>(optionCount).fill(0);
  for (const option of Object.values(votes)) {
    if (option in counts) counts[option] = (counts[option] ?? 0) + 1;
  }
  return counts;
}
