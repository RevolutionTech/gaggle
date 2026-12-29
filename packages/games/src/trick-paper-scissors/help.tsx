import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";
import { DECKS, TRICKS } from "./shared.ts";

export function TrickPaperScissorsHelp() {
  return (
    <>
      <HelpIntro>
        A trick-taking game where the trump suit changes with every trick. Win as many tricks as you
        can, but not the most! There is one round for each player, and the most points wins.
      </HelpIntro>
      <HelpSection title="1. Pass a card">
        <li>
          Everyone gets {TRICKS} cards from four suits: rock, paper, scissors and stars. All the
          cards are dealt.
        </li>
        <li>Choose a card to pass to the next player. Everyone passes at the same time.</li>
      </HelpSection>
      <HelpSection title="2. Play tricks">
        <li>The first player leads any card, and then everyone else plays one in turn.</li>
        <li>You must play the suit that was led if you have it. If not, play any card.</li>
        <li>
          The suit that beats the led suit is trumps: paper beats rock, scissors beat paper, and
          rock beats scissors.
        </li>
        <li>
          The highest trump wins the trick. If nobody played a trump, the highest card of the led
          suit wins.
        </li>
        <li>Stars never trump another suit, and nothing trumps them when they are led.</li>
        <li>Whoever wins the trick leads the next one.</li>
      </HelpSection>
      <HelpSection title="3. Score">
        <li>After {TRICKS} tricks, each trick you won is worth 1 point.</li>
        <li>
          But whoever won the most tricks gets nothing for the round. If players tie for the most,
          none of them score.
        </li>
        <li>A different player leads off each round.</li>
      </HelpSection>
      <HelpSection title="The cards">
        {Object.entries(DECKS).map(([players, { star, others }]) => (
          <li key={players}>
            With {players} players: stars go from 1 to {star}, and the other suits from 1 to{" "}
            {others}.
          </li>
        ))}
      </HelpSection>
      <HelpExample>
        <p>
          Ann leads rock 8, so paper is trumps. Bob has to follow, and plays rock 9. Cat has no
          rock, so she plays paper 2 and wins the trick.
        </p>
        <p>
          At the end of the round Ann has won 5 tricks, Bob 4 and Cat 2. Ann won the most, so she
          gets nothing. Bob scores 4 points and Cat scores 2.
        </p>
      </HelpExample>
    </>
  );
}
