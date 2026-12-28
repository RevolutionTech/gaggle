/** Plurals and past tenses that follow no rule. Leaves out any that are common words themselves, like "rose". */
const IRREGULAR: Readonly<Record<string, string>> = Object.fromEntries(
  `mouse mice, goose geese, child children, foot feet, tooth teeth, person people, ox oxen,
  die dice, cactus cacti, be was were been, become became, begin began begun, blow blew blown,
  break broke broken, bring brought, build built, buy bought, catch caught, choose chose chosen,
  come came, dig dug, do did done, draw drew drawn, dream dreamt, drink drank drunk,
  drive drove driven, eat ate eaten, fall fell fallen, feed fed, feel felt, fight fought,
  fly flew flown, forget forgot forgotten, freeze froze frozen, get got gotten, give gave given,
  go went gone, grow grew grown, hang hung, have had, hear heard, hide hid hidden, hold held,
  keep kept, know knew known, lie lying, light lit, lose lost, make made, meet met, pay paid,
  ride rode ridden, ring rang rung, run ran, sell sold, send sent, shake shook shaken,
  shine shone, shoot shot, sing sang sung, sink sank sunk, sit sat, sleep slept, speak spoke spoken,
  spend spent, stand stood, steal stole stolen, stick stuck, swim swam swum, swing swung,
  take took taken, teach taught, tell told, think thought, throw threw thrown, wake woke woken,
  wear wore worn, win won, write wrote written`
    .split(",")
    .flatMap((entry) => {
      const [base = "", ...forms] = entry.trim().split(/\s+/);
      return forms.map((form) => [form, base]);
    }),
);

/** Lower case without accents, for comparing words. */
const simplify = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const wordsOf = (text: string) =>
  simplify(text)
    .replace(/&/g, " and ")
    .split(/\s+/)
    .map((word) => word.replace(/\p{P}/gu, ""))
    .filter((word) => word !== "");

/** The word itself, and every word that it could be a plural, past tense or "-ing" form of. */
function basesOf(word: string): Set<string> {
  const bases = new Set([word]);
  const irregular = Object.hasOwn(IRREGULAR, word) ? IRREGULAR[word] : undefined;
  if (irregular) bases.add(irregular);
  if (/.men$/.test(word) || word === "men") bases.add(word.replace(/men$/, "man"));

  if (word.length > 3 && /[^siu]s$/.test(word)) {
    bases.add(word.slice(0, -1));
    if (/(s|x|z|ch|sh|o)es$/.test(word)) bases.add(word.slice(0, -2));
    if (word.endsWith("zzes")) bases.add(word.slice(0, -3));
    if (word.endsWith("ies")) bases.add(`${word.slice(0, -3)}y`);
    if (word.endsWith("ves")) bases.add(`${word.slice(0, -3)}f`).add(`${word.slice(0, -3)}fe`);
  }

  if (/[^aeiou]ied$/.test(word)) bases.add(`${word.slice(0, -3)}y`);
  const stem = /^(.*[aeiouy].*)(?:ing|ed)$/.exec(word)?.[1];
  if (stem !== undefined && stem.length > 1) {
    bases.add(`${stem}e`);
    // "hoping" comes from "hope", because "hop" would double its last letter.
    if (!/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(stem)) bases.add(stem);
    if (/([^aeiou])\1$/.test(stem)) bases.add(stem.slice(0, -1));
  }
  return bases;
}

function sameWord(a: string, b: string): boolean {
  const bases = basesOf(b);
  return [...basesOf(a)].some((base) => bases.has(base));
}

/**
 * Whether two guesses count as the same. Case, accents, spacing, punctuation and a leading
 * "the" or "a" do not matter, and neither does the form of a word: "wave", "waves", "waving".
 */
export function sameGuess(a: string, b: string): boolean {
  const [left, right] = [a, b].map((guess) => {
    const words = wordsOf(guess);
    return words.length > 1 && /^(the|an|a)$/.test(words[0] ?? "") ? words.slice(1) : words;
  }) as [string[], string[]];
  // Guesses of nothing but punctuation.
  if (left.length === 0 || right.length === 0) return a === b;
  return (
    sameWord(left.join(""), right.join("")) ||
    (left.length === right.length && left.every((word, i) => sameWord(word, right[i] ?? "")))
  );
}

/** Finds a word from the board in a guess, in any form or inside a longer word like "sunflower". */
export function boardWordIn(guess: string, boardWords: readonly string[]): string | undefined {
  const parts = wordsOf(guess);
  return boardWords.find((word) =>
    parts.some((part) => part.includes(simplify(word)) || sameWord(part, simplify(word))),
  );
}
