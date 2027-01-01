import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { EXTRA_WORDS } from "./shared.ts";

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
        <li>
          Everyone is told your word and how many boxes of each material it is about, such as “snow:
          1 metal, 2 wood”. Nobody is told whose boxes they are.
        </li>
        <li>
          Some clues are only for you, and the rest are shared by everyone. Your own are used first.
        </li>
        <li>The number of boxes and clues varies by the number of players.</li>
      </HelpSection>
      <HelpSection title="Picking">
        <li>Everyone else secretly picks which of their own boxes the clue is about, if any.</li>
        <li>Only boxes made of a material in the clue can be picked.</li>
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
      <HelpExample>
        <p>
          Ann can see “Whale” on Bob's wood box and “Pirate” on Cat's wood box. She taps both and
          gives the clue “ocean”. Everyone sees “ocean: 2 wood”.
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
