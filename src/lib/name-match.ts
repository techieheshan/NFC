/**
 * The forgiving name match behind Search › Find a student. PURE: no database, no package.
 *
 * What it forgives, and what it does not:
 *   - capitals, accents, punctuation and extra spaces: "  NIMAL   perera " is "nimal perera";
 *   - word order: "perera nimal" finds Nimal Perera;
 *   - a word typed only in part: "nim per" finds Nimal Perera (each typed word may be the START of a name word);
 *   - one or two letters wrong: "nimal pere" also finds Nimali Pereira and Nimal Peiris, as CLOSE names.
 * Every typed word must find its own name word (two typed words never use the same one), so an unrelated name is
 * not dragged in by one lucky word. The FIRST letter of a word is never forgiven: a typo there is rare, and allowing it
 * made "pere" match "Fernando". How many letters may be wrong depends on how long the typed word is:
 * up to 2 letters: none; 3 letters: one; 4 or more: two.
 *
 * The cost of a typed word against a name word is the smallest edit distance between the typed word and any START of
 * the name word (so "pere" against "peiris" is 2: two letters away from "peir"). 0 means an exact start.
 */

export type NameMatch = { kind: "exact" | "close"; cost: number };

/**
 * Lower case, Latin accents dropped, anything that is not a letter, a digit or a vowel sign is a space; the words.
 * Vowel signs stay: in Sinhala they are part of the word ("නිමල්" is one word, not three).
 */
export function words(value: string): string[] {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/** How many letters may be wrong in a typed word of this length. */
export const allowedEdits = (length: number) => (length <= 2 ? 0 : length === 3 ? 1 : 2);

/**
 * The smallest edit distance between `typed` and any prefix of `word` (Levenshtein, one row at a time). Returns early
 * with `limit + 1` once every cell is over the limit, so a hopeless pair costs almost nothing.
 */
export function prefixDistance(typed: string, word: string, limit = Infinity): number {
  const a = [...typed];
  const b = [...word];
  // prev[j] = distance between typed[0..i) and word[0..j)
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > limit) return limit + 1;
    prev = cur;
  }
  return Math.min(...prev); // the best prefix of `word` for the whole of `typed`
}

/** The cost of one typed word against one name word, or null when it does not match at all. */
export function wordCost(typed: string, word: string): number | null {
  if (word.startsWith(typed)) return 0;
  // digits are never "nearly right": 1000 is not a typo of 10
  if (/\d/.test(typed) || typed[0] !== word[0]) return null;
  const limit = allowedEdits([...typed].length);
  if (limit === 0) return null;
  const d = prefixDistance(typed, word, limit);
  return d <= limit ? d : null;
}

/**
 * Match typed words against a name. Each typed word takes its own name word; the pairing with the lowest total cost
 * wins (names are short, so trying the pairings is cheap: a typed word only ever has a handful of candidates).
 */
export function matchName(query: string | string[], name: string): NameMatch | null {
  const typed = Array.isArray(query) ? query : words(query);
  if (typed.length === 0) return null;
  const nameWords = words(name);
  if (typed.length > nameWords.length) return null;

  const options = typed.map((t) =>
    nameWords.map((w, j) => ({ j, cost: wordCost(t, w) })).filter((o): o is { j: number; cost: number } => o.cost !== null),
  );
  if (options.some((o) => o.length === 0)) return null;

  let best = Infinity;
  const used = new Set<number>();
  const walk = (i: number, total: number) => {
    if (total >= best) return;
    if (i === options.length) {
      best = total;
      return;
    }
    for (const o of options[i]) {
      if (used.has(o.j)) continue;
      used.add(o.j);
      walk(i + 1, total + o.cost);
      used.delete(o.j);
    }
  };
  walk(0, 0);
  if (best === Infinity) return null;
  return { kind: best === 0 ? "exact" : "close", cost: best };
}

/** Digits only: "0186 0001-2000" → "018600012000". */
export const digitsOf = (value: string) => value.replace(/\D/g, "");

/**
 * Does a typed query look like a number (part of a card number, the last digits of a phone)? At least 3 digits and
 * nothing but digits, spaces and dashes.
 */
export const looksLikeNumber = (query: string) => /^[\d\s-]+$/.test(query.trim()) && digitsOf(query).length >= 3;
