import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { HAND_SIZE, ROUNDS } from "./shared.ts";

export function PlumpedTogetherHelp() {
  return (
    <>
      <HelpIntro>
        Everyone brings an object to the picnic that fits a secret category. Work out which category
        each object was for. The most points after {ROUNDS} rounds wins.
      </HelpIntro>
      <HelpSection title="1. Bring an object">
        <li>You get a secret category and {HAND_SIZE} objects.</li>
        <li>
          Bring the object that fits your category best. Often nothing fits well, so do what you
          can!
        </li>
        <li>
          You keep the other {HAND_SIZE - 1} objects, and get a new one at the start of the next
          round.
        </li>
      </HelpSection>
      <HelpSection title="2. Match them up">
        <li>
          Everyone sees all the objects, who brought them, and all the categories in a random order.
        </li>
        <li>The ants have added a decoy: a category that nobody had.</li>
        <li>
          Secretly match each of the other players' objects to a different category. The one you
          have left is your guess at the decoy.
        </li>
        <li>Tap “I'm done” when you are happy. You can change your mind until everyone is done.</li>
      </HelpSection>
      <HelpSection title="3. Unpack the answers">
        <li>Reveal the objects one at a time. Anyone can tap to go on.</li>
        <li>
          Each correct match earns 1 point for the player who made it, and 1 point for the player
          who brought the object.
        </li>
        <li>So it pays to bring something that others will match correctly.</li>
      </HelpSection>
      <HelpExample>
        <p>
          Ann's category is “Something a cat would sleep on”. She has no pillow or box, so she
          brings “piano”.
        </p>
        <p>
          Bob and Cat both match the piano to the right category, but Dan thinks it was for
          “Something loud”. Bob and Cat earn 1 point each, and Ann earns 2.
        </p>
      </HelpExample>
    </>
  );
}
