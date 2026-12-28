import type { ReactNode } from "react";
import { BOARD_COUNT, DISPLAY_SIZE, MIN_WORDS } from "./shared.ts";

export function SurfwordsHelp() {
  return (
    <>
      <p className="text-lg">
        You are all on one team. Sort words onto {BOARD_COUNT} surfboards together, then see how
        often you think alike.
      </p>
      <Section title="1. Add words">
        <li>Take turns. Pick one of the {DISPLAY_SIZE} words on show and add it to a board.</li>
        <li>
          Boards open in order. You can use any board that has a word, or start the next empty one.
        </li>
        <li>Try to put words together that share a link your team will spot.</li>
        <li>This part ends once every board has at least {MIN_WORDS} words.</li>
      </Section>
      <Section title="2. Name the boards">
        <li>
          Secretly give each board a name: a word or short phrase that links its words. You want the
          same name as everyone else, so don't discuss it!
        </li>
        <li>You can start as soon as a board has a word, and change your mind at any time.</li>
        <li>
          A name can't contain a word from its board. With “sun” on the board, “sunny” and
          “sunflower” are out.
        </li>
        <li>
          When all your boards have names, tap “I'm done”. You can still make changes until the last
          player is done.
        </li>
      </Section>
      <Section title="3. Score">
        <li>
          On each board, two players with the same name earn the team 1 point, three earn 2, and so
          on.
        </li>
        <li>
          Different forms of a word match, such as “wave”, “waves” and “waving”. Capitals, spaces
          and a “the” at the start don't matter.
        </li>
        <li>
          A perfect score is {BOARD_COUNT} points for each player after the first: {BOARD_COUNT} for
          two players, {BOARD_COUNT * 2} for three, {BOARD_COUNT * 3} for four.
        </li>
      </Section>
      <section className="flex flex-col gap-2 rounded-xl border-2 border-navy px-4 py-3">
        <h2 className="font-bold text-xl">Example</h2>
        <p>A board has “sand”, “umbrella” and “towel”.</p>
        <p>
          Ann writes “beach”, Bob writes “The Beaches” and Cat writes “holiday”. Ann and Bob match,
          so the team earns 1 point.
        </p>
      </section>
    </>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="flex flex-col gap-2">
    <h2 className="font-bold text-xl">{title}</h2>
    <ul className="flex list-disc flex-col gap-2 pl-5">{children}</ul>
  </section>
);
