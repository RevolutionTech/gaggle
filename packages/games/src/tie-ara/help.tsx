import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import {
  BROOCHES,
  FAKES,
  GLASS_POINTS,
  LOTS_PER_ROUND,
  LOWEST_BID,
  MOST_TIARAS,
  NECKLACES,
  RINGS,
  ROUNDS,
  SECOND_MOST_TIARAS,
  STARTING_BIDS,
  TIARAS,
} from "./shared.ts";

const DECK_SIZE = BROOCHES.length + RINGS.length - 1 + NECKLACES.length - 1 + TIARAS + FAKES.length;

const list = (values: readonly number[], unit = "") => {
  const items = values.map((value) => `${unit}${value}`);
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
};

export function TieAraHelp() {
  return (
    <>
      <HelpIntro>
        Bid in secret for jewelry, one lot at a time. A tie costs you, and nobody wants the fakes.
        The most valuable collection after {ROUNDS} rounds wins.
      </HelpIntro>
      <HelpSection title="Bidding">
        <li>Everyone starts with the same bid cards: {list(STARTING_BIDS, "$")}.</li>
        <li>
          Each round has {LOTS_PER_ROUND} lots. You can always see the current lot and the next one.
        </li>
        <li>Everyone secretly bids one card, and then all bids are revealed together.</li>
        <li>The highest bid takes the lot, but the lowest bid takes a fake.</li>
        <li>Every card you bid is used up for the round, even if you do not take the lot.</li>
      </HelpSection>
      <HelpSection title="Ties">
        <li>
          If players tie to take a lot, the cards they tied with go down by $1 for good. They get
          those cards straight back, and then only those players bid again with any card they have
          left.
        </li>
        <li>
          A ${LOWEST_BID} cannot go any lower. If it ties, you cannot bid it again on this lot, but
          it is back for the next one.
        </li>
        <li>
          If a tied player has nothing else to bid, they drop out of the tie. The last player left
          takes the lot without using a card. If nobody is left, nobody gets it.
        </li>
      </HelpSection>
      <HelpSection title="A new round">
        <li>Each card you did not use goes up by $1 for good.</li>
        <li>Then everyone gets all their bid cards back.</li>
      </HelpSection>
      <HelpSection title="Jewelry">
        <li>
          Brooches are worth the number on them, from {BROOCHES[0]} to {BROOCHES.at(-1)}.
        </li>
        <li>
          1 to {RINGS.length - 1} rings are worth {list(RINGS.slice(1))} points in total.
        </li>
        <li>
          1 to {NECKLACES.length - 1} necklaces are worth {list(NECKLACES.slice(1))} points in
          total.
        </li>
        <li>
          The most tiaras are worth {MOST_TIARAS} points and the second most {SECOND_MOST_TIARAS}.
          Players who tie all get the points, but a tie for the most leaves no second place.
        </li>
      </HelpSection>
      <HelpSection title="Fakes">
        <li>A glass gem is worth {GLASS_POINTS} points.</li>
        <li>
          Stolen goods make you give up a piece of jewelry you have won. You choose which. If you
          have none, you give up the next piece you win.
        </li>
        <li>
          Counterfeit cash makes you sit out the next lot that isn't a fake, even if that is in a
          new round. Until then you still bid on fakes. You keep all your cards.
        </li>
        <li>
          The deck has {DECK_SIZE} cards, and only {ROUNDS * LOTS_PER_ROUND} are used each game, so
          some may never appear.
        </li>
      </HelpSection>
      <HelpExample>
        <p>
          A necklace is up for auction. Ann and Bob both bid $13, and Cat bids $9. Ann and Bob have
          tied, so both of their $13s become $12s and go back to them.
        </p>
        <p>They bid again. Ann bids her $12 and Bob bids $16, so Bob takes the necklace.</p>
      </HelpExample>
    </>
  );
}
