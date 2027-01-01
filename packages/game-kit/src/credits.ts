/** The licences that art may come under. Each one asks us to credit whoever made it. */
export const LICENSES = {
  "Apache 2.0": "https://www.apache.org/licenses/LICENSE-2.0",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  ISC: "https://opensource.org/license/isc-license-txt",
  MIT: "https://opensource.org/license/mit",
} as const;

/** Art that somebody else made, as shown on the credits and landing pages. */
export interface Credit {
  /** What it shows in the game, such as "Frog". */
  art: string;
  author: string;
  /** Where it was found, such as "Lucide". */
  source: string;
  /** The page it came from. */
  url: string;
  license: keyof typeof LICENSES;
}
