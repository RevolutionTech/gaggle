import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { EXTRA_WORDS, SUPPLIES } from "./shared.ts";

export function TakeAGanderHelp() {
  return (
    <>
      <HelpIntro>
        You run stalls at a tropical market, but the labels on your own boxes face away from you.
        Give each other clues, and work out together what every label says.
      </HelpIntro>
      <HelpSection title="Your boxes">
        <li>
          Your boxes are each made of something different: wood, metal, plastic or cardboard. Each
          has a secret word on its label.
        </li>
        <li>You can read everyone's labels except your own. Never tell anyone what theirs say.</li>
      </HelpSection>
      <HelpSection title="Giving a clue">
        <li>There are no turns. Anyone who can give a clue may go next.</li>
        <li>
          Think of one word that links some of the labels you can see. Tap those boxes, then type
          your clue. It cannot be a word on a label you can see.
        </li>
        <li>Nobody else is told which boxes you tapped, or how many.</li>
        <li>
          Some clues are only for you, and the rest are shared by everyone. Your own are used first.
        </li>
      </HelpSection>
      <HelpSection title="Picking">
        <li>Everyone else secretly picks which of their own boxes the clue is about, if any.</li>
        <li>
          Then all picks are revealed, with how many were right for each material, but not whose.
        </li>
        <li>Your boxes keep a note of every clue you picked them for.</li>
      </HelpSection>
      <HelpSection title="The final guess">
        <li>
          When the clues run out, you get a list with your own words and {EXTRA_WORDS} that belong
          to nobody.
        </li>
        <li>Choose the word for each of your boxes.</li>
        <li>You score one point together for each word that is right.</li>
      </HelpSection>
      <section className="flex flex-col gap-2">
        <h2 className="font-bold text-xl">Boxes and clues</h2>
        <table className="w-full text-center [overflow-wrap:normal]">
          <thead>
            <tr className="border-navy border-b-2 align-bottom">
              <th scope="col">Players</th>
              <th scope="col">Boxes each</th>
              <th scope="col">Own clues</th>
              <th scope="col">Shared clues</th>
              <th scope="col">All clues</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(SUPPLIES).map(([players, { boxesEach, ownClues, sharedClues }]) => (
              <tr key={players} className="border-navy/20 border-b-2 last:border-b-0">
                <th scope="row">{players}</th>
                <td>{boxesEach}</td>
                <td>{ownClues}</td>
                <td>{sharedClues}</td>
                <td>{ownClues * Number(players) + sharedClues}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <HelpExample>
        <p>
          Ann can see “Whale” on Bob's wood box and “Pirate” on Cat's wood box. She taps both and
          gives the clue “ocean”.
        </p>
        <p>
          Bob, Cat and Dan all pick their wood boxes. Everyone sees “Wood: 2 of 3 right”, so one of
          them is wrong. Dan's label says “Toaster”, and Bob and Cat can see that, so they can be
          fairly sure of theirs.
        </p>
      </HelpExample>
    </>
  );
}
