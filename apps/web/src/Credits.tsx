import { type ClientGame, type Credit, LICENSES } from "@gaggle/game-kit/client";
import { clientGames } from "@gaggle/games/client";
import type { ReactNode } from "react";
import { PageHeader } from "./PageHeader.tsx";
import { Screen } from "./Screen.tsx";

/** Art used outside the games. */
const APP_CREDITS: readonly Credit[] = [
  {
    art: "Help, leave, share and settings",
    author: "Lucide Contributors",
    source: "Lucide",
    url: "https://lucide.dev",
    license: "ISC",
  },
];

/** Names who designed each game, and everyone whose art we use, which their licences ask for. */
export function CreditsPage() {
  const games = clientGames
    .filter(hasCredits)
    .sort((a, b) => a.meta.name.localeCompare(b.meta.name));
  return (
    <Screen>
      <PageHeader />
      <h1 className="font-extrabold text-3xl">Credits</h1>
      <p>
        Thank you to everyone who shares the icons we use. We changed the colors and sizes of some
        of them.
      </p>
      <CreditSection title="Buttons">
        <ArtCredits credits={APP_CREDITS} />
      </CreditSection>
      {games.map((game) => (
        <CreditSection key={game.meta.id} title={game.meta.name}>
          <GameCredits game={game} />
        </CreditSection>
      ))}
      <a href="/licenses.txt" className="py-2.5 font-bold underline">
        Full text of the licenses
      </a>
    </Screen>
  );
}

export function CreditSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="font-bold text-xl">{title}</h2>
      {children}
    </section>
  );
}

export function hasCredits({ meta, credits }: ClientGame): boolean {
  return meta.designer !== undefined || credits.length > 0;
}

export function GameCredits({ game }: { game: ClientGame }) {
  return (
    <>
      {game.meta.designer && <p>Game design by {game.meta.designer}</p>}
      {game.credits.length > 0 && <ArtCredits credits={game.credits} />}
    </>
  );
}

function ArtCredits({ credits }: { credits: readonly Credit[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {credits.map(({ art, author, source, url, license }) => (
        <li key={`${art} ${url}`}>
          <strong>{art}</strong> by {author}, from{" "}
          <a href={url} className="underline">
            {source}
          </a>{" "}
          (
          <a href={LICENSES[license]} className="underline">
            {license}
          </a>
          )
        </li>
      ))}
    </ul>
  );
}
