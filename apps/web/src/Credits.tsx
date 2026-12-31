import { type Credit, LICENSES } from "@gaggle/game-kit/client";
import { clientGames } from "@gaggle/games/client";
import { Link } from "wouter";
import { Screen } from "./Screen.tsx";
import { SettingsBar } from "./Settings.tsx";

/** Art in the logo, the app icons and the pictures of more than one game. */
const PICTURE_CREDITS: readonly Credit[] = [
  {
    art: "Geese, caps, sunglasses and pencil",
    author: "Twitter and contributors",
    source: "Twemoji",
    url: "https://github.com/jdecked/twemoji",
    license: "CC BY 4.0",
  },
  {
    art: "Flower",
    author: "Lucide Contributors",
    source: "Lucide Lab",
    url: "https://github.com/lucide-icons/lucide-lab",
    license: "ISC",
  },
];

/** Icons used outside the games. */
const BUTTON_CREDITS: readonly Credit[] = [
  {
    art: "Help, leave, share and settings",
    author: "Lucide Contributors",
    source: "Lucide",
    url: "https://lucide.dev",
    license: "ISC",
  },
];

/** Names everyone whose art we use, which their licences ask for. */
export function CreditsPage() {
  const games = clientGames
    .filter((game) => game.credits.length > 0)
    .sort((a, b) => a.meta.name.localeCompare(b.meta.name));
  return (
    <Screen>
      <SettingsBar />
      <h1 className="font-extrabold text-3xl">Credits</h1>
      <p>
        Thank you to everyone who shares the icons we use. We changed the colors and sizes of some
        of them.
      </p>
      <CreditList title="Logo and pictures" credits={PICTURE_CREDITS} />
      <CreditList title="Buttons" credits={BUTTON_CREDITS} />
      {games.map(({ meta, credits }) => (
        <CreditList key={meta.id} title={meta.name} credits={credits} />
      ))}
      <a href="/licenses.txt" className="py-2.5 font-bold underline">
        Full text of the licenses
      </a>
      <Link
        href="/"
        className="rounded-xl border-2 border-navy bg-yellow px-6 py-3 text-center font-bold text-lg"
      >
        Back to start
      </Link>
    </Screen>
  );
}

function CreditList({ title, credits }: { title: string; credits: readonly Credit[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="font-bold text-xl">{title}</h2>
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
    </section>
  );
}
