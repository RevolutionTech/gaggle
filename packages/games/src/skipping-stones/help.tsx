import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { ArrowIcon, Picture, StoneFace } from "./art.tsx";
import { THINGS } from "./shared.ts";

export function SkippingStonesHelp() {
  return (
    <>
      <HelpIntro>
        Two geese skip stones across the same pond. Land beside things that match to collect them.
      </HelpIntro>
      <HelpSection title="The pond">
        <li>
          Each card shows one of five things floating in the pond, and has a different one
          underneath. The small picture in the corner is what's underneath.
          <span className="mt-2 flex gap-3">
            {THINGS.map((thing) => (
              <Picture key={thing} thing={thing} className="size-9" />
            ))}
          </span>
        </li>
        <li>
          You each have two stones. One player's are round and white, the other's square and navy.
        </li>
        <li>
          Stones have a smooth side and a ripple side. You start with one of each.
          <span className="mt-2 flex items-center gap-2">
            <StoneFace seat={0} ripple={false} className="size-8" />
            <StoneFace seat={1} ripple={false} className="size-8" /> smooth
            <StoneFace seat={0} ripple className="ml-3 size-8" />
            <StoneFace seat={1} ripple className="size-8" /> ripple
          </span>
        </li>
      </HelpSection>
      <HelpSection title="On your turn">
        <li>
          <strong>Pick:</strong> tap the stone you want to skip.
        </li>
        <li>
          <strong>Shift, if you like:</strong> tap an arrow{" "}
          <ArrowIcon className="inline size-6 rotate-90" /> in an empty space to slide the cards
          beside it that way. They stop when they touch the next card or the edge of the pond. You
          can do this once, and only in the row or column that your stone is in.
        </li>
        <li>
          <strong>Skip:</strong> move that stone to a card next to it, but not diagonally or onto
          another stone or an empty space.
        </li>
        <li>
          <strong>Flip:</strong> your stone turns over. If it was on its ripple side, every card
          next to it turns over too. If there is a stone on one of them, that stone turns over
          instead of the card.
        </li>
        <li>
          <strong>Collect:</strong> take every card next to your stone that now matches the card it
          is on. You can't take a card with a stone on it.
        </li>
      </HelpSection>
      <HelpSection title="End and score">
        <li>
          The game ends when it's someone's turn and neither of their stones can move, even after a
          shift.
        </li>
        <li>
          Score 1 point for each card you collected, plus 1 more for each card of the kind you
          collected most. The most points wins.
        </li>
      </HelpSection>
      <HelpExample>
        <p>You collected 4 frogs, 2 logs and 1 fish. That's 7 cards + 4 frogs = 11 points.</p>
      </HelpExample>
    </>
  );
}
