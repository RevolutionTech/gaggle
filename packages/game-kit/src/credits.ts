/** The licences that art may come under. Each one asks us to credit whoever made it. */
export const LICENSES = {
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  ISC: "https://opensource.org/license/isc-license-txt",
  MIT: "https://opensource.org/license/mit",
} as const;

/** Art that somebody else made, as shown on the credits page. */
export interface Credit {
  /** What it shows in the game, such as "Frog". */
  art: string;
  author: string;
  /** Where it was found, such as "The Noun Project". */
  source: string;
  /** The page it came from. */
  url: string;
  license: keyof typeof LICENSES;
}
