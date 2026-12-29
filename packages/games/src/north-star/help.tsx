import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { GUESSES_PER_ROUND, HAND_SIZE, MAX_GUESSES } from "./shared.ts";

export function NorthStarHelp() {
  return (
    <>
      <HelpIntro>
        One player, the Guide, knows a secret word. Everyone else works together to find it within{" "}
        {MAX_GUESSES} guesses, using only where the Guide places the cards.
      </HelpIntro>
      <HelpSection title="1. The Guide plays an adjective">
        <li>
          The Guide places one of their {HAND_SIZE} adjectives on the blue spectrum, anywhere from
          IS to IS NOT. In the first round, they place two.
        </li>
        <li>They can then swap any adjectives left in their hand.</li>
      </HelpSection>
      <HelpSection title="2. Everyone else guesses">
        <li>
          Talk it over and agree on a guess. Anyone can suggest a word, and anyone can lock it in.
        </li>
        <li>
          The Guide places the guess on the yellow spectrum, from MORE RELEVANT to LESS RELEVANT.
        </li>
        <li>There are {GUESSES_PER_ROUND} guesses each round: a star guess, then a moon guess.</li>
        <li>
          The secret word is always a single word for something you can touch, like “skateboard” or
          “mango”. Your guesses must be too, so not “month” or “courage”.
        </li>
      </HelpSection>
      <HelpSection title="Reading the spectrums">
        <li>
          Exact positions matter as well as the order. Two cards near the middle say something very
          different from one card at each end.
        </li>
        <li>
          The Guide may use pairs of “as” tokens to join an adjective to a guess, such as “as Round
          as Earth”.
        </li>
        <li>On their turn, the Guide may also move any card or token already on the board.</li>
      </HelpSection>
      <HelpSection title="Talking">
        <li>Everyone may speak freely, except the Guide. No nodding or winking either!</li>
      </HelpSection>
      <HelpSection title="Tips for the Guide">
        <li>Play adjectives that disprove what the team is thinking.</li>
        <li>When the team is stuck on one idea, make those guesses less relevant.</li>
      </HelpSection>
      <HelpExample>
        <p>
          Ann is the Guide, and the word is “Basketball”. She places “Rubbery” right next to IS, and
          “Flat” right next to IS NOT.
        </p>
        <p>
          The team guesses “Globe”. It is round but otherwise not much like a basketball, so Ann
          places it fairly close to LESS RELEVANT.
        </p>
        <p>
          Next they guess “Frisbee”. Ann places it near MORE RELEVANT. Later she plays “Expensive”
          and joins the two: “as Expensive as Frisbee”.
        </p>
      </HelpExample>
    </>
  );
}
