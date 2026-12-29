import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { CARTONS_EACH, cluesEach, EXTRA_WORDS, meta } from "./shared.ts";

/** Groups player counts that get the same number of clues, such as "4 or 5 players: 3". */
function clueCounts() {
  const groups: { from: number; to: number; clues: number }[] = [];
  for (let players = meta.minPlayers; players <= meta.maxPlayers; players++) {
    const clues = cluesEach(players);
    const last = groups.at(-1);
    if (last?.clues === clues) last.to = players;
    else groups.push({ from: players, to: players, clues });
  }
  return groups
    .map(({ from, to, clues }) => `${clues} each with ${from === to ? from : `${from} to ${to}`}`)
    .join(", ");
}

export function TakeAGanderHelp() {
  return (
    <>
      <HelpIntro>
        You run fruit stalls at a tropical market, but your own labels face away from you. Give each
        other clues, and work out together what every label says.
      </HelpIntro>
      <HelpSection title="Your cartons">
        <li>
          Everyone has {CARTONS_EACH} cartons of different fruit, each with a secret word on its
          label.
        </li>
        <li>You can read everyone's labels except your own. Never tell anyone what theirs say.</li>
      </HelpSection>
      <HelpSection title="Giving a clue">
        <li>There are no turns. Anyone with a clue left can give the next one.</li>
        <li>
          Think of one word that links some of the labels you can see. Tap those cartons, then type
          your clue. It cannot be a word on a label you can see.
        </li>
        <li>Nobody else is told which cartons you tapped, or how many.</li>
        <li>The number of clues depends on the number of players: {clueCounts()}.</li>
      </HelpSection>
      <HelpSection title="Picking">
        <li>
          Everyone else secretly picks which of their own cartons the clue is about: one, both or
          neither.
        </li>
        <li>
          Then all picks are revealed, with how many were right for each fruit, but not whose.
        </li>
        <li>Your cartons keep a note of every clue you picked them for.</li>
      </HelpSection>
      <HelpSection title="The final guess">
        <li>
          When the clues run out, you get a list of words. {CARTONS_EACH} are yours, and{" "}
          {EXTRA_WORDS} belong to nobody.
        </li>
        <li>Choose the word for each of your cartons.</li>
        <li>You score one point together for each word that is right.</li>
      </HelpSection>
      <HelpExample>
        <p>
          Ann can see “Whale” on Bob's mango and “Pirate” on Cat's mango. She taps both and gives
          the clue “ocean”.
        </p>
        <p>
          Bob, Cat and Dan all pick their mangoes. Everyone sees “Mango: 2 of 3 right”, so one of
          them is wrong. Dan's label says “Toaster”, and Bob and Cat can see that, so they can be
          fairly sure of theirs.
        </p>
      </HelpExample>
    </>
  );
}
