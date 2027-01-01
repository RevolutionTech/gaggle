import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { MAX_STRIKES } from "./shared.ts";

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
        <li>For your own boxes, you see only the first letter and the number of letters.</li>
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
        <li>You also see how many boxes were missed: the clue was about them, but not picked.</li>
        <li>
          Your boxes keep a note of every clue you picked them for, and of every clue that may have
          been about them though you did not.
        </li>
      </HelpSection>
      <HelpSection title="Guessing your words">
        <li>
          Between clues, you can guess a word on your own box at any time. Tap the box and type the
          word.
        </li>
        <li>If you are right, you all score a point and the box gets a new word.</li>
        <li>If you are wrong, you all get a strike. Everyone sees every guess.</li>
        <li>{MAX_STRIKES} strikes end the game. You keep your points.</li>
      </HelpSection>
      <HelpSection title="Last guesses">
        <li>When the clues run out, make your last guesses. Take turns, one guess at a time.</li>
        <li>A box that you solve now gets no new word.</li>
        <li>Say that you are done when you do not want to guess any more.</li>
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
