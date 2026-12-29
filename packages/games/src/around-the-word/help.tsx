import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { Lock } from "./art.tsx";
import { CLAIMED_POINTS, LOCKED_POINTS, POINTS, STAMP_POINTS, TURN_SECONDS } from "./shared.ts";

/** For TAXI: a lock and then three claims. */
const EXAMPLE_POINTS = POINTS.lock + 3 * POINTS.claim;

export function AroundTheWordHelp() {
  return (
    <>
      <HelpIntro>
        The alphabet is scattered around the world. Spell words that hop from country to country,
        and collect a tile each time you cross a border.
      </HelpIntro>
      <HelpSection title="The world">
        <li>
          There is one tile for each letter. Going first is an advantage, so the later your turn,
          the more tiles you start with.
        </li>
        <li>
          Everyone has a passport from a different country, and the tiles in front of you are in
          your country.
        </li>
        <li>The tiles left over are in one more country, where no player lives.</li>
      </HelpSection>
      <HelpSection title="On your turn">
        <li>
          Tap Ready when you are. Only then does everyone see where the letters are, and your{" "}
          {TURN_SECONDS} seconds start.
        </li>
        <li>
          Spell any word by tapping its letters, wherever they are. You can use a letter more than
          once.
        </li>
        <li>
          If your word isn't in the word list, such as a name, you can ask the others. It counts if
          every other player accepts it. The letters are hidden and your clock stops while they
          decide.
        </li>
        <li>
          When time runs out, the word you have so far is handed in. You can still ask the others to
          accept it, but if they don't, your turn is over.
        </li>
        <li>
          Your word is a journey from tile to tile. Each time you cross into a country, starting
          with the first letter, stamp your passport with the tile you land on.
        </li>
        <li>
          <strong>Claim:</strong> if the tile wasn't yours, it is now.
        </li>
        <li>
          <strong>Lock:</strong> if it was yours already, lock it <Lock className="inline size-4" />
          . Nobody can take a locked tile, but everyone can still spell with it.
        </li>
        <li>Letters that stay in the same country do nothing, and nor do tiles already locked.</li>
        <li>
          Tiles move when the word is finished. Landing on the same tile twice in one word claims it
          and then locks it.
        </li>
      </HelpSection>
      <HelpSection title="End and score">
        <li>
          When a player has no unlocked tiles left, finish the round so that everyone has had the
          same number of turns.
        </li>
        <li>
          Score {LOCKED_POINTS} points for each locked tile in your country, {CLAIMED_POINTS} point
          for each unlocked one, including those you started with, and {STAMP_POINTS} point for each
          stamp in your passport. The most points wins.
        </li>
      </HelpSection>
      <HelpExample>
        <p>You have T. Bob has A and I. X is in the country where no player lives.</p>
        <p>
          You spell TAXI. You start at your own T, so you lock it. You cross to Bob's country and
          claim A, then claim X, then cross back to Bob's and claim I. That's {EXAMPLE_POINTS} more
          points.
        </p>
      </HelpExample>
    </>
  );
}
