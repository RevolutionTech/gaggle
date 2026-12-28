import { HelpExample, HelpIntro, HelpSection } from "@gaggle/game-kit/ui";

export function PlaygroundHelp() {
  return (
    <>
      <HelpIntro>
        Two teams take turns to draw a secret word. Everyone else makes up fake titles for the
        drawing, then tries to spot the real one.
      </HelpIntro>
      <HelpSection title="1. Draw">
        <li>One artist from each team draws, one round each.</li>
        <li>Only the artist sees the word. Everyone watches the drawing live.</li>
      </HelpSection>
      <HelpSection title="2. Make up a title">
        <li>Everyone but the artist writes a title that could fool people.</li>
      </HelpSection>
      <HelpSection title="3. Vote">
        <li>Pick the title you think is real. You can't pick your own.</li>
        <li>A right answer earns a point for your team and one for the artist's team.</li>
        <li>A vote for a fake earns a point for the team of whoever wrote it.</li>
      </HelpSection>
      <HelpExample>
        <p>
          Ann draws “wet socks” and Bob writes “sad mittens”. Cat votes for Bob's title, so Bob's
          team earns 1 point.
        </p>
      </HelpExample>
    </>
  );
}
